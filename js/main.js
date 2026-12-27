import {
    THRESHOLDS,
    createSimState,
    setTargetDistance,
    setTimeScale,
    setMaintenanceMode,
    setBoxesOpenState,
    resetSecurityAlert,
    requestManualSnapshot,
    applyScenario,
    stepSimulation,
} from './physics.js';
import { createDioramaScene, CALLOUT_ANCHORS } from './scene.js';
import { createSirenAudio } from './audio.js';

const loader = document.getElementById('loader');
const loaderText = document.getElementById('loaderText');
const loaderHint = document.getElementById('loaderHint');
const canvas = document.getElementById('scene');
const calloutsRoot = document.getElementById('callouts');

// Fallback helpful message if CDN or local HTTP server is missing
const cdnTimeout = setTimeout(() => {
    if (!loader.classList.contains('is-hidden')) {
        loaderText.textContent = 'Gagal memuat modul Three.js';
        loaderHint.hidden = false;
    }
}, 8000);

if (window.location.protocol === 'file:') {
    loaderText.textContent = 'Jalankan lewat server HTTP lokal';
    loaderHint.hidden = false;
}

const state = createSimState(75);
const diorama = createDioramaScene(canvas);
const sirenAudio = createSirenAudio();

// Clear loader once scene mounts cleanly
clearTimeout(cdnTimeout);
loader.classList.add('is-hidden');
loader.setAttribute('aria-hidden', 'true');
loader.removeAttribute('role');

// Build DOM elements for projected callouts (hidden by default for clean studio start)
let showLabels = false;
const calloutEls = new Map();
for (const anchor of CALLOUT_ANCHORS) {
    const item = document.createElement('div');
    item.className = 'callout-item';
    const pill = document.createElement('div');
    pill.className = 'callout-pill';
    const title = document.createElement('strong');
    title.textContent = anchor.label;
    const sub = document.createElement('span');
    sub.textContent = anchor.sub;
    pill.append(title, sub);
    const dot = document.createElement('div');
    dot.className = 'callout-dot';
    item.append(pill, dot);
    calloutsRoot.appendChild(item);
    calloutEls.set(anchor.id, item);
}

// UI references
const distReadout = document.getElementById('distReadout');
const distMeta = document.getElementById('distMeta');
const vslider = document.getElementById('vslider');
const sliderActual = document.getElementById('sliderActual');
const sliderThumb = document.getElementById('sliderThumb');
const sliderTooltip = document.getElementById('sliderTooltip');
const stepDown = document.getElementById('stepDown');
const stepUp = document.getElementById('stepUp');

const statusBadge = document.getElementById('statusBadge');
const statusText = document.getElementById('statusText');
const statusHint = document.getElementById('statusHint');
const pillFloat = document.getElementById('pillFloat');
const pillRadio = document.getElementById('pillRadio');
const pillAlarm = document.getElementById('pillAlarm');
const pillPir = document.getElementById('pillPir');
const pillTamper = document.getElementById('pillTamper');
const pillBuzzer = document.getElementById('pillBuzzer');
const secBanner = document.getElementById('secBanner');
const secBannerText = document.getElementById('secBannerText');
const resetSecBtn = document.getElementById('resetSecBtn');

const toggleMaint = document.getElementById('toggleMaint');
const toggleBox = document.getElementById('toggleBox');
const toggleLabels = document.getElementById('toggleLabels');
const toggleSpeed = document.getElementById('toggleSpeed');
const toggleAudio = document.getElementById('toggleAudio');
const audioWave = document.getElementById('audioWave');
const audioMute = document.getElementById('audioMute');
const audioText = document.getElementById('audioText');

const scenarioBtns = [...document.querySelectorAll('[data-scenario]')];
const snapBtns = [...document.querySelectorAll('[data-dist]')];
const camBtns = [...document.querySelectorAll('[data-cam]')];
const resetCamBtn = document.getElementById('resetCam');
const camOpenBtn = document.getElementById('camOpenBtn');
const camCard = document.getElementById('camCard');
const camCloseBtn = document.getElementById('camCloseBtn');
const camSnapBtn = document.getElementById('camSnapBtn');
const camCanvas = document.getElementById('camCanvas');
const camReasonBadge = document.getElementById('camReasonBadge');
const camMeta = document.getElementById('camMeta');
const camShutter = document.getElementById('camShutter');

