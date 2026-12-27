/**
 * Optional WebAudio alert synthesizer:
 *  - Channel 1: Dual-tone flood warning siren (660-940 Hz sweep) for AWAS.
 *  - Channel 2: Sharp intermittent piezo buzzer (2400 Hz beep-beep) for PIR / Tamper.
 * Muted by default to respect browser autoplay policies.
 */
export function createSirenAudio() {
    let ctx = null;
    let sirenGain = null;
    let buzzerGain = null;
    let buzzerGate = null;
    let enabled = false;
    let alarmActive = false;
    let buzzerActive = false;

    function ensureGraph() {
        if (ctx) return true;
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return false;
        ctx = new AudioCtx();

        // Channel 1: Flood siren (slow dramatic sweep)
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = 780;

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 1800;

        const lfo = ctx.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.value = 1.6;

        const lfoGain = ctx.createGain();
        lfoGain.gain.value = 180;

        sirenGain = ctx.createGain();
        sirenGain.gain.value = 0;

        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);
        osc.connect(filter);
        filter.connect(sirenGain);
        sirenGain.connect(ctx.destination);

        osc.start();
        lfo.start();

        // Channel 2: Anti-vandalism piezo buzzer (fast sharp beep cadence)
        const bOsc = ctx.createOscillator();
        bOsc.type = 'square';
        bOsc.frequency.value = 2400;

        const bFilter = ctx.createBiquadFilter();
        bFilter.type = 'bandpass';
        bFilter.frequency.value = 2400;
        bFilter.Q.value = 2.0;

        buzzerGate = ctx.createGain();
        buzzerGate.gain.value = 0;

        const bLfo = ctx.createOscillator();
        bLfo.type = 'square';
        bLfo.frequency.value = 4.2;

        const bLfoDepth = ctx.createGain();
        bLfoDepth.gain.value = 0.5;

        const bOffset = ctx.createConstantSource();
        bOffset.offset.value = 0.5;

        buzzerGain = ctx.createGain();
        buzzerGain.gain.value = 0;

        bLfo.connect(bLfoDepth);
        bLfoDepth.connect(buzzerGate.gain);
        bOffset.connect(buzzerGate.gain);

        bOsc.connect(bFilter);
        bFilter.connect(buzzerGate);
        buzzerGate.connect(buzzerGain);
        buzzerGain.connect(ctx.destination);

        bOsc.start();
        bLfo.start();
        bOffset.start();
        return true;
    }

    function syncOutput() {
        if (!ctx || !sirenGain || !buzzerGain) return;
        const now = ctx.currentTime;
        const sirenTarget = enabled && alarmActive ? 0.08 : 0;
        const buzzerTarget = enabled && buzzerActive ? 0.045 : 0;

        sirenGain.gain.cancelScheduledValues(now);
        sirenGain.gain.setTargetAtTime(sirenTarget, now, sirenTarget > 0 ? 0.05 : 0.09);

        buzzerGain.gain.cancelScheduledValues(now);
        buzzerGain.gain.setTargetAtTime(buzzerTarget, now, buzzerTarget > 0 ? 0.03 : 0.06);
    }

    return {
        isEnabled() {
            return enabled;
        },
        setEnabled(next) {
            enabled = Boolean(next);
            if (enabled && ensureGraph() && ctx.state === 'suspended') {
                ctx.resume().catch(() => {});
            }
            syncOutput();
            return enabled;
        },
        setAlarmActive(active) {
            alarmActive = Boolean(active);
            syncOutput();
        },
        setBuzzerActive(active) {
            buzzerActive = Boolean(active);
            syncOutput();
        },
        dispose() {
            if (ctx) {
                ctx.close().catch(() => {});
                ctx = null;
                sirenGain = null;
                buzzerGain = null;
                buzzerGate = null;
            }
        },
    };
}
