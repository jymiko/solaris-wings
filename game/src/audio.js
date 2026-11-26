export function createAudioEngine(enabled = true) {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let windGain = null;
  let warnTimer = 0;

  function unlock() {
    if (!enabled || ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    ctx = new AudioCtx();

    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 68;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 260;

    engineGain = ctx.createGain();
    engineGain.gain.value = 0.025;

    engineOsc.connect(filter);
    filter.connect(engineGain);
    engineGain.connect(ctx.destination);
    engineOsc.start();

    // Soft airflow hiss buffer
    const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;

    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 520;
    windGain = ctx.createGain();
    windGain.gain.value = 0.015;
    noise.connect(band);
    band.connect(windGain);
    windGain.connect(ctx.destination);
    noise.start();
  }

  function playTone(freq, duration, gainVal = 0.09, type = 'triangle') {
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    g.gain.setValueAtTime(gainVal, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  }

  function playGateChime() {
    playTone(587.3, 0.14, 0.08, 'sine');
    setTimeout(() => playTone(880, 0.22, 0.08, 'sine'), 75);
  }

  function update(dt, state) {
    if (!ctx || !engineOsc || !engineGain) return;
    const active = state.status === 'flying';
    const throttle = Number.isFinite(state.throttle) ? state.throttle : 0;
    const speed = Number.isFinite(state.speed) ? state.speed : 0;
    const targetFreq = active ? 56 + throttle * 74 + (state.afterburner ? 28 : 0) : 44;
    const targetGain = active ? 0.022 + throttle * 0.036 + (state.afterburner ? 0.024 : 0) : 0.006;
    if (Number.isFinite(targetFreq)) engineOsc.frequency.setTargetAtTime(targetFreq, ctx.currentTime, 0.08);
    if (Number.isFinite(targetGain)) engineGain.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.08);
    if (windGain) {
      const wg = active ? Math.min(0.04, speed * 0.0003) : 0.004;
      if (Number.isFinite(wg)) windGain.gain.setTargetAtTime(wg, ctx.currentTime, 0.1);
    }

    warnTimer -= dt;
    if (active && (state.stallWarning || state.terrainWarning) && warnTimer <= 0) {
      warnTimer = 0.55;
      playTone(state.terrainWarning ? 440 : 660, 0.12, 0.06, 'square');
    }
  }

  return { unlock, playGateChime, update };
}
