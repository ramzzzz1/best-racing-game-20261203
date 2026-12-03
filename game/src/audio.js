// Sound, synthesised live with WebAudio — no audio files.
// Engine hum follows speed, tyres hiss while drifting, and the countdown,
// lap and finish get short tones.
export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let skidGain = null;
  let started = false;

  function ensure() {
    if (started) return true;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      return false;
    }
    started = true;
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 60;
    engineOsc2 = ctx.createOscillator();
    engineOsc2.type = 'square';
    engineOsc2.frequency.value = 90;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 900;
    engineOsc.connect(engineFilter);
    engineOsc2.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(ctx.destination);
    engineOsc.start();
    engineOsc2.start();

    // Skid: looped noise through a band-pass, silent until a drift.
    const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    const skidSrc = ctx.createBufferSource();
    skidSrc.buffer = noise;
    skidSrc.loop = true;
    const skidFilter = ctx.createBiquadFilter();
    skidFilter.type = 'bandpass';
    skidFilter.frequency.value = 1100;
    skidGain = ctx.createGain();
    skidGain.gain.value = 0;
    skidSrc.connect(skidFilter);
    skidFilter.connect(skidGain);
    skidGain.connect(ctx.destination);
    skidSrc.start();
    return true;
  }

  function tone(freq, at, dur, type = 'sine', vol = 0.25) {
    if (!ctx) return;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, ctx.currentTime + at);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + at + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime + at);
    osc.stop(ctx.currentTime + at + dur + 0.02);
  }

  return {
    /** Call from a user gesture (start button / first key). */
    unlock() {
      if (ensure() && ctx.state === 'suspended') void ctx.resume();
    },
    /** Per-frame: speed in m/s, 0..1 throttle, whether drifting. */
    update(speedKmh, throttle, drifting) {
      if (!ctx) return;
      const f = 55 + (speedKmh / 223) * 165;
      engineOsc.frequency.setTargetAtTime(f, ctx.currentTime, 0.06);
      engineOsc2.frequency.setTargetAtTime(f * 1.5 + 3, ctx.currentTime, 0.06);
      engineGain.gain.setTargetAtTime(0.05 + throttle * 0.05 + (speedKmh / 223) * 0.04, ctx.currentTime, 0.1);
      skidGain.gain.setTargetAtTime(drifting ? 0.12 : 0, ctx.currentTime, 0.08);
    },
    beep(final) {
      if (!ctx) return;
      tone(final ? 880 : 440, 0, final ? 0.5 : 0.18, 'sine', 0.3);
    },
    lap() {
      if (!ctx) return;
      tone(660, 0, 0.12, 'triangle', 0.25);
      tone(990, 0.12, 0.2, 'triangle', 0.25);
    },
    finish() {
      if (!ctx) return;
      [523, 659, 784, 1047].forEach((freq, i) => tone(freq, i * 0.14, 0.35, 'triangle', 0.28));
    },
    scrape() {
      if (!ctx) return;
      tone(180, 0, 0.12, 'sawtooth', 0.12);
    },
  };
}
