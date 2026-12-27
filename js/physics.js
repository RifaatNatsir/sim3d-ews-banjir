/**
 * Pure ESM physics & dual-sensor state machine for the standalone EWS Banjir 3D simulation.
 * Mirrors the rules of backend/services/floodState.js, firmware/sensor_node/sensor_node.ino,
 * and firmware/libraries/EwsProtocol/src/EwsProtocol.h with zero DOM or Three.js dependencies.
 */

export const THRESHOLDS = Object.freeze({
    blindZoneCm: 20,
    awasCm: 30,
    siagaCm: 50,
    minDistanceCm: 15,
    maxDistanceCm: 90,
    validationMs: 12000,
    staleMs: 30000,
    floatHysteresisCm: 0.8,
});

export const SECURITY_THRESHOLDS = Object.freeze({
    pirEscalateMs: 3000,
    pirHoldSec: 7.0,
    tamperHoldSec: 8.0,
    camFlashSec: 0.65,
});

const INTRUDER_APPROACH_SEC = 1.6;
const INTRUDER_RETREAT_SEC = 1.4;

const WATER_SLEW_CM_PER_SEC = 14;
const SAMPLE_INTERVAL_SEC = 0.1; // 10 Hz ultrasonic sampling
const RADIO_INTERVAL_SEC = 0.5; // 2 Hz ESP-NOW telemetry heartbeats
const DEBRIS_ANOMALY_DISTANCE_CM = 24;
const DEBRIS_TRAVEL_SEC = 2.0;
const DEBRIS_HOLD_SEC = 16.0;
const WINDOW_SIZE = 5;

function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
}

/**
 * Mirrors computeFilteredMm() in firmware/sensor_node/sensor_node.ino:
 * sorts up to 5 samples; for >= 4 samples drops min & max and averages middle values,
 * otherwise returns the median.
 */
export function computeMedianTrimmed(samples) {
    if (!Array.isArray(samples) || samples.length === 0) return THRESHOLDS.maxDistanceCm;
    const sorted = [...samples].sort((a, b) => a - b);
    if (sorted.length >= 4) {
        let sum = 0;
        for (let i = 1; i < sorted.length - 1; i++) sum += sorted[i];
        return sum / (sorted.length - 2);
    }
    return sorted[Math.floor(sorted.length / 2)];
}

export function createSimState(initialDistanceCm = 75) {
    const startCm = clamp(initialDistanceCm, THRESHOLDS.minDistanceCm, THRESHOLDS.maxDistanceCm);
    const initiallyWet = startCm <= THRESHOLDS.awasCm;
    return {
        trueWaterDistanceCm: startCm,
        targetDistanceCm: startCm,
        measuredDistanceCm: startCm,
        rawSamples: Array(WINDOW_SIZE).fill(startCm),
        blindZoneActive: startCm <= THRESHOLDS.blindZoneCm,
        floatWet: initiallyWet,
        floatLift: initiallyWet ? 1 : 0,
        debrisActive: false,
        debrisPhase: 'idle', // 'idle' | 'entering' | 'holding' | 'exiting'
        debrisPosition: 0, // 0 = away, 1 = directly under JSN-SR04T probe
        debrisHoldSec: 0,
        debrisUnderProbe: false,
        espNowOnline: true,
        espNowSeq: 1,
        espNowPulseAge: 0,
        lastPacketAgeMs: 0,
        elapsedMs: 0,
        pendingSinceMs: null,
        validationRemainingMs: 0,
        status: initiallyWet ? 'AWAS' : startCm <= THRESHOLDS.siagaCm ? 'SIAGA' : 'NORMAL',
        alarmActive: initiallyWet,
        lastReportedStatus: initiallyWet
            ? 'AWAS'
            : startCm <= THRESHOLDS.siagaCm
              ? 'SIAGA'
              : 'NORMAL',
        lastReportedFloat: initiallyWet,
        timeScale: 1,
        scenario: 'normal',
        sampleAccumSec: 0,
        radioAccumSec: 0,
        ultrasonicPulseAge: 0,
        // Anti-vandalism security state (strictly independent of flood alarmActive)
        maintenanceMode: true,
        box1Open: true,
        box2Open: true,
        pirTriggered: false,
        pirElapsedMs: 0,
        pirCountdownMs: 0,
        intruderActive: false,
        intruderMode: 'none', // 'none' | 'pir' | 'tamper'
        intruderPhase: 'idle', // 'idle' | 'approaching' | 'active' | 'retreating'
        intruderProgress: 0,
        intruderHoldSec: 0,
        tamperBox1: false,
        tamperBox2: false,
        securityStatus: 'PERAWATAN', // 'PERAWATAN' | 'AMAN' | 'GERAKAN_PIR' | 'VANDALISME' | 'TAMPER_DARURAT'
        localBuzzerActive: false,
        camFlashAge: 999,
        lastSecurityEvent: null, // null | 'ALERT_VANDAL' | 'ALERT_TAMPER'
        snapshotSeq: 0,
        lastSnapshotReason: null, // null | 'SIAGA' | 'PENGAWASAN' | 'AWAS' | 'VANDALISME' | 'TAMPER' | 'MANUAL'
        lastAutoFloodStatus: initiallyWet
            ? 'AWAS'
            : startCm <= THRESHOLDS.siagaCm
              ? 'SIAGA'
              : 'NORMAL',
    };
}

