// Every sound is synthesised live: a puttering engine whose note follows
// the throttle, a chime arpeggio for each ring, a stall beeper, a
// touchdown thump and a small jingle when the sortie is complete.
// No audio files, nothing fetched, silence until the first key or click.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let rainGain = null;
  let muted = false;

  function ensureStarted() {
    if (ctx) {
      if (ctx.state === "suspended") ctx.resume();
      return true;
    }
    const Factory = window.AudioContext || window.webkitAudioContext;
    if (!Factory) return false;
    ctx = new Factory();
    engineOsc = ctx.createOscillator();
    engineOsc.type = "sawtooth";
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();
    // Rain patter: looped filtered noise, gain follows the squall.
    const noise = noiseSource();
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = "bandpass";
    rainFilter.frequency.value = 2600;
    rainFilter.Q.value = 0.45;
    rainGain = ctx.createGain();
    rainGain.gain.value = 0;
    noise.connect(rainFilter).connect(rainGain).connect(ctx.destination);
    noise.start();
    return true;
  }

  function noiseSource() {
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 22222;
    for (let i = 0; i < length; i++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      data[i] = seed / 0x40000000 - 1;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    return source;
  }

  function rain(intensity, flying) {
    if (!ctx || !rainGain) return;
    const target = muted || !flying ? 0 : 0.012 + intensity * 0.05;
    rainGain.gain.setTargetAtTime(target, ctx.currentTime, 0.4);
  }

  function thunder() {
    if (!ctx || muted) return;
    const source = noiseSource();
    source.loop = false;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(320, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(70, ctx.currentTime + 1.8);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.22, ctx.currentTime + 0.16);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 2.4);
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start(ctx.currentTime + 0.35);
    source.stop(ctx.currentTime + 2.9);
  }

  function splash(delivered) {
    if (!ctx || muted) return;
    const source = noiseSource();
    source.loop = false;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(1500, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(420, ctx.currentTime + 0.5);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.2, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.65);
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start();
    source.stop(ctx.currentTime + 0.75);
    if (delivered) [784, 1046, 1318].forEach((f, i) => tone(f, 0.12 + i * 0.11, 0.45, "triangle", 0.16));
  }

  function crateDrop() {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(320, ctx.currentTime + 0.7);
    gain.gain.setValueAtTime(0.07, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.75);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.85);
  }

  function tone(freq, start, length, type = "sine", volume = 0.16) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t0 = ctx.currentTime + start;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(volume, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + length);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + length + 0.05);
  }

  function engine(throttle, speed, flying) {
    if (!ctx || !engineOsc) return;
    const target = muted || !flying ? 0 : 0.028 + throttle * 0.05;
    engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.12);
    engineOsc.frequency.setTargetAtTime(52 + throttle * 74 + speed * 0.22, ctx.currentTime, 0.1);
  }

  function ringChime(centred) {
    const notes = centred ? [880, 1174, 1568, 2093] : [784, 1046, 1318];
    notes.forEach((freq, i) => tone(freq, i * 0.09, 0.42, "triangle", 0.17));
  }

  function stallBeep() {
    tone(1180, 0, 0.14, "square", 0.05);
    tone(1180, 0.2, 0.14, "square", 0.05);
  }

  function thump(hard) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(hard ? 72 : 96, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(38, ctx.currentTime + 0.28);
    gain.gain.setValueAtTime(hard ? 0.32 : 0.2, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.34);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.4);
  }

  function jingle() {
    [523, 659, 784, 1046, 784, 1046].forEach((freq, i) =>
      tone(freq, i * 0.14, 0.5, "triangle", 0.16));
  }

  function warning() {
    tone(392, 0, 0.22, "triangle", 0.14);
    tone(330, 0.24, 0.3, "triangle", 0.14);
  }

  return {
    ensureStarted, engine, ringChime, stallBeep, thump, jingle, warning,
    rain, thunder, splash, crateDrop,
    toggleMute() { muted = !muted; return muted; },
    get muted() { return muted; },
  };
}
