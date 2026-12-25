// Shared state and a tiny event bus.
const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

export const state = {
  reduced: motionQuery.matches,
  phone: Math.min(window.innerWidth, window.innerHeight) < 700,
  tempo: 1,
  time: 0,        // animation clock, scaled by tempo
  section: 'brain',
  mode: 'mir',
  webgl: true,
  explore: false,
};

motionQuery.addEventListener('change', (e) => { state.reduced = e.matches; });

const listeners = {};
export const on = (name, fn) => (listeners[name] ||= []).push(fn);
export const emit = (name, data) => (listeners[name] || []).forEach((fn) => fn(data));