function triggerSnapshot(state, reason) {
    if (state.box1Open || state.box2Open) return false;
    state.snapshotSeq += 1;
    state.lastSnapshotReason = reason;
    state.camFlashAge = 0;
    return true;
}

export function requestManualSnapshot(state) {
    triggerSnapshot(state, 'MANUAL');
    return state;
}

export function setTargetDistance(state, cm) {
    const num = Number(cm);
    if (!Number.isFinite(num)) return state.targetDistanceCm;
    state.targetDistanceCm = clamp(num, THRESHOLDS.minDistanceCm, THRESHOLDS.maxDistanceCm);
    return state.targetDistanceCm;
}

export function setEspNowOnline(state, online) {
    const next = Boolean(online);
    if (next && !state.espNowOnline) {
        // Trigger immediate packet flush on reconnect
        state.radioAccumSec = RADIO_INTERVAL_SEC;
    }
    state.espNowOnline = next;
    return state.espNowOnline;
}

export function setTimeScale(state, scale) {
    state.timeScale = scale >= 5 ? 5 : 1;
    return state.timeScale;
}

export function triggerDebrisAnomaly(state) {
    state.debrisActive = true;
    state.debrisPhase = 'entering';
    state.debrisHoldSec = DEBRIS_HOLD_SEC;
    return state;
}

export function clearDebrisAnomaly(state) {
    state.debrisActive = false;
    state.debrisPhase = 'idle';
    state.debrisPosition = 0;
    state.debrisHoldSec = 0;
    state.debrisUnderProbe = false;
    return state;
}

export function setMaintenanceMode(state, enabled) {
    const next = Boolean(enabled);
    state.maintenanceMode = next;
    state.pirTriggered = false;
    state.pirElapsedMs = 0;
    state.pirCountdownMs = 0;
    state.intruderActive = false;
    state.intruderMode = 'none';
    state.intruderPhase = 'idle';
    state.intruderProgress = 0;
    state.intruderHoldSec = 0;
    state.tamperBox1 = false;
    state.tamperBox2 = false;
    state.localBuzzerActive = false;
    state.lastSecurityEvent = null;
    if (next) {
        state.securityStatus = 'PERAWATAN';
    } else {
        state.box1Open = false;
        state.box2Open = false;
        state.securityStatus = 'AMAN';
    }
    return state;
}

export function setBoxesOpenState(state, open, which = 'both') {
    const next = Boolean(open);
    if (which === 'both' || which === 'box1') state.box1Open = next;
    if (which === 'both' || which === 'box2') state.box2Open = next;
    evaluateSecurityState(state);
    return state;
}

export function triggerPirIntruder(state) {
    setMaintenanceMode(state, false);
    state.scenario = 'pir';
    state.intruderActive = true;
    state.intruderMode = 'pir';
    state.intruderPhase = 'approaching';
    state.intruderProgress = 0;
    state.intruderHoldSec = SECURITY_THRESHOLDS.pirHoldSec;
    return state;
}

export function triggerTamperAttack(state) {
    setMaintenanceMode(state, false);
    state.scenario = 'tamper';
    state.intruderActive = true;
    state.intruderMode = 'tamper';
    state.intruderPhase = 'approaching';
    state.intruderProgress = 0;
    state.intruderHoldSec = SECURITY_THRESHOLDS.tamperHoldSec;
    return state;
}