let lastRenderedSnapSeq = 0;
function renderSnapshotPreview() {
    camCard.hidden = false;
    camOpenBtn.hidden = true;
    diorama.captureRiverSnapshot(camCanvas, state);
    const reason = state.lastSnapshotReason || 'MANUAL';
    camReasonBadge.textContent = reason;
    camReasonBadge.className = 'cam-reason';
    if (reason === 'AWAS') camReasonBadge.classList.add('is-awas');
    else if (reason === 'SIAGA' || reason === 'PENGAWASAN') camReasonBadge.classList.add('is-siaga');
    else if (reason === 'VANDALISME' || reason === 'TAMPER') camReasonBadge.classList.add('is-vandal');
    const timeLabel = new Date().toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
    });
    camMeta.textContent = `#${state.snapshotSeq} · ${timeLabel}`;
    camShutter.classList.add('is-flashing');
    requestAnimationFrame(() => {
        requestAnimationFrame(() => camShutter.classList.remove('is-flashing'));
    });
}

function cmToPct(cm) {
    return (
        ((cm - THRESHOLDS.minDistanceCm) / (THRESHOLDS.maxDistanceCm - THRESHOLDS.minDistanceCm)) *
        100
    );
}

function pctToCm(pct) {
    const clamped = Math.max(0, Math.min(1, pct));
    return (
        THRESHOLDS.minDistanceCm +
        clamped * (THRESHOLDS.maxDistanceCm - THRESHOLDS.minDistanceCm)
    );
}

function setActiveScenarioBtn(name) {
    for (const btn of scenarioBtns) {
        btn.classList.toggle('active', btn.dataset.scenario === name);
    }
}

function setActiveCamBtn(name) {
    for (const btn of camBtns) {
        btn.classList.toggle('active', btn.dataset.cam === name);
    }
}

function updateAudioIcon() {
    const on = sirenAudio.isEnabled();
    toggleAudio.classList.toggle('is-on', on);
    toggleAudio.setAttribute('aria-pressed', String(on));
    audioWave.style.display = on ? 'inline' : 'none';
    audioMute.style.display = on ? 'none' : 'inline';
    audioText.textContent = on ? 'Aktif' : 'Suara';
}
updateAudioIcon();

function statusHintFor(s) {
    if (s.status === 'STALE') {
        const age = Math.floor(s.lastPacketAgeMs / 1000);
        return `Tidak ada paket ESP-NOW selama ${age} dtk — kondisi terkini belum diketahui.`;
    }
    if (s.status === 'AWAS') {
        return s.blindZoneActive
            ? 'Air di blind zone (<= 20 cm, di-clamp) + Float BASAH → Sirine & Strobo ON!'
            : 'Ultrasonik <= 30 cm DAN Float BASAH → Bahaya terverifikasi, alarm ON!';
    }
    if (s.status === 'ANOMALI') {
        return 'Jarak <= 30 cm tetapi Float KERING > 12 dtk — diduga sampah/gangguan, alarm tetap OFF.';
    }
    if (s.status === 'PENGAWASAN') {
        if (s.debrisUnderProbe || (!s.floatWet && s.measuredDistanceCm <= THRESHOLDS.awasCm)) {
            const rem = Math.ceil(s.validationRemainingMs / 1000);
            return `Jarak kritis tapi Float KERING — menunda sirine (${rem} dtk lagi untuk ANOMALI).`;
        }
        return 'Sensor bertentangan (Float masih BASAH) — insiden belum dianggap pulih.';
    }
    if (s.status === 'SIAGA') {
        return s.alarmActive
            ? 'Turun ke SIAGA (31–50 cm), tetapi alarm tetap ON sampai kembali NORMAL (> 50 cm).'
            : 'Muka air naik ke ambang SIAGA (31–50 cm).';
    }
    return 'Air aman di atas jarak 50 cm dari sensor & Float Switch kering.';
}

