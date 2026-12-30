// Thought journeys in slow motion: a signal flies through the structures while a millisecond
// clock runs. The same text works without 3D.
import { JOURNEYS, JOURNEY_NOTE } from './data/journeys.js';
import { placeAt, structureOf } from './anatomy.js';
import { el, cites, tag, real } from './cite.js';
import { atlasState, state, emit } from './state.js';
import { FX } from './content.js';

const STEP_SECONDS = 3.2;  // one step of the journey on screen
const FLIGHT = 0.55;       // part of it the signal spends flying

export function initJourneys(section) {
  const $ = (s) => section.querySelector(s);
  const picker = $('#journey-list'), clock = $('#clock'), unit = $('#clock-unit'), guess = $('#clock-guess');
  const place = $('#step-place'), text = $('#step-text'), ticks = $('#ticks'), fact = $('#journey-fact');
  const playButton = $('#journey-play'), pin = $('#journey-pin'), table = $('#journey-table');
  let current = 0, step = 0, t = 1, playing = false, shown = '';
  const trip = atlasState.journey;

  section.querySelector('#journey-note').textContent = JOURNEY_NOTE;
  const picks = JOURNEYS.map((j, i) => {
    const b = el('button', 'journey-pick', el('span', 'node'), j.name);
    b.type = 'button';
    b.style.setProperty('--c', j.color);
    b.addEventListener('click', () => { choose(i); play(!state.reduced); });
    picker.append(el('li', null, b));
    return b;
  });

  const number = (s) => (s.label === 'po tem' || s.label === 'ves čas' ? s.label : null);

  function paintClock() {
    const steps = JOURNEYS[current].steps;
    const s = steps[step];
    const from = step ? steps[step - 1].ms : 0;
    const k = state.reduced ? 1 : Math.min(1, t / FLIGHT);
    const words = number(s);
    const value = words || `${Math.round(from + (s.ms - from) * k)}`;
    if (value !== shown) { clock.textContent = value; shown = value; }
    unit.hidden = !!words;
  }

  function showStep(i) {
    const j = JOURNEYS[current];
    step = i;
    const s = j.steps[i];
    place.textContent = s.place;
    text.replaceChildren();
    if (s.z) text.append(el('div', 'fiction', tag('fiction'), el('p', null, s.t)));
    else text.append(el('p', null, s.t, ' ', cites(s.s)));
    guess.replaceChildren(el('span', s.est ? 'guess' : 'measured', s.est ? `ocena: ${s.label}` : `iz vira: ${s.label}`));
    clock.parentElement.classList.toggle('estimate', s.est);
    [...ticks.children].forEach((b, k) => {
      b.firstChild.setAttribute('aria-current', k === i ? 'step' : 'false');
      b.firstChild.classList.toggle('done', k < i);
    });
    const origin = (k) => j.steps[k].from || j.steps[k - 1].at[0];
    trip.from = [placeAt(i ? origin(i) : j.steps[0].at[0])];
    trip.to = s.at.map(placeAt);
    trip.legs.length = 0;
    for (let k = 1; k < i; k++) for (const id of j.steps[k].at) trip.legs.push([placeAt(origin(k)), placeAt(id)]);
    trip.visited.fill(0);
    for (let k = 0; k < i; k++) for (const id of j.steps[k].at) if (id[0] !== '@') trip.visited[structureOf(id)] = 1;
    trip.now = s.at.filter((id) => id[0] !== '@').map(structureOf);
    shown = '';
    emit('journey-step', { step: i, at: trip.to[0], last: i === j.steps.length - 1 });
  }

  /** `at` jumps to a step; with flight the signal travels to it. */
  function go(i, flight = true) {
    const n = JOURNEYS[current].steps.length;
    t = flight ? 0 : 1; // the step takes its time also when nothing moves
    showStep(Math.max(0, Math.min(n - 1, i)));
    trip.k = state.reduced ? 1 : Math.min(1, t / FLIGHT);
    paintClock();
  }

  function play(on) {
    playing = on;
    playButton.textContent = on ? 'Premor' : 'Predvajaj';
    playButton.setAttribute('aria-pressed', String(on));
    text.setAttribute('aria-live', on ? 'off' : 'polite');
  }

  function choose(i) {
    current = i;
    const j = JOURNEYS[i];
    trip.colour = j.color;
    section.style.setProperty('--c', j.color);
    picks.forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
    ticks.replaceChildren(...j.steps.map((s, k) => {
      const b = el('button', s.est ? 'tick est' : 'tick');
      b.type = 'button';
      b.setAttribute('aria-label', `Korak ${k + 1}: ${s.place}, ${s.label}${s.est ? ' (ocena)' : ''}`);
      b.addEventListener('click', () => { play(false); go(k); });
      return el('li', null, b);
    }));
    fact.replaceChildren(...(j.fact ? [real(j.fact.t, j.fact.s, 'Zanimivost')] : []));
    table.replaceChildren(...j.steps.map((s) => el('li', s.z ? 'z' : null,
      el('b', null, s.est ? `${s.label} (ocena)` : s.label), ` ${s.place}: ${s.t} `, s.z ? tag('fiction') : cites(s.s))));
    play(false);
    go(0);
    emit('journey', j.id);
  }

  playButton.addEventListener('click', () => {
    if (playing) return play(false);
    if (step === JOURNEYS[current].steps.length - 1 && t >= 1) go(0);
    play(true);
  });
  $('#journey-back').addEventListener('click', () => { play(false); go(step - 1, false); });
  $('#journey-next').addEventListener('click', () => { play(false); go(step + 1); });
  $('#journey-replay').addEventListener('click', () => { go(0); play(true); });
  const rideButton = $('#journey-ride');
  rideButton.textContent = FX.ride.button;
  rideButton.addEventListener('click', () => emit('ride-journey', { j: current, from: rideButton }));
  choose(0);

  const point = {};
  let pinned = '';
  function frame(dt, inView, project) {
    if (!inView) { if (playing) play(false); return; }
    const steps = JOURNEYS[current].steps;
    if (playing || t < 1) {
      t += dt / STEP_SECONDS;
      if (t >= 1) {
        if (playing && step < steps.length - 1) { t = 0; showStep(step + 1); }
        else { t = 1; play(false); }
      }
      trip.k = state.reduced ? 1 : Math.min(1, t / FLIGHT);
      paintClock();
    }
    // The name of where the signal is, beside its head.
    if (!project) { pin.hidden = true; return; }
    const to = trip.to[0];
    project(to[0], to[1], to[2], point);
    const box = pin.parentElement.getBoundingClientRect();
    const name = steps[step].place;
    if (pin.textContent !== name) pin.textContent = name;
    pin.hidden = trip.k < 0.6;
    if (pin.hidden) return;
    const width = pin.offsetWidth, head = point.x - box.left;
    const x = head + 16 + width <= box.width - 8 ? head + 16 : head - 16 - width;
    const at = `translate(${Math.round(Math.max(8, Math.min(x, box.width - 8 - width)))}px, ${Math.round(point.y - box.top - 34)}px)`;
    if (at !== pinned) { pin.style.transform = at; pinned = at; }
  }

  return { frame, choose, go, play, get step() { return step; }, get current() { return current; }, get playing() { return playing; } };
}