export function resetSecurityAlert(state) {
    state.intruderActive = false;
    state.intruderMode = 'none';
    state.intruderPhase = 'idle';
    state.intruderProgress = 0;
    state.intruderHoldSec = 0;
    state.pirTriggered = false;
    state.pirElapsedMs = 0;
    state.pirCountdownMs = 0;
    state.tamperBox1 = false;
    state.tamperBox2 = false;
    state.localBuzzerActive = false;
    state.lastSecurityEvent = null;
    if (state.maintenanceMode) {
        state.securityStatus = 'PERAWATAN';
    } else {
        state.box1Open = false;
        state.box2Open = false;
        state.securityStatus = 'AMAN';
    }
    return state;
}

export function applyScenario(state, scenario) {
    state.scenario = scenario;
    switch (scenario) {
        case 'normal':
            clearDebrisAnomaly(state);
            setEspNowOnline(state, true);
            setTargetDistance(state, 75);
            resetSecurityAlert(state);
            break;
        case 'flood':
            clearDebrisAnomaly(state);
            setEspNowOnline(state, true);
            setTargetDistance(state, 24);
            break;
        case 'anomaly':
            setEspNowOnline(state, true);
            setTargetDistance(state, 75);
            triggerDebrisAnomaly(state);
            break;
        case 'espnow_lost':
            clearDebrisAnomaly(state);
            setEspNowOnline(state, false);
            break;
        case 'pir':
            clearDebrisAnomaly(state);
            setEspNowOnline(state, true);
            triggerPirIntruder(state);
            break;
        case 'tamper':
            clearDebrisAnomaly(state);
            setEspNowOnline(state, true);
            triggerTamperAttack(state);
            break;
        default:
            break;
    }
    return state;
}

function updateFloatState(state, simDt) {
    if (!state.floatWet && state.trueWaterDistanceCm <= THRESHOLDS.awasCm) {
        state.floatWet = true;
    } else if (
        state.floatWet &&
        state.trueWaterDistanceCm > THRESHOLDS.awasCm + THRESHOLDS.floatHysteresisCm
    ) {
        state.floatWet = false;
    }

    // Gentle physical buoyancy ramp between 34 cm and 28.5 cm
    let targetLift = 0;
    if (state.trueWaterDistanceCm <= 28.5) targetLift = 1;
    else if (state.trueWaterDistanceCm < 34) {
        targetLift = clamp((34 - state.trueWaterDistanceCm) / (34 - 28.5), 0, 1);
    }
    if (state.floatWet) targetLift = Math.max(targetLift, 0.72);
    const liftSpeed = 1 - Math.exp(-8 * simDt);
    state.floatLift += (targetLift - state.floatLift) * liftSpeed;
}

function updateDebris(state, simDt) {
    if (!state.debrisActive) {
        state.debrisUnderProbe = false;
        return;
    }
    if (state.debrisPhase === 'entering') {
        state.debrisPosition = Math.min(1, state.debrisPosition + simDt / DEBRIS_TRAVEL_SEC);
        if (state.debrisPosition >= 1) {
            state.debrisPhase = 'holding';
        }
    } else if (state.debrisPhase === 'holding') {
        state.debrisHoldSec -= simDt;
        if (state.debrisHoldSec <= 0) {
            state.debrisHoldSec = 0;
            state.debrisPhase = 'exiting';
        }
    } else if (state.debrisPhase === 'exiting') {
        state.debrisPosition = Math.min(2, state.debrisPosition + simDt / DEBRIS_TRAVEL_SEC);
        if (state.debrisPosition >= 2) {
            clearDebrisAnomaly(state);
        }
    }
    // Probe echo hits the floating wood log when debris is centered under X = -21.0
    state.debrisUnderProbe =
        state.debrisActive && state.debrisPosition >= 0.78 && state.debrisPosition <= 1.22;
}

function takeUltrasonicSample(state, deterministic) {
    const baseDist = state.debrisUnderProbe
        ? Math.min(state.trueWaterDistanceCm, DEBRIS_ANOMALY_DISTANCE_CM)
        : state.trueWaterDistanceCm;
    const noise = deterministic ? 0 : (Math.random() * 2 - 1) * 0.35;
    const raw = clamp(baseDist + noise, THRESHOLDS.minDistanceCm, THRESHOLDS.maxDistanceCm);

    state.rawSamples.push(raw);
    if (state.rawSamples.length > WINDOW_SIZE) state.rawSamples.shift();

    const filtered = computeMedianTrimmed(state.rawSamples);
    if (filtered <= THRESHOLDS.blindZoneCm) {
        state.measuredDistanceCm = THRESHOLDS.blindZoneCm;
        state.blindZoneActive = true;
    } else {
        state.measuredDistanceCm = Math.round(filtered * 10) / 10;
        state.blindZoneActive = false;
    }
}