function updateHUD() {
    distReadout.textContent = `${state.measuredDistanceCm.toFixed(1)} cm`;
    distMeta.textContent = state.blindZoneActive
        ? `Target ${Math.round(state.targetDistanceCm)} cm · Blind clamp`
        : `Target ${Math.round(state.targetDistanceCm)} cm`;

    // Actual bar fills from left (15 cm high water) to actual measured distance
    const actualPct = Math.max(0, Math.min(100, cmToPct(state.measuredDistanceCm)));
    const targetPct = Math.max(0, Math.min(100, cmToPct(state.targetDistanceCm)));
    sliderActual.style.width = `${actualPct}%`;
    sliderThumb.style.left = `${targetPct}%`;
    sliderTooltip.textContent = `${Math.round(state.targetDistanceCm)} cm`;
    vslider.setAttribute('aria-valuenow', String(Math.round(state.targetDistanceCm)));

    const cls = `is-${state.status.toLowerCase()}`;
    statusBadge.className = `status-badge ${cls}`;
    statusText.textContent =
        state.status === 'PENGAWASAN' && state.validationRemainingMs > 0
            ? `PENGAWASAN ${Math.ceil(state.validationRemainingMs / 1000)}s`
            : state.status;

    pillFloat.className = `tel-pill ${state.floatWet ? 'is-danger' : ''}`;
    pillFloat.innerHTML = `Float: <strong>${state.floatWet ? 'BASAH' : 'KERING'}</strong>`;

    pillRadio.className = `tel-pill ${state.espNowOnline ? 'is-ok' : 'is-warn'}`;
    pillRadio.title = state.espNowOnline
        ? `ESP-NOW paket #${state.espNowSeq}`
        : `ESP-NOW terputus ${Math.floor(state.lastPacketAgeMs / 1000)} detik`;
    pillRadio.innerHTML = state.espNowOnline
        ? 'ESP-NOW: <strong>OK</strong>'
        : 'ESP-NOW: <strong>PUTUS</strong>';

    pillAlarm.className = `tel-pill ${state.alarmActive ? 'is-danger' : ''}`;
    pillAlarm.innerHTML = `Sirine: <strong>${state.alarmActive ? 'ON' : 'OFF'}</strong>`;

    pillPir.className = `tel-pill ${state.pirTriggered ? 'is-warn' : ''}`;
    pillPir.innerHTML = `PIR: <strong>${state.pirTriggered ? 'GERAK' : 'AMAN'}</strong>`;

    const anyTamper = state.tamperBox1 || state.tamperBox2;
    pillTamper.className = `tel-pill ${anyTamper ? 'is-sec' : state.maintenanceMode ? 'is-warn' : 'is-ok'}`;
    pillTamper.innerHTML = `Tamper: <strong>${anyTamper ? 'PUTUS' : state.maintenanceMode ? 'RAWAT' : 'AMAN'}</strong>`;

    pillBuzzer.className = `tel-pill ${state.localBuzzerActive ? 'is-sec' : ''}`;
    pillBuzzer.innerHTML = `Buzzer: <strong>${state.localBuzzerActive ? 'ON' : 'OFF'}</strong>`;

    const showSec = ['GERAKAN_PIR', 'VANDALISME', 'TAMPER_DARURAT'].includes(state.securityStatus);
    secBanner.hidden = !showSec;
    if (showSec) {
        secBanner.className = `sec-banner ${state.securityStatus === 'GERAKAN_PIR' ? 'is-pir' : ''}`;
        if (state.securityStatus === 'TAMPER_DARURAT') {
            const boxLabel =
                state.tamperBox1 && state.tamperBox2
                    ? 'Box 1 & 2'
                    : state.tamperBox1
                      ? 'Box 1'
                      : 'Box 2';
            secBannerText.textContent = `TAMPER ${boxLabel} · ALERT_TAMPER`;
        } else if (state.securityStatus === 'VANDALISME') {
            secBannerText.textContent = 'VANDALISME · ALERT_VANDAL + Foto';
        } else {
            secBannerText.textContent = `GERAKAN PIR (${Math.ceil(state.pirCountdownMs / 1000)}s ke buzzer)`;
        }
    }

    syncSecurityToggleButtons();

    statusHint.textContent = statusHintFor(state);
    sirenAudio.setAlarmActive(state.alarmActive);
    sirenAudio.setBuzzerActive(state.localBuzzerActive);
}

