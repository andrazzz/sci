// The sound of the page: the score (score.js) played live, listening to what the visitor does.
// Nothing is created until it is switched on.
import { state, on } from './state.js';
import { createScore } from './score.js';

const KEY = 'mreza-volume';
const LOOK_AHEAD = 0.8;

let ctx = null, score = null, timer = 0, sleeping = 0, opened = -100;
let volume = 0.7;
try {
  const saved = localStorage.getItem(KEY);
  if (saved !== null && Number.isFinite(+saved)) volume = Math.min(1, Math.max(0, +saved));
} catch { /* private mode: the default will do */ }

// Where things are, so that sounds come from their side. The page fills this in once the 3D is there.
const middle = () => ({ height: 0, pan: 0, region: -1 });
const world = { neuron: middle, structure: () => 0, x: () => 0 };

let place = 'brain';

function build() {
  ctx = new AudioContext();
  score = createScore(ctx, { volume });
  score.section(place, 0);
  score.setBand(0, state.mode);
}

const tick = () => score.advance(ctx.currentTime + LOOK_AHEAD);
const run = (play) => {
  clearInterval(timer);
  timer = play ? setInterval(tick, 120) : 0;
};

const heard = () => audio.on && ctx.state === 'running' && !document.hidden;
/** Do something in the score, a moment from now, only while it can be heard. */
const now = (fn) => { if (heard()) fn(score, ctx.currentTime + 0.02); };

// The two sounds that go on until told otherwise. What the page asks for is kept, so that silence
// always gets through and a sound still wanted comes back when it can be heard again.
const held = { charge: 0, rush: 0 };
function keep(name, level) {
  held[name] = level;
  if (!score) return;
  if (!level) score[name](ctx.currentTime, 0);
  else now((s, t) => s[name](t, level));
}
function resume(t) {
  if (held.charge) score.charge(t, held.charge);
  if (held.rush) score.rush(t, held.rush);
}

export const audio = {
  on: false,
  world,
  async toggle() {
    if (!ctx) build();
    audio.on = !audio.on;
    clearTimeout(sleeping);
    if (audio.on) {
      await ctx.resume();
      if (!audio.on) return false; // switched off again while waking
      const t = ctx.currentTime + 0.03;
      // The opening is not repeated when the button is only tried.
      score.start(t, { opening: t - opened > 6 });
      opened = t;
      tick();
      run(true);
      resume(t);
    } else {
      score.hush(ctx.currentTime);
      score.fade(false, ctx.currentTime);
      run(false);
      // Once faded out, stop the audio engine altogether.
      sleeping = setTimeout(() => { score.stop(); ctx.suspend(); }, 900);
    }
    for (const fn of listeners) fn(audio.on);
    return audio.on;
  },
  changed(fn) { listeners.push(fn); },
  get volume() { return volume; },
  set volume(v) {
    volume = Math.min(1, Math.max(0, v));
    score?.setVolume(volume);
    try { localStorage.setItem(KEY, String(volume)); } catch { /* not remembered, still heard */ }
  },
  get started() { return ctx !== null; },
  get running() { return ctx?.state === 'running'; },
  get score() { return score; },
};
const listeners = [];

on('place', (name) => { place = name; now((s, t) => s.section(name, t)); if (score && !audio.on) score.section(name, ctx.currentTime); });
// Without sound only the state is kept: a tone scheduled now would wait and sound later.
on('mode', (mode) => { score?.setBand(ctx.currentTime + 0.02, mode, !heard()); });
on('stage', (stage) => { score?.setStage(ctx.currentTime, stage); });

on('wave', ({ times }) => now((s, t) => {
  const order = [];
  times.forEach((at, i) => { if (at >= 0) order.push([at, i]); });
  order.sort((a, b) => a[0] - b[0]);
  const hits = [];
  let last = -1;
  for (const [at, i] of order) {
    if (at - last < 0.11) continue;
    last = at;
    hits.push({ at: at / state.tempo, ...world.neuron(i) });
    if (hits.length >= 16) break;
  }
  s.wave(t, hits);
}));
on('region', (i) => now((s, t) => s.region(t, i, world.structure(i))));
on('story', (i) => { if (i >= 0) now((s, t) => s.memory(t, i + 3)); });
// The synapse also runs behind other sections when there is no 3D: it is only heard at home.
const atSynapse = () => state.section === 'synapse';
on('spike', (n) => { if (atSynapse()) now((s, t) => s.vesicles(t, n, 0.25)); });
on('fire', () => { if (atSynapse()) now((s, t) => s.fire(t, 0.25)); });
const MESSENGERS = ['glutamat', 'gaba', 'dopamin', 'serotonin', 'acetilholin', 'noradrenalin', 'endorfini'];
on('chem', (id) => now((s, t) => s.chem(t, id, MESSENGERS.indexOf(id))));
on('plant', (n) => now((s, t) => s.plant(t, n, world.x())));
on('memory', (i) => now((s, t) => s.memory(t, i, world.x())));
on('memory-link', ({ to, x }) => now((s, t) => s.link(t, to, x)));
on('myth', (i) => now((s, t) => s.myth(t, i % 2 ? 0.45 : -0.45)));
on('era', (i) => { score?.era(ctx.currentTime + 0.02, i, !heard()); });
on('journey-step', ({ step, at }) => { if (state.section === 'journey') now((s, t) => s.journey(t, step, world.x(at), at[1])); });
on('note', (n) => now((s, t) => s.neuron(t, { ...world.neuron(n.i), ...(n.height === undefined ? {} : { height: n.height }), level: n.level })));
on('ending-step', (k) => now((s, t) => { if (k === 0) s.arrive(t + 2.4); else if (k === 8) s.arrive(t); else s.memory(t, k + 2); }));
on('fragment', ({ n }) => now((s, t) => s.found(t, n)));
on('mind-light', (i) => now((s, t) => s.region(t, i, (i % 3 - 1) * 0.5)));
on('mind-grow', (n) => now((s, t) => s.found(t, n)));
on('film-cue', (i) => now((s, t) => s.cue(t, i)));
on('charge', (level) => keep('charge', level));
on('storm', (strength) => now((s, t) => s.storm(t, strength)));
on('rush', (speed) => keep('rush', speed));
on('ride-pass', (i) => now((s, t) => s.pass(t, i)));
on('ride-arrive', () => now((s, t) => s.arrive(t)));

document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) { score.hush(ctx.currentTime); run(false); ctx.suspend(); }
  else if (audio.on) ctx.resume().then(() => { if (audio.on && !document.hidden) { run(true); resume(ctx.currentTime + 0.02); } });
});
