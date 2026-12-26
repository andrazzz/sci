// Generated ambient sound. Nothing is created until the visitor switches it on.
import { state, on } from './state.js';

const MODES = {
  spanje: { root: 55, pulse: 2, cutoff: 320 },
  mir: { root: 82.4, pulse: 10, cutoff: 700 },
  zbranost: { root: 110, pulse: 18, cutoff: 1500 },
};
const RATIOS = [1, 1.5, 2.006, 3.01];

let ctx = null, master, filter, lfo, voices = [];

function build() {
  ctx = new AudioContext();
  master = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);
  filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  const pulse = ctx.createGain();
  pulse.gain.value = 0.85;
  filter.connect(pulse).connect(master);
  lfo = ctx.createOscillator();
  const depth = ctx.createGain();
  depth.gain.value = 0.15;
  lfo.connect(depth).connect(pulse.gain);
  lfo.start();
  voices = RATIOS.map((ratio, i) => {
    const osc = ctx.createOscillator();
    osc.type = i < 2 ? 'sine' : 'triangle';
    const gain = ctx.createGain();
    gain.gain.value = [0.4, 0.22, 0.1, 0.05][i];
    const drift = ctx.createOscillator();
    drift.frequency.value = 0.05 + i * 0.037;
    const cents = ctx.createGain();
    cents.gain.value = 6;
    drift.connect(cents).connect(osc.detune);
    osc.connect(gain).connect(filter);
    osc.start(); drift.start();
    return osc;
  });
  apply();
}

function apply() {
  if (!ctx) return;
  const m = MODES[state.mode], now = ctx.currentTime;
  voices.forEach((o, i) => o.frequency.setTargetAtTime(m.root * RATIOS[i], now, 0.6));
  filter.frequency.setTargetAtTime(m.cutoff, now, 0.6);
  lfo.frequency.setTargetAtTime(m.pulse, now, 0.6);
}

function chime() {
  if (!ctx || !audio.on) return;
  const scale = [1, 1.125, 1.333, 1.5, 1.778];
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.frequency.value = MODES[state.mode].root * 8 * scale[Math.floor(Math.random() * scale.length)];
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.14, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.6);
  osc.connect(gain).connect(master);
  osc.start(now);
  osc.stop(now + 1.7);
}

let sleeping = 0;

export const audio = {
  on: false,
  async toggle() {
    if (!ctx) build();
    audio.on = !audio.on;
    clearTimeout(sleeping);
    if (audio.on) await ctx.resume();
    master.gain.setTargetAtTime(audio.on ? 0.22 : 0, ctx.currentTime, 0.2);
    // Once faded out, stop the audio engine altogether.
    if (!audio.on) sleeping = setTimeout(() => ctx.suspend(), 900);
    return audio.on;
  },
  get started() { return ctx !== null; },
  get running() { return ctx?.state === 'running'; },
};

for (const event of ['wave', 'fire', 'plant', 'memory', 'region']) on(event, chime);
on('mode', apply);
document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) ctx.suspend();
  else if (audio.on) ctx.resume();
});