function syncSecurityToggleButtons() {
    toggleMaint.classList.toggle('active', state.maintenanceMode);
    toggleMaint.setAttribute('aria-pressed', String(state.maintenanceMode));
    toggleMaint.textContent = state.maintenanceMode ? 'Perawatan' : 'Armed';

    const anyOpen = state.box1Open || state.box2Open;
    toggleBox.classList.toggle('active', anyOpen);
    toggleBox.setAttribute('aria-pressed', String(anyOpen));
    toggleBox.textContent = anyOpen ? 'Box Terbuka' : 'Box Tertutup';

    const camTip = anyOpen
        ? 'Box terbuka — tutup box untuk memotret sungai'
        : 'Ambil snapshot sungai dari sudut ESP32-CAM';
    camOpenBtn.disabled = anyOpen;
    camOpenBtn.title = camTip;
    camSnapBtn.disabled = anyOpen;
    camSnapBtn.title = anyOpen ? camTip : 'Ambil snapshot ulang dari sudut ESP32-CAM';
}

// Dual-layer slider pointer, wheel & keyboard controls
let dragging = false;
function updateTargetFromClientX(clientX) {
    const rect = vslider.getBoundingClientRect();
    const pct = (clientX - rect.left) / Math.max(1, rect.width);
    let cm = Math.round(pctToCm(pct));
    // Light magnetic snap to key thresholds
    for (const snap of [20, 30, 50, 75]) {
        if (Math.abs(cm - snap) <= 2) {
            cm = snap;
            break;
        }
    }
    setTargetDistance(state, cm);
    setActiveScenarioBtn('');
}

vslider.addEventListener('pointerdown', e => {
    dragging = true;
    vslider.classList.add('is-dragging');
    vslider.setPointerCapture(e.pointerId);
    updateTargetFromClientX(e.clientX);
});

vslider.addEventListener('pointermove', e => {
    if (!dragging) return;
    updateTargetFromClientX(e.clientX);
});

const endDrag = () => {
    dragging = false;
    vslider.classList.remove('is-dragging');
};
vslider.addEventListener('pointerup', endDrag);
vslider.addEventListener('pointercancel', endDrag);

vslider.addEventListener(
    'wheel',
    e => {
        e.preventDefault();
        const delta = e.deltaY > 0 ? 2 : -2;
        setTargetDistance(state, state.targetDistanceCm + delta);
        setActiveScenarioBtn('');
    },
    { passive: false }
);

vslider.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
        e.preventDefault();
        setTargetDistance(state, state.targetDistanceCm - 2);
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
        e.preventDefault();
        setTargetDistance(state, state.targetDistanceCm + 2);
    } else if (e.key === 'Home') {
        e.preventDefault();
        setTargetDistance(state, THRESHOLDS.minDistanceCm);
    } else if (e.key === 'End') {
        e.preventDefault();
        setTargetDistance(state, THRESHOLDS.maxDistanceCm);
    }
});

stepDown.addEventListener('click', () => {
    setTargetDistance(state, state.targetDistanceCm - 5);
    setActiveScenarioBtn('');
});
stepUp.addEventListener('click', () => {
    setTargetDistance(state, state.targetDistanceCm + 5);
    setActiveScenarioBtn('');
});

for (const btn of snapBtns) {
    btn.addEventListener('click', () => {
        const cm = Number(btn.dataset.dist);
        setTargetDistance(state, cm);
        state.espNowOnline = true;
        setActiveScenarioBtn(cm <= 30 ? 'flood' : 'normal');
    });
}

for (const btn of scenarioBtns) {
    btn.addEventListener('click', () => {
        const name = btn.dataset.scenario;
        applyScenario(state, name);
        setActiveScenarioBtn(name);
    });
}

toggleMaint.addEventListener('click', () => {
    setMaintenanceMode(state, !state.maintenanceMode);
    syncSecurityToggleButtons();
});

toggleBox.addEventListener('click', () => {
    const anyOpen = state.box1Open || state.box2Open;
    setBoxesOpenState(state, !anyOpen, 'both');
    syncSecurityToggleButtons();
});

resetSecBtn.addEventListener('click', () => {
    resetSecurityAlert(state);
    setActiveScenarioBtn('normal');
    syncSecurityToggleButtons();
});

toggleLabels.addEventListener('click', () => {
    showLabels = !showLabels;
    calloutsRoot.hidden = !showLabels;
    toggleLabels.classList.toggle('active', showLabels);
    toggleLabels.setAttribute('aria-pressed', String(showLabels));
});

