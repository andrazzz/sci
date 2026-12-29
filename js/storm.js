// "Nevihta misli": press and hold the brain to charge it, let go and the storm breaks.
// A short click still starts an ordinary wave, and a drag still turns the brain.
import { state, storm, emit } from './state.js';
import { FX } from './content.js';
import { el, tag } from './cite.js';
import { clamp } from './util.js';

const WAIT = 300;      // ms held still before it starts to charge
const FULL = 2.7;      // seconds of charging to the strongest storm
const PAUSE = 3200;    // ms between storms: it never flashes faster than that
const SLACK = 10;      // px a finger may wobble before it is a drag
const DRAG = 28;       // px that turn a charging storm back into a drag

export function initStorm({ hero, actions, status, scene, three }) {
  const button = el('button', 'ghost fx-button storm-button', el('i', null), el('span', null, FX.storm.button), el('small', null, FX.storm.hint));
  button.type = 'button';
  button.id = 'storm';
  button.setAttribute('aria-label', FX.storm.label);
  actions.append(button);
  const ring = el('div', 'charge-ring');
  ring.hidden = true;
  ring.setAttribute('aria-hidden', 'true');
  document.body.append(ring);
  // Small screens hide the status line, so the storm carries its label itself.
  document.body.append(el('p', 'storm-tag fiction', tag('fiction'), ' ', FX.storm.tag));

  let press = null;      // { id, x, y } while something is held
  let charging = false, held = 0, shown = -1, said = -1, emitted = -1, last = -PAUSE, timer = 0, stormy = false, took = -1;

  const allowed = () => (scene() || !state.webgl) && state.section === 'brain' && !state.play
    // On a slow device the storm runs behind the clock: both have to be past.
    && performance.now() - last > PAUSE && (storm.since < 0 || storm.since > PAUSE / 1000);

  function begin() {
    if (!allowed()) return false;
    charging = true; held = 0; shown = -1; said = -1; emitted = -1;
    document.body.classList.add('charging');
    return true;
  }
  function end() {
    clearTimeout(timer);
    press = null;
    if (!charging) return;
    charging = false;
    storm.charge = 0;
    ring.hidden = true;
    document.body.classList.remove('charging');
    emit('charge', 0);
  }
  /** Let it go: the longer it was held, the stronger it breaks. */
  function release(strength = clamp(held / FULL, 0.12, 1)) {
    if (!charging) return;
    took = press?.id ?? -1;
    end();
    last = performance.now();
    const view = scene();
    if (!view) {
      if (state.webgl) return;
      status.textContent = FX.storm.broke;
      return emit('storm', strength);
    }
    // The lightning starts from a neuron of its own choosing.
    storm.strength = strength;
    storm.start = three.randomNeuron();
    storm.since = 0;
    storm.flashes++;
    status.textContent = FX.storm.broke;
    emit('storm', strength);
  }
  function cancel() {
    if (charging) {
      status.textContent = '';
      took = press?.id ?? -1; // the release that follows is no click
    }
    end();
  }

  // A release is only spoken for until the next press: nothing is left over to swallow a later click.
  window.addEventListener('pointerdown', () => { took = -1; }, true);

  // ---- On the brain itself: hold still ----
  hero.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.target.closest('button, a, input, label, summary, .panel, .more-panel') || state.play || state.explore) return;
    if (press) return cancel(); // a second finger: that is a pinch
    press = { id: e.pointerId, x: e.clientX, y: e.clientY };
    ring.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
    ring.dataset.at = 'pointer';
    timer = setTimeout(begin, WAIT);
  });
  window.addEventListener('pointermove', (e) => {
    if (!press || e.pointerId !== press.id) return;
    const far = Math.hypot(e.clientX - press.x, e.clientY - press.y);
    if (!charging && far > SLACK) end();
    else if (charging && far > DRAG) cancel();
    else if (e.pointerType === 'mouse' && e.buttons === 0) release(); // released where we could not hear it
  });
  window.addEventListener('pointerup', (e) => { if (press && e.pointerId === press.id) { if (charging) release(); else end(); } });
  // The browser took the finger for scrolling.
  window.addEventListener('pointercancel', (e) => { if (press && e.pointerId === press.id) cancel(); });
  hero.addEventListener('contextmenu', (e) => { if (press || charging) e.preventDefault(); });

  // ---- The button: mouse, finger and keyboard ----
  const aim = () => {
    const box = button.getBoundingClientRect();
    ring.style.transform = `translate(${box.left + box.width / 2}px, ${box.top + box.height / 2}px)`;
    ring.dataset.at = 'button';
  };
  let spoke = false; // the hand or the keys have already said what to do
  button.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    spoke = true;
    press = { id: e.pointerId, x: e.clientX, y: e.clientY };
    aim();
    begin();
  });
  button.addEventListener('keydown', (e) => {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    e.preventDefault();
    spoke = true;
    if (e.repeat || charging) return;
    aim();
    begin();
  });
  button.addEventListener('keyup', (e) => {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    e.preventDefault();
    release();
    // Keys leave no click behind: what a screen reader clicks next is its own.
    setTimeout(() => { spoke = false; });
  });
  // A swipe that began on the button: the page scrolls and no click follows.
  button.addEventListener('pointercancel', () => { spoke = false; });
  button.addEventListener('blur', () => { if (charging) release(); });
  button.addEventListener('contextmenu', (e) => e.preventDefault());
  // A screen reader only clicks: it gets a storm of middling strength.
  button.addEventListener('click', (e) => {
    if (e.detail === 0 && !spoke) { aim(); if (begin()) { release(0.6); emit('storm-spoken'); } }
    spoke = false;
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) cancel(); });

  return {
    /** True while the hand is charging: it is then neither a click nor a drag. */
    get charging() { return charging; },
    /** True if this pointer has just let a storm go: its release is no click. */
    took(id) { const mine = id === took; took = -1; return mine; },
    cancel,
    release,
    frame(dt) {
      if (storm.since >= 0) storm.since += dt;
      const busy = charging || storm.since >= 0;
      if (busy !== stormy) { stormy = busy; document.body.classList.toggle('storming', busy); }
      if (!charging) return;
      if (state.section !== 'brain' || (!scene() && state.webgl)) return cancel();
      held += dt;
      storm.charge = clamp(held / FULL, 0.02, 1);
      ring.hidden = false;
      const percent = Math.round(storm.charge * 100);
      if (percent !== shown) { shown = percent; ring.style.setProperty('--p', percent); }
      const step = Math.floor(percent / 25);
      if (step !== said) { said = step; status.textContent = FX.storm.charging(step * 25); }
      if (Math.abs(storm.charge - emitted) > 0.04) { emitted = storm.charge; emit('charge', storm.charge); }
      if (held > 6) release(1);
    },
  };
}
