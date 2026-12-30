// Synapse simulation and its controls. Pure numbers: it also works without WebGL.
import { SYNAPSE } from './config.js';
import { SYN_GAP } from './brain-data.js';
import { state, emit, on } from './state.js';
import { canvas2d, clamp, drawGlow } from './util.js';
import { TRANSMITTERS } from './data/chem.js';

const COUNT = SYNAPSE.vesicles * SYNAPSE.transmittersPerVesicle;
const gap = SYN_GAP;

export const sim = {
  strength: 0.6, released: 0, potential: SYNAPSE.rest, fires: 0, flash: 0, peak: SYNAPSE.rest,
  clock: 1.2,
  chem: TRANSMITTERS[0],
  vesicles: Array.from({ length: SYNAPSE.vesicles }, (_, i) => {
    const a = i * 2.4, r = 0.2 + 0.75 * Math.sqrt((i + 0.5) / SYNAPSE.vesicles);
    const home = [Math.cos(a) * r, gap + 0.45 + (i % 3) * 0.24, Math.sin(a) * r * 0.8];
    return { home, pos: [...home], phase: 0, busy: false };
  }),
  molecules: Array.from({ length: COUNT }, () => ({ on: false, p: [0, 0, 0], v: [0, 0, 0], age: 0 })),
  receptors: Array.from({ length: 13 }, (_, i) => {
    const a = i * 2.4, r = 1.1 * Math.sqrt(i / 13);
    return { pos: [Math.cos(a) * r, -gap - Math.pow(r / 1.3, 4) * 0.55 + 0.05, Math.sin(a) * r], lit: 0 };
  }),
};

const history = new Array(240).fill(SYNAPSE.rest);
let historyClock = 0;

// Where the receiver would sit by itself: with an inhibiting messenger other inputs push it up,
// so that there is something to hold back.
const DRIVEN = -61;
const resting = () => (sim.chem.sign < 0 ? DRIVEN : SYNAPSE.rest);

/** Fill the gap with another messenger. */
export function setChemistry(chem) {
  if (sim.chem === chem) return;
  sim.chem = chem;
  sim.fires = 0; sim.flash = 0; sim.potential = sim.peak = resting();
  history.fill(sim.potential);
  for (const m of sim.molecules) m.on = false;
}

function spike() {
  sim.released = Math.round(sim.strength * SYNAPSE.vesicles);
  sim.peak = sim.potential;
  const order = [...sim.vesicles.keys()].sort(() => Math.random() - 0.5).slice(0, sim.released);
  for (const i of order) Object.assign(sim.vesicles[i], { busy: true, phase: 0 });
  emit('spike', sim.released);
}

function release(vi) {
  const v = sim.vesicles[vi];
  for (let k = 0; k < SYNAPSE.transmittersPerVesicle; k++) {
    const m = sim.molecules[vi * SYNAPSE.transmittersPerVesicle + k];
    m.on = true; m.age = 0;
    m.p = [v.pos[0], gap - 0.02, v.pos[2]];
    const { speed, spread } = sim.chem;
    m.v = [(Math.random() - 0.5) * 0.7 * spread, -(0.35 + Math.random() * 0.75) * speed, (Math.random() - 0.5) * 0.7 * spread];
  }
}

export function stepSynapse(dt) {
  sim.clock += dt;
  if (sim.clock > SYNAPSE.interval) { sim.clock = 0; spike(); }
  sim.vesicles.forEach((v, i) => {
    if (!v.busy) return;
    v.phase += dt;
    const down = clamp(v.phase / 0.45, 0, 1);
    v.pos[1] = v.home[1] + (gap + 0.05 - v.home[1]) * down * down;
    if (down >= 1) { release(i); v.busy = false; v.phase = 0; v.pos[1] = v.home[1]; }
  });
  let hits = 0;
  for (const m of sim.molecules) {
    if (!m.on) continue;
    m.age += dt;
    for (let k = 0; k < 3; k++) m.p[k] += m.v[k] * dt;
    m.v[0] += (Math.random() - 0.5) * dt * 3 * sim.chem.wiggle;
    m.v[2] += (Math.random() - 0.5) * dt * 3 * sim.chem.wiggle;
    if (m.p[1] <= -gap) {
      m.on = false;
      hits++;
      for (const r of sim.receptors) if (Math.hypot(r.pos[0] - m.p[0], r.pos[2] - m.p[2]) < 0.33) { r.lit = 1; break; }
    } else if (m.age > 2.5 / Math.min(1, sim.chem.speed)) m.on = false;
  }
  for (const r of sim.receptors) r.lit = Math.max(0, r.lit - dt * 1.8);
  sim.flash = Math.max(0, sim.flash - dt * 2.2);
  sim.potential = Math.max(-80, sim.potential + hits * SYNAPSE.millivoltsPerHit * sim.chem.sign);
  sim.potential += (resting() - sim.potential) * Math.min(1, dt * SYNAPSE.leakPerSecond);
  sim.peak = Math.max(sim.peak, sim.potential);
  let fired = false;
  if (sim.potential >= SYNAPSE.threshold && sim.flash <= 0) {
    fired = true; sim.fires++; sim.flash = 1; sim.peak = 30;
    sim.potential = SYNAPSE.rest - 6;
    emit('fire', sim.fires);
  }
  historyClock += dt;
  if (fired || historyClock > 1 / 40) { historyClock = 0; history.push(fired ? 30 : sim.potential); history.shift(); }
}