toggleSpeed.addEventListener('click', () => {
    const next = state.timeScale === 1 ? 5 : 1;
    setTimeScale(state, next);
    toggleSpeed.classList.toggle('active', next === 5);
    toggleSpeed.setAttribute('aria-pressed', String(next === 5));
    toggleSpeed.textContent = `${next}×`;
});

toggleAudio.addEventListener('click', () => {
    sirenAudio.setEnabled(!sirenAudio.isEnabled());
    updateAudioIcon();
});

for (const btn of camBtns) {
    if (!btn.dataset.cam) continue;
    btn.addEventListener('click', () => {
        diorama.goToPreset(btn.dataset.cam);
        setActiveCamBtn(btn.dataset.cam);
    });
}

resetCamBtn.addEventListener('click', () => {
    diorama.goToPreset('overview');
    setActiveCamBtn('overview');
});

camOpenBtn.addEventListener('click', () => {
    requestManualSnapshot(state);
});
camSnapBtn.addEventListener('click', () => {
    requestManualSnapshot(state);
});
camCloseBtn.addEventListener('click', () => {
    camCard.hidden = true;
    camOpenBtn.hidden = false;
});

window.addEventListener('resize', () => diorama.resize());

// Render loop
let lastFrameMs = performance.now();
function animate(nowMs) {
    requestAnimationFrame(animate);
    const dt = Math.min(0.1, (nowMs - lastFrameMs) / 1000);
    lastFrameMs = nowMs;

    stepSimulation(state, dt);
    diorama.updateScene(state, dt);
    if (state.snapshotSeq !== lastRenderedSnapSeq) {
        lastRenderedSnapSeq = state.snapshotSeq;
        renderSnapshotPreview();
    }
    updateHUD();

    if (showLabels) {
        for (const proj of diorama.projectCallouts()) {
            const el = calloutEls.get(proj.id);
            if (!el) continue;
            el.style.left = `${proj.x}px`;
            el.style.top = `${proj.y}px`;
            el.style.opacity = proj.visible ? '1' : '0';
        }
    }
}
requestAnimationFrame(animate);

// Debug / automated verification hook
window.__ewsSim = {
    state,
    diorama,
    applyScenario: name => {
        applyScenario(state, name);
        setActiveScenarioBtn(name);
    },
    setTargetDistance: cm => setTargetDistance(state, cm),
    setTimeScale: s => {
        setTimeScale(state, s);
        toggleSpeed.classList.toggle('active', state.timeScale === 5);
        toggleSpeed.textContent = `${state.timeScale}×`;
    },
    setMaintenanceMode: on => {
        setMaintenanceMode(state, on);
        syncSecurityToggleButtons();
        diorama.updateScene(state, 0.016);
        updateHUD();
    },
    setBoxesOpen: (open, which = 'both') => {
        setBoxesOpenState(state, open, which);
        syncSecurityToggleButtons();
        diorama.updateScene(state, 0.016);
        updateHUD();
    },
    resetSecurityAlert: () => {
        resetSecurityAlert(state);
        syncSecurityToggleButtons();
        diorama.updateScene(state, 0.016);
        updateHUD();
    },
    setLabels: show => {
        showLabels = Boolean(show);
        calloutsRoot.hidden = !showLabels;
        toggleLabels.classList.toggle('active', showLabels);
    },
    goToPreset: name => {
        diorama.goToPreset(name, true);
        setActiveCamBtn(name);
    },
    captureRiverSnapshot: () => {
        requestManualSnapshot(state);
        diorama.updateScene(state, 0.016);
        if (state.snapshotSeq !== lastRenderedSnapSeq) {
            lastRenderedSnapSeq = state.snapshotSeq;
            renderSnapshotPreview();
        }
    },
    stepSeconds: (sec, stepSec = 0.05) => {
        const count = Math.ceil(sec / stepSec);
        for (let i = 0; i < count; i++) stepSimulation(state, stepSec, { deterministic: true });
        diorama.updateScene(state, 0.016);
        if (state.snapshotSeq !== lastRenderedSnapSeq) {
            lastRenderedSnapSeq = state.snapshotSeq;
            renderSnapshotPreview();
        }
        updateHUD();
    },
};
