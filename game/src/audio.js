export function createAudioEngine(enabled = true) {
  let ctx = null;
  let muted = false;
  let masterGain = null;
  let coreOsc = null;
  let whineOsc = null;
  let coreGain = null;
  let whineGain = null;
  let windGain = null;
  let windFilter = null;
  let warnTimer = 0;
  let wasOnGround = false;

  function unlock() {
    if (!enabled || ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    ctx = new AudioCtx();

    masterGain = ctx.createGain();
    masterGain.gain.value = muted ? 0 : 1;
    masterGain.connect(ctx.destination);

    coreOsc = ctx.createOscillator();
    coreOsc.type = 'sawtooth';
    coreOsc.frequency.value = 64;
    const lowFilter = ctx.createBiquadFilter();
    lowFilter.type = 'lowpass';
    lowFilter.frequency.value = 240;
    coreGain = ctx.createGain();
    coreGain.gain.value = 0.024;
    coreOsc.connect(lowFilter);
    lowFilter.connect(coreGain);
    coreGain.connect(masterGain);
    coreOsc.start();

    whineOsc = ctx.createOscillator();
    whineOsc.type = 'triangle';
    whineOsc.frequency.value = 420;
    whineGain = ctx.createGain();
    whineGain.gain.value = 0.008;
    whineOsc.connect(whineGain);
    whineGain.connect(masterGain);
    whineOsc.start();

    const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;

    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 540;
    windGain = ctx.createGain();
    windGain.gain.value = 0.012;
    noise.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(masterGain);
    noise.start();
  }

  function toggleMute() {
    muted = !muted;
    if (masterGain && ctx) {
      masterGain.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.04);
    }
    return muted;
  }

  function playTone(freq, duration, gainVal = 0.08, type = 'sine', delaySec = 0) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(gainVal, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
    osc.connect(g);
    g.connect(masterGain);
    osc.start(t0);
    osc.stop(t0 + duration);
  }

  function playGateChime() {
    playTone(587.3, 0.13, 0.075, 'sine', 0);
    playTone(880.0, 0.22, 0.075, 'sine', 0.07);
  }

  function playDropChime() {
    playTone(523.25, 0.12, 0.08, 'triangle', 0);
    playTone(659.25, 0.12, 0.08, 'triangle', 0.08);
    playTone(1046.5, 0.26, 0.08, 'sine', 0.16);
  }

  function playTouchdownChirp() {
    playTone(190, 0.09, 0.09, 'sawtooth', 0);
    playTone(420, 0.11, 0.05, 'triangle', 0.03);
  }

  function playCrashSound() {
    playTone(92, 0.45, 0.14, 'sawtooth', 0);
    playTone(64, 0.55, 0.12, 'square', 0.04);
  }

  function update(dt, state) {
    if (!ctx || !coreOsc || !coreGain) return;
    const active = state.status === 'flying';
    const thr = Number.isFinite(state.throttle) ? state.throttle : 0;
    const spd = Number.isFinite(state.speed) ? state.speed : 0;
    const gLoad = Number.isFinite(state.gLoad) ? Math.abs(state.gLoad) : 1;

    if (state.onGround && !wasOnGround && active) {
      playTouchdownChirp();
    }
    wasOnGround = state.onGround;

    const baseFreq = active ? 54 + thr * 72 + (state.afterburner ? 32 : 0) : 38;
    const baseGain = active ? 0.020 + thr * 0.034 + (state.afterburner ? 0.028 : 0) : 0.004;
    coreOsc.frequency.setTargetAtTime(baseFreq, ctx.currentTime, 0.08);
    coreGain.gain.setTargetAtTime(baseGain, ctx.currentTime, 0.08);

    if (whineOsc && whineGain) {
      whineOsc.frequency.setTargetAtTime(active ? 340 + thr * 520 : 220, ctx.currentTime, 0.1);
      whineGain.gain.setTargetAtTime(active ? 0.005 + thr * 0.011 : 0.001, ctx.currentTime, 0.1);
    }

    if (windGain && windFilter) {
      const buffet = Math.max(0, gLoad - 2.2) * 0.006;
      const wg = active ? Math.min(0.048, spd * 0.00028 + buffet) : 0.002;
      windGain.gain.setTargetAtTime(wg, ctx.currentTime, 0.09);
      windFilter.frequency.setTargetAtTime(380 + spd * 4.2, ctx.currentTime, 0.1);
    }

    warnTimer -= dt;
    if (active && (state.stallWarning || state.terrainWarning || state.egtOverheat) && warnTimer <= 0) {
      warnTimer = 0.52;
      const f = state.terrainWarning ? 440 : state.egtOverheat ? 784 : 660;
      playTone(f, 0.11, 0.055, 'square');
    }
  }

  return { unlock, toggleMute, playGateChime, playDropChime, playCrashSound, update };
}
