// Top Football 7v7 — synthesized sound: whistle, kicks, crowd.
// No audio files: every sound is built from oscillators and filtered noise
// in WebAudio, created lazily on the first user gesture (browser policy).

let ctx = null;
let master = null;
let crowdGain = null;
let muted = false;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  startCrowd();
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}
export const isMuted = () => muted;

function noiseBuffer(seconds) {
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

// A soft looping crowd bed: band-passed noise at low volume that swells
// when swellCrowd() is called (goals, near misses).
function startCrowd() {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(2);
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 500;
  filter.Q.value = 0.6;
  crowdGain = ctx.createGain();
  crowdGain.gain.value = 0.035;
  src.connect(filter).connect(crowdGain).connect(master);
  src.start();
}

export function swellCrowd(big) {
  if (!ctx || !crowdGain) return;
  const t = ctx.currentTime;
  crowdGain.gain.cancelScheduledValues(t);
  crowdGain.gain.setValueAtTime(crowdGain.gain.value, t);
  crowdGain.gain.linearRampToValueAtTime(big ? 0.30 : 0.16, t + 0.12);
  crowdGain.gain.exponentialRampToValueAtTime(0.035, t + (big ? 3.2 : 1.4));
}

export function whistle(times = 1) {
  if (!ctx) return;
  for (let i = 0; i < times; i++) {
    const t0 = ctx.currentTime + i * 0.28;
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = 2350;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    for (let k = 0; k < 6; k++) {           // trill
      g.gain.linearRampToValueAtTime(0.06, t0 + k * 0.03 + 0.015);
      g.gain.linearRampToValueAtTime(0.02, t0 + k * 0.03 + 0.03);
    }
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
    osc.connect(g).connect(master);
    osc.start(t0); osc.stop(t0 + 0.24);
  }
}

export function kickSound(power) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(0.08);
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 300 + power * 500;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.25 * (0.4 + power), t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
  src.connect(filter).connect(g).connect(master);
  src.start(t);
}

export function uiClick() {
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(660, t);
  osc.frequency.exponentialRampToValueAtTime(880, t + 0.05);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.08, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
  osc.connect(g).connect(master);
  osc.start(t); osc.stop(t + 0.08);
}
