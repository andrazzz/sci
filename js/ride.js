// "Zajahaj signal": the visitor rides a signal along the real cable, first person, and comes out
// where it leads. Leaving returns exactly to the view from before.
import { state, emit } from './state.js';
import { FX, SOUND } from './content.js';
import { el, tag } from './cite.js';
import { clamp, damp } from './util.js';

const STILL = 3.4;     // reduced motion: seconds at each stop
const LINGER = 4.5;    // seconds at the destination before going back

export function initRide({ scene, build, audio, onLeave }) {
  const place = el('p', 'ride-place');
  place.setAttribute('aria-live', 'polite');
  const kicker = el('p', 'ride-kicker');
  const title = el('h2', 'ride-title');
  const bar = el('i', 'ride-done');
  const track = el('div', 'ride-track', bar);
  track.setAttribute('aria-hidden', 'true');
  const speed = el('input');
  speed.type = 'range'; speed.min = 30; speed.max = 250; speed.value = 100; speed.id = 'ride-speed';
  const speedLabel = el('label', 'ride-speed', el('span', null, FX.ride.speed), speed);
  const nextButton = el('button', 'primary', FX.ride.next);
  nextButton.type = 'button'; nextButton.id = 'ride-next';
  const leaveButton = el('button', 'ghost', FX.ride.leave);
  leaveButton.type = 'button'; leaveButton.id = 'ride-leave';
  // The header is out of sight during a ride: the sound has its button here as well.
  const soundWord = el('span', null, audio.on ? SOUND.on : SOUND.off);
  const soundButton = el('button', 'ghost', el('i'), soundWord);
  soundButton.type = 'button'; soundButton.id = 'ride-sound';
  soundButton.setAttribute('aria-pressed', String(audio.on));
  soundButton.addEventListener('click', () => audio.toggle());
  audio.changed((playing) => {
    soundButton.setAttribute('aria-pressed', String(playing));
    soundWord.textContent = playing ? SOUND.on : SOUND.off;
  });
  const names = el('div', 'ride-names');
  names.setAttribute('aria-hidden', 'true');
  const middle = el('div', 'ride-middle', kicker, place);
  let floor = 0; // where the big words begin: names of stations stay above
  const measure = () => { floor = middle.getBoundingClientRect().top; };
  window.addEventListener('resize', () => { if (state.ride) measure(); });
  const overlay = el('div', 'ride', names,
    el('div', 'ride-top', el('p', 'ride-tag fiction', tag('fiction'), ' ', FX.ride.tag), title),
    middle,
    el('div', 'ride-foot', track, el('div', 'ride-row', speedLabel, nextButton, soundButton, leaveButton), el('p', 'ride-hint', FX.ride.look)));
  overlay.id = 'ride';
  overlay.hidden = true;
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', FX.ride.title);
  document.body.append(overlay);

  let road = null, stage = null, u = 0, clock = 0, pace = 0, yaw = 0, pitch = 0, lookYaw = 0, lookPitch = 0;
  let passed = 0, still = 0, arrived = -1, rushed = 0, back = null, seconds = 14, drag = null, progress = -1;
  let labels = [];
  const point = [0, 0, 0];
  let projected = null;

  function say(word, name) {
    kicker.textContent = word;
    place.textContent = name;
    // The new name fades in softly.
    place.classList.remove('arrive');
    void place.offsetWidth;
    place.classList.add('arrive');
    measure();
  }

  function start(made, trigger) {
    const view = scene();
    if (!view || state.ride) return false;
    road = made;
    stage = build(road);
    state.ride = true;
    back = trigger;
    u = 0; clock = 0; pace = 0; yaw = pitch = lookYaw = lookPitch = 0;
    passed = 0; still = 0; arrived = -1; rushed = 0; progress = -1;
    seconds = clamp(stage.length / 2.6, 11, 22);
    speed.value = 100;
    title.textContent = road.title;
    overlay.style.setProperty('--c', road.colour);
    names.replaceChildren(...road.stops.map((s) => el('span', 'ride-name', s.name)));
    labels = [...names.children].map((node) => ({ node, x: -1, y: -1, shown: false }));
    track.replaceChildren(bar, ...road.stops.map((s) => {
      const dot = el('b');
      dot.style.left = `${s.u * 100}%`;
      return dot;
    }));
    nextButton.hidden = !state.reduced;
    speedLabel.hidden = state.reduced;
    leaveButton.textContent = FX.ride.leave;
    overlay.hidden = false;
    document.body.classList.add('riding');
    say(FX.ride.from, road.stops[0].name);
    view.setStage(stage);
    if (state.reduced) still = STILL;
    u = state.reduced ? Math.max(0, road.stops[0].u - 1.6 / stage.length) : 0;
    stage.place(u, 0, 0, 0);
    leaveButton.focus({ preventScroll: true });
    emit('ride-pass', 0);
    return true;
  }

  function leave() {
    if (!state.ride) return;
    state.ride = false;
    scene()?.setStage(null);
    stage.dispose();
    stage = null;
    drag = null;
    overlay.hidden = true;
    document.body.classList.remove('riding');
    emit('rush', 0);
    back?.focus({ preventScroll: true });
    onLeave?.();
    emit('ride-left');
  }

  function arrive() {
    arrived = 0;
    say('', FX.ride.arrived(road.stops.at(-1).name));
    leaveButton.textContent = FX.ride.back;
    nextButton.hidden = true;
    emit('rush', 0);
    emit('ride-arrive', road.id);
  }

  /** Reduced motion: from stop to stop, without flight. */
  function step() {
    if (passed + 1 >= road.stops.length) return arrive();
    passed++;
    still = STILL;
    u = Math.max(0, road.stops[passed].u - 1.6 / stage.length);
    say(FX.ride.passing, road.stops[passed].name);
    overlay.classList.remove('stepped');
    void overlay.offsetWidth;
    overlay.classList.add('stepped');
    emit('ride-pass', passed);
  }
  nextButton.addEventListener('click', () => { if (arrived < 0) step(); });
  leaveButton.addEventListener('click', leave);
  overlay.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); return leave(); }
    if (e.target === speed) return;
    if (['PageUp', 'PageDown', 'Home', 'End'].includes(e.key) || (e.key === ' ' && !e.target.closest('button'))) return e.preventDefault();
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); lookYaw = clamp(lookYaw + (e.key === 'ArrowLeft' ? 0.25 : -0.25), -1.3, 1.3); }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); speed.value = Number(speed.value) + (e.key === 'ArrowUp' ? 20 : -20); }
  });
  overlay.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.target.closest('button, input, label')) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    overlay.setPointerCapture(e.pointerId);
  });
  overlay.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    lookYaw = clamp(lookYaw + (e.clientX - drag.x) * 0.005, -1.3, 1.3);
    lookPitch = clamp(lookPitch + (e.clientY - drag.y) * 0.004, -0.8, 0.8);
    drag.x = e.clientX; drag.y = e.clientY;
  });
  for (const type of ['pointerup', 'pointercancel']) overlay.addEventListener(type, () => { drag = null; });

  function frame(dt) {
    if (!state.ride) return;
    const view = scene();
    if (!view) return leave();
    clock += dt;
    // Let go, the eyes drift back to the road.
    if (!drag) { lookYaw = damp(lookYaw, 0, 0.6, dt); lookPitch = damp(lookPitch, 0, 0.6, dt); }
    yaw = damp(yaw, lookYaw, 8, dt);
    pitch = damp(pitch, lookPitch, 8, dt);
    if (arrived >= 0) {
      arrived += dt;
      pace = damp(pace, 0, 2, dt);
      if (arrived > LINGER) return leave();
    } else if (state.reduced) {
      still -= dt;
      if (still <= 0) step();
    } else {
      // Off with a push, easing into the destination.
      const ease = Math.min(1, 0.2 + clock / 1.6) * Math.min(1, 0.3 + (1 - u) * 9);
      pace = speed.value / 100 * ease * stage.brake(u);
      u += dt * pace / seconds;
      const next = road.stops[passed + 1];
      if (next && u >= next.u - 1.4 / stage.length) {
        passed++;
        say(FX.ride.passing, next.name);
        emit('ride-pass', passed);
      }
      if (u >= 1) { u = 1; arrive(); }
      if (Math.abs(pace - rushed) > 0.08) { rushed = pace; emit('rush', pace); }
    }
    stage.tick(state.reduced ? clock * 0.3 : clock);
    stage.place(u, yaw, pitch, pace);
    const done = Math.round(u * 500);
    if (done !== progress) { progress = done; bar.style.transform = `scaleX(${done / 500})`; }
    // Names float at the gates ahead.
    for (let i = 0; i < labels.length; i++) {
      const label = labels[i];
      const gate = stage.gates[i];
      const near = gate.distanceTo(stage.camera.position);
      projected ||= gate.clone();
      projected.copy(gate).project(stage.camera);
      const show = arrived < 0 && i > passed && i <= passed + 2 && near < 14 && near > 1.2 && projected.z < 1 && Math.abs(projected.x) < 0.95 && Math.abs(projected.y) < 0.9;
      if (show !== label.shown) { label.shown = show; label.node.classList.toggle('on', show); }
      if (!show) continue;
      const x = Math.round((projected.x + 1) / 2 * window.innerWidth);
      let y = Math.round((1 - projected.y) / 2 * window.innerHeight - 40 - 180 / (near + 2));
      y = Math.max(130, Math.min(y, Math.round(floor) - 40));
      if (x !== label.x || y !== label.y) { label.x = x; label.y = y; label.node.style.transform = `translate(${x}px, ${y}px)`; }
    }
  }

  return {
    start, leave, frame,
    get at() { return u; },
    get passed() { return passed; },
    get arrived() { return arrived >= 0; },
    get road() { return road; },
  };
}
