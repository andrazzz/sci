// What happens at each stop of the show, and how the visitor's own page is put back afterwards.
import { state, atlasState, storm, emit } from './state.js';
import { CAMERA } from './config.js';
import { INDEX } from './anatomy.js';
import { JOURNEYS } from './data/journeys.js';
import { NIGHT } from './data/waves.js';
import { TIMELINE } from './data/timeline.js';
import { setMode } from './waves.js';
import { clamp, damp } from './util.js';

const NIGHT_MINUTES = NIGHT.reduce((sum, [, m]) => sum + m, 0);
const SNIFF = JOURNEYS.findIndex((j) => j.id === 'vonj');
const $ = (s) => document.querySelector(s);

export function kinoScenes(parts) {
  const { three, road, ride, synapse, memory, grow, night, timeline, journeys } = parts;
  const view = () => three()?.view;

  /** Everything the show may touch, and how it goes back. */
  function snapshot() {
    const v = view();
    const saved = {
      scroll: window.scrollY,
      view: v && { ...v, target: [...v.target] },
      atlas: { selected: atlasState.selected, hover: atlasState.hover, peel: atlasState.peel, cableFocus: atlasState.cableFocus, cablePick: atlasState.cablePick },
      cables: atlasState.cables.slice(),
      mode: state.mode,
      storm: { ...storm },
      status: $('#signal-status').textContent,
      playing: journeys.playing,
      memory: memory.snapshot(),
      garden: grow.snapshot(),
      minute: night.minute,
      era: timeline.current,
      synapse: synapse.snapshot(),
    };
    if (saved.playing) journeys.play(false);
    night.halt();
    atlasState.cables.fill(0);
    atlasState.selected = atlasState.hover = atlasState.cableFocus = atlasState.cablePick = -1;

    return () => {
      ride()?.leave();
      Object.assign(atlasState, saved.atlas);
      atlasState.cables.set(saved.cables);
      const now = view();
      if (now && saved.view) Object.assign(now, saved.view);
      storm.charge = 0;
      emit('charge', 0);
      Object.assign(storm, saved.storm, { charge: 0, since: -1 });
      memory.restore(saved.memory);
      grow.restore(saved.garden);
      night.set(saved.minute);
      setMode(saved.mode);
      timeline.select(saved.era);
      synapse.restore(saved.synapse);
      $('#signal-status').textContent = saved.status;
      if (saved.playing) journeys.play(true);
    };
  }

  // Moments inside a stop, each done once.
  let done = 0;
  const once = (inside, moments) => {
    while (done < moments.length && inside >= moments[done][0]) moments[done++][1]();
  };
  const wave = () => { const t = three(); if (t) t.fireWave(t.randomNeuron()); };
  const home = () => {
    const v = view();
    if (!v) return;
    Object.assign(v, { focus: -1, region: -1, target: [0, 0, 0], pitch: CAMERA.home.pitch, yaw: CAMERA.home.yaw });
  };
  /** The camera drifts around the brain while the scene lasts. */
  const drift = (dt, speed, dist) => {
    const v = view();
    if (!v) return;
    v.lastInput = performance.now() / 1000;
    if (state.reduced) { v.dist = dist; return; }
    v.yaw += dt * speed;
    v.dist = damp(v.dist, dist, 0.5, dt);
  };

  function show(id) {
    const t = three();
    if (!t) return;
    atlasState.selected = INDEX[id];
    t.focusStructure(INDEX[id]);
    emit('region', INDEX[id]);
  }

  const scenes = {
    brain: {
      enter() { done = 0; home(); const v = view(); if (v) v.dist = state.reduced ? 5 : 7.6; },
      tick(dt, u, inside) {
        drift(dt, 0.3, 4.7);
        once(inside, [[1.2, wave], [4.2, wave], [7, wave], [8.4, wave]]);
      },
    },
    storm: {
      enter() { done = 0; },
      tick(dt, u, inside) {
        drift(dt, -0.22, 5.2);
        // It gathers, then strikes once.
        if (done === 0 && inside < 2.8) {
          const charge = clamp(inside / 2.8, 0, 0.8);
          storm.charge = state.reduced ? 0 : charge;
          emit('charge', charge);
        }
        once(inside, [[2.8, () => {
          emit('charge', 0);
          const t = three();
          if (!t) return;
          storm.charge = 0;
          storm.strength = 0.75;
          storm.start = t.randomNeuron();
          storm.since = 0;
          storm.flashes++;
          emit('storm', 0.75);
        }]]);
      },
      leave() { storm.charge = 0; emit('charge', 0); },
    },
    regions: {
      enter() {
        done = 0;
        home();
        atlasState.peel = 0;
        atlasState.selected = -1;
        const v = view();
        if (v) v.dist = CAMERA.home.dist;
        // Still scene: one place, shown from the start.
        if (state.reduced) show('hipokampus');
      },
      tick(dt, u, inside) {
        drift(dt, 0.25, 4.8);
        atlasState.peel = state.reduced ? 0.85 : clamp((u - 0.12) * 1.9, 0, 0.9);
        if (!state.reduced) once(inside, ['hipokampus', 'amigdala', 'talamus'].map((id, k) => [3 + k * 2.8, () => show(id)]));
      },
      leave() { atlasState.selected = -1; atlasState.peel = 0; three()?.focusStructure(-1); },
    },
    journeys: {
      enter() { done = 0; },
      tick(dt, u, inside) {
        once(inside, [[1.6, () => { const r = ride(); if (r && road()) r.start(road().journeyRoad(SNIFF), null); }]]);
      },
      leave() { ride()?.leave(); },
    },
    synapse: { enter() { synapse.show(0.95); } },
    memory: {
      enter() { done = 0; memory.choose(state.reduced ? memory.index('svetilnik') : -1); },
      tick(dt, u, inside) {
        const at = (id) => () => memory.choose(memory.index(id));
        if (!state.reduced) once(inside, [[1.6, at('svetilnik')], [6.8, at('mama')]]);
      },
    },
    grow: {
      enter() { done = 0; grow.clear(); },
      tick(dt, u, inside) {
        // Seeds land across the whole garden, a little more often as it goes.
        const spots = [[0.5, 0.5], [0.3, 0.35], [0.72, 0.4], [0.62, 0.72], [0.24, 0.68], [0.82, 0.68], [0.44, 0.24], [0.15, 0.3], [0.88, 0.25], [0.4, 0.82], [0.66, 0.2], [0.1, 0.52]];
        once(inside, [...spots.map(([x, y], i) => [state.reduced ? 0 : 0.5 + i * 0.6, () => grow.plantAt(x, y)]), [state.reduced ? 0 : 8, () => grow.fire(0, 6)]]);
      },
    },
    night: {
      enter() { night.set(0); },
      tick(dt, u) { night.set(state.reduced ? NIGHT_MINUTES * 0.3 : clamp(u * 1.1 - 0.05, 0, 1) * (NIGHT_MINUTES - 1)); },
    },
    map: {
      enter() { done = 0; timeline.select(0); },
      tick(dt, u, inside) {
        if (state.reduced) return timeline.select(TIMELINE.length - 1);
        // Through the years in the first half, so that the whole map then stands long enough to be seen.
        timeline.select(Math.floor(clamp((inside - 0.8) / 4, 0, 1) * (TIMELINE.length - 1)));
      },
    },
    end: {},
  };

  /** Where the page stands for a stop; `u` is how far into it we are. */
  function aim(id, u) {
    const vh = window.innerHeight;
    const top = (node) => node.getBoundingClientRect().top + window.scrollY;
    const middle = (node) => top(node) - Math.max(0, (vh - node.offsetHeight) / 2);
    const max = document.documentElement.scrollHeight - vh;
    let y = 0;
    if (id === 'storm' || id === 'brain') y = 0;
    else if (id === 'synapse') y = top($('#synapse')) + ($('#synapse').offsetHeight - vh) * (state.reduced ? 0.8 : clamp((u - 0.15) * 1.3, 0, 0.92));
    else if (id === 'memory') y = middle($('#web'));
    else if (id === 'night') y = middle($('#night .night-inner'));
    else y = top($(`#${id}`));
    return Math.round(clamp(y, 0, max));
  }

  return { scenes, snapshot, aim };
}