/** The receiver's voltage over time, with the threshold. */
export function drawTrace({ ctx, w, h }, top = 30) {
  const y = (mv) => h - 8 - (clamp(mv, -80, top) + 80) / (top + 80) * (h - 16);
  ctx.clearRect(0, 0, w, h);
  ctx.setLineDash([4, 5]);
  ctx.strokeStyle = '#ffd84d';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0, y(SYNAPSE.threshold)); ctx.lineTo(w, y(SYNAPSE.threshold)); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#ffd84d';
  ctx.font = '12px Figtree, sans-serif';
  ctx.fillText('prag proženja', 4, y(SYNAPSE.threshold) - 5);
  ctx.strokeStyle = '#3ee6ff';
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  history.forEach((mv, i) => ctx[i ? 'lineTo' : 'moveTo'](i / (history.length - 1) * w, y(mv)));
  ctx.stroke();
  drawGlow(ctx, '#3ee6ff', w - 3, y(history.at(-1)), 10 + sim.flash * 22);
}

export function initSynapse(root) {
  const slider = root.querySelector('#strength');
  const out = {
    percent: root.querySelector('#strength-value'), released: root.querySelector('#released'),
    peak: root.querySelector('#potential'), fires: root.querySelector('#fires'), verdict: root.querySelector('#verdict'),
  };
  const setStrength = (s) => {
    sim.strength = clamp(s, 0, 1);
    slider.value = Math.round(sim.strength * 100);
    out.percent.textContent = `${slider.value} %`;
    emit('strength', Number(slider.value));
  };
  slider.addEventListener('input', () => setStrength(slider.value / 100));

  // Drag left or right anywhere on the stage.
  const pad = root.querySelector('.syn-pad');
  let last = null;
  pad.addEventListener('pointerdown', (e) => { if (e.button !== 0) return; last = e.clientX; pad.setPointerCapture(e.pointerId); });
  pad.addEventListener('pointermove', (e) => {
    if (last === null) return;
    setStrength(sim.strength + (e.clientX - last) / 320);
    last = e.clientX;
  });
  for (const type of ['pointerup', 'pointercancel']) pad.addEventListener(type, () => { last = null; });
  setStrength(sim.strength);

  // Another messenger, chosen further down, stays in the gap: say so here.
  const note = root.querySelector('#syn-chem');
  root.querySelector('#syn-reset').addEventListener('click', () => { emit('chem-reset'); slider.focus({ preventScroll: true }); });
  on('chem', () => {
    const c = sim.chem;
    note.hidden = c === TRANSMITTERS[0];
    const many = c.id === 'endorfini'; // the only plural name
    const name = c.id === 'gaba' ? c.name : c.name.toLowerCase(); // GABA is an abbreviation
    note.firstChild.textContent = `V reži ${many ? 'so' : 'je'} ${name}: ${c.sign > 0 ? 'spodbuja, kot glutamat.'
      : c.sign < 0 ? 'zavira, zato se prejemni nevron ne sproži.' : `ta model ${many ? 'zanje' : 'zanj'} ne riše napetosti, zato se prejemni nevron ne sproži.`}`;
  });

  let textClock = 0;
  const trace = canvas2d(root.querySelector('#trace'), ({ ctx, w, h }, dt) => {
    textClock += dt;
    if (textClock > 0.15) {
      textClock = 0;
      const vesicles = sim.released === 1 ? 'mešiček' : sim.released === 2 ? 'mešička' : sim.released === 3 || sim.released === 4 ? 'mešički' : 'mešičkov';
      out.released.textContent = `${sim.released} ${vesicles}`;
      out.peak.textContent = `${Math.round(sim.potential)} mV`.replace('-', '−');
      out.fires.textContent = sim.fires;
      const firing = sim.peak >= SYNAPSE.threshold;
      const verdict = sim.chem.sign < 0 ? `${sim.chem.name} zavira: prejemni nevron molči.`
        : sim.chem.sign === 0 ? `${sim.chem.name}: napetosti tu ne rišemo.`
        : firing ? 'Prag presežen: prejemni nevron se proži.' : 'Pod pragom: prejemni nevron molči.';
      // Words and colour change together, once the molecules have arrived.
      if (out.verdict.textContent !== verdict && sim.clock > 0.9) {
        out.verdict.textContent = verdict;
        out.verdict.classList.toggle('firing', firing);
      }
    }
    drawTrace({ ctx, w, h });
  });

  return {
    setStrength,
    /** The cinema shows a full signal, then gives back the visitor's strength and counts. */
    show(strength) { sim.strength = strength; sim.clock = SYNAPSE.interval - 0.6; },
    snapshot: () => ({ strength: sim.strength, released: sim.released, potential: sim.potential, fires: sim.fires, flash: sim.flash, peak: sim.peak, clock: sim.clock, verdict: out.verdict.textContent, firing: out.verdict.classList.contains('firing') }),
    restore({ verdict, firing, ...saved }) {
      Object.assign(sim, saved);
      for (const m of sim.molecules) m.on = false;
      for (const v of sim.vesicles) { v.busy = false; v.phase = 0; v.pos[1] = v.home[1]; }
      out.verdict.textContent = verdict;
      out.verdict.classList.toggle('firing', firing);
      textClock = 1;
    },
    frame(dt, also) { if (trace.visible || also || !state.webgl) stepSynapse(dt * (state.reduced ? 0.45 : 1)); trace.frame(dt); },
  };
}