function evaluateGatewayState(state) {
    const dist = state.measuredDistanceCm;
    const wet = state.floatWet;
    const prevAlarm = state.alarmActive;

    let nextStatus;
    let nextPending = state.pendingSinceMs;
    let remainingMs = 0;

    if (dist <= THRESHOLDS.awasCm && wet) {
        nextStatus = 'AWAS';
        nextPending = null;
    } else if (dist <= THRESHOLDS.awasCm && !wet) {
        if (nextPending === null) nextPending = state.elapsedMs;
        const heldMs = state.elapsedMs - nextPending;
        if (heldMs >= THRESHOLDS.validationMs) {
            nextStatus = 'ANOMALI';
            remainingMs = 0;
        } else {
            nextStatus = 'PENGAWASAN';
            remainingMs = Math.max(0, THRESHOLDS.validationMs - heldMs);
        }
    } else if (wet) {
        // Conflicting sensors (distance > 30 cm while float is still wet): never declare recovered
        nextStatus = 'PENGAWASAN';
        nextPending = null;
    } else if (dist <= THRESHOLDS.siagaCm) {
        nextStatus = 'SIAGA';
        nextPending = null;
    } else {
        nextStatus = 'NORMAL';
        nextPending = null;
    }

    state.pendingSinceMs = nextPending;
    state.validationRemainingMs = remainingMs;
    state.status = nextStatus;

    // Auto-capture river snapshot via ESP32-CAM on entering SIAGA, PENGAWASAN, or AWAS
    if (
        nextStatus !== state.lastAutoFloodStatus &&
        ['SIAGA', 'PENGAWASAN', 'AWAS'].includes(nextStatus)
    ) {
        triggerSnapshot(state, nextStatus);
    }
    state.lastAutoFloodStatus = nextStatus;

    // Hysteresis: alarm latches ON at verified AWAS and only clears on fresh NORMAL (> 50 cm & dry)
    state.alarmActive = nextStatus === 'AWAS' || (prevAlarm && nextStatus !== 'NORMAL');
}

function computeCandidateCondition(state) {
    if (state.measuredDistanceCm <= THRESHOLDS.awasCm && state.floatWet) return 'AWAS';
    if (state.measuredDistanceCm <= THRESHOLDS.awasCm && !state.floatWet) return 'PENGAWASAN';
    if (state.floatWet) return 'PENGAWASAN';
    if (state.measuredDistanceCm <= THRESHOLDS.siagaCm) return 'SIAGA';
    return 'NORMAL';
}

function updateIntruderAndSecurity(state, simDt) {
    if (state.intruderActive) {
        if (state.intruderPhase === 'approaching') {
            state.intruderProgress = Math.min(
                1,
                state.intruderProgress + simDt / INTRUDER_APPROACH_SEC
            );
            if (state.intruderProgress >= 1) {
                state.intruderPhase = 'active';
                if (state.intruderMode === 'tamper' && !state.box1Open) {
                    state.box1Open = true;
                }
            }
        } else if (state.intruderPhase === 'active') {
            state.intruderHoldSec -= simDt;
            if (state.intruderHoldSec <= 0) {
                state.intruderHoldSec = 0;
                state.intruderPhase = 'retreating';
            }
        } else if (state.intruderPhase === 'retreating') {
            state.intruderProgress = Math.max(
                0,
                state.intruderProgress - simDt / INTRUDER_RETREAT_SEC
            );
            if (state.intruderProgress <= 0) {
                state.intruderActive = false;
                state.intruderMode = 'none';
                state.intruderPhase = 'idle';
                state.pirTriggered = false;
                state.pirElapsedMs = 0;
            }
        }
    }

    if (
        state.intruderActive &&
        state.intruderProgress >= 0.65 &&
        !state.maintenanceMode
    ) {
        state.pirTriggered = true;
        state.pirElapsedMs += simDt * 1000;
    } else if (!state.intruderActive) {
        state.pirTriggered = false;
        state.pirElapsedMs = 0;
        state.pirCountdownMs = 0;
    }

    evaluateSecurityState(state);
}

