// Shared state and a tiny event bus.
const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

export const state = {
  reduced: motionQuery.matches,
  phone: Math.min(window.innerWidth, window.innerHeight) < 700,
  tempo: 1,
  time: 0,        // animation clock, scaled by tempo
  section: 'brain',
  mode: 'alfa',
  webgl: true,
  explore: false,
  play: false,    // the brain is being played as an instrument
  ride: false,    // the visitor is inside a cable
  film: false,    // the opening film is running
  kino: false,    // the page is showing itself
};

/** The thought storm: how full it is while held, and how long ago it broke. */
export const storm = { charge: 0, strength: 0, since: -1, start: 0, flashes: 0 };

motionQuery.addEventListener('change', (e) => { state.reduced = e.matches; });

const listeners = {};
export const on = (name, fn) => (listeners[name] ||= []).push(fn);
export const emit = (name, data) => (listeners[name] || []).forEach((fn) => fn(data));

// What the atlas and the journeys want drawn. The page writes it, the 3D scene reads it,
// so everything also works (as text) when there is no 3D scene.
export const atlasState = {
  selected: -1, hover: -1, peel: 0,
  cableFocus: -1, cablePick: -1, cables: new Uint8Array(15),                               // connections switched on by hand
  journey: { colour: '#ffd84d', from: [], to: [], legs: [], k: 1, visited: new Uint8Array(20), now: [] },
};