function evaluateSecurityState(state) {
    if (state.maintenanceMode) {
        state.tamperBox1 = false;
        state.tamperBox2 = false;
        state.pirTriggered = false;
        state.pirElapsedMs = 0;
        state.pirCountdownMs = 0;
        state.localBuzzerActive = false;
        state.lastSecurityEvent = null;
        state.securityStatus = 'PERAWATAN';
        return;
    }

    const prevStatus = state.securityStatus;
    state.tamperBox1 = state.box1Open;
    state.tamperBox2 = state.box2Open;

    if (state.tamperBox1 || state.tamperBox2) {
        state.securityStatus = 'TAMPER_DARURAT';
        state.localBuzzerActive = true;
        state.lastSecurityEvent = 'ALERT_TAMPER';
        state.pirCountdownMs = 0;
        if (prevStatus !== 'TAMPER_DARURAT') {
            state.radioAccumSec = RADIO_INTERVAL_SEC;
        }
    } else if (state.pirTriggered) {
        if (state.pirElapsedMs >= SECURITY_THRESHOLDS.pirEscalateMs) {
            state.securityStatus = 'VANDALISME';
            state.localBuzzerActive = true;
            state.lastSecurityEvent = 'ALERT_VANDAL';
            state.pirCountdownMs = 0;
            if (prevStatus !== 'VANDALISME') {
                triggerSnapshot(state, 'VANDALISME');
                state.radioAccumSec = RADIO_INTERVAL_SEC;
            }
        } else if (prevStatus !== 'VANDALISME' && prevStatus !== 'TAMPER_DARURAT') {
            state.securityStatus = 'GERAKAN_PIR';
            state.pirCountdownMs = Math.max(
                0,
                SECURITY_THRESHOLDS.pirEscalateMs - state.pirElapsedMs
            );
        }
    } else if (!state.localBuzzerActive) {
        state.securityStatus = 'AMAN';
        state.pirCountdownMs = 0;
    }
}

export function stepSimulation(state, dtSec, options = {}) {
    const deterministic = options.deterministic === true;
    const rawDt = Math.max(0, Number(dtSec) || 0);
    const clampedDt = Math.min(rawDt, 0.25);
    const simDt = clampedDt * state.timeScale;

    if (simDt <= 0) return state;

    state.elapsedMs += simDt * 1000;
    state.espNowPulseAge += clampedDt;
    state.camFlashAge += clampedDt;
    state.ultrasonicPulseAge = (state.ultrasonicPulseAge + clampedDt) % 0.5;

    // 1. Water level slew toward target
    const diff = state.targetDistanceCm - state.trueWaterDistanceCm;
    const maxStep = WATER_SLEW_CM_PER_SEC * simDt;
    if (Math.abs(diff) <= maxStep) state.trueWaterDistanceCm = state.targetDistanceCm;
    else state.trueWaterDistanceCm += Math.sign(diff) * maxStep;

    // 2. Float switch physical buoyancy & hysteresis
    updateFloatState(state, simDt);

    // 3. Floating debris anomaly path
    updateDebris(state, simDt);

    // 4. Anti-vandalism intruder, PIR & Tamper NC state (independent of flood alarm!)
    updateIntruderAndSecurity(state, simDt);

    // 5. JSN-SR04T ultrasonic sampling (10 Hz)
    state.sampleAccumSec += simDt;
    while (state.sampleAccumSec >= SAMPLE_INTERVAL_SEC) {
        state.sampleAccumSec -= SAMPLE_INTERVAL_SEC;
        takeUltrasonicSample(state, deterministic);
    }

    // 5. ESP-NOW radio link & gateway dual-sensor state machine
    if (state.espNowOnline) {
        state.radioAccumSec += simDt;
        const candidate = computeCandidateCondition(state);
        const urgentChange =
            candidate !== state.lastReportedStatus || state.floatWet !== state.lastReportedFloat;
        if (urgentChange || state.radioAccumSec >= RADIO_INTERVAL_SEC) {
            state.radioAccumSec = 0;
            state.lastPacketAgeMs = 0;
            state.espNowSeq += 1;
            state.espNowPulseAge = 0;
            state.lastReportedStatus = candidate;
            state.lastReportedFloat = state.floatWet;
            evaluateGatewayState(state);
        }
    } else {
        state.lastPacketAgeMs += simDt * 1000;
        if (state.lastPacketAgeMs > THRESHOLDS.staleMs) {
            state.status = 'STALE';
            // Keep alarmActive latched if an incident was active before link loss
        }
    }

    return state;
}
