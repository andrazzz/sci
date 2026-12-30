// "Kino": the page shows itself. It moves through the stops, plays the real effects and takes nothing
// with it: whatever it touches is remembered first and put back the moment it stops. Any key, click,
// touch or scroll stops it.
import { KINO, STOPS } from './data/kino.js';
import { el, tag } from './cite.js';
import { state, emit } from './state.js';
import { clamp } from './util.js';

const TRAVEL = 2.4;   // seconds of a page movement
const FADE = 0.6;     // reduced motion: seconds into and out of each still scene
const starts = STOPS.reduce((list, stop) => [...list, list.at(-1) + stop.s], [0]);
export const KINO_LENGTH = starts.at(-1);

/**
 * `parts` come from the page: `scrolled()` reads the scroll position, `snapshot()` remembers the
 * visitor's state and returns the function that puts it back, `scenes[id]` = { enter, tick, leave },
 * `aim(id, progress)` says where the page should be.
 */
export function initKino({ audio, scrolled, snapshot, scenes, aim, ready }) {
  const line = el('p', 'kino-line');
  line.setAttribute('aria-live', 'polite');
  const mark = el('p', 'kino-mark');
  const bar = el('i');
  const stopButton = el('button', 'ghost', KINO.stop);
  stopButton.type = 'button'; stopButton.id = 'kino-stop';
  const fullButton = el('button', 'ghost', KINO.fullscreen);
  fullButton.type = 'button'; fullButton.id = 'kino-full';
  const veil = el('div', 'kino-veil');
  const overlay = el('div', 'kino', veil, el('div', 'kino-words', mark, line),
    el('div', 'kino-buttons', fullButton, stopButton), el('div', 'kino-progress', bar));
  overlay.id = 'kino';
  overlay.hidden = true;
  overlay.tabIndex = -1;
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-label', KINO.label);

  const end = el('dialog', 'kino-end');
  end.id = 'kino-end';
  const explore = el('button', 'primary', KINO.explore);
  explore.type = 'button';
  explore.addEventListener('click', () => end.close());
  const endTitle = el('h2', null, KINO.end);
  endTitle.id = 'kino-end-title';
  end.setAttribute('aria-labelledby', endTitle.id);
  end.append(endTitle, explore);
  document.body.append(overlay, end);
  end.addEventListener('close', () => document.getElementById('more').focus({ preventScroll: true }));

  let t = 0, at = -1, restore = null, expected = 0, from = 0, lock = null, soundWasOff = false, wentFull = false, spent = 0, progress = -1;

  // ---- The screen must not fall asleep, where the browser can say so ----
  async function wake() {
    try {
      const got = await navigator.wakeLock?.request('screen');
      if (state.kino) lock = got; else await got?.release();
    } catch { /* refused: the show goes on */ }
  }
  const sleep = () => { lock?.release().catch(() => {}); lock = null; };

  function scrollTo(y) {
    window.scrollTo({ top: y, behavior: 'instant' });
    expected = window.scrollY;
    scrolled();
  }

  function caption(i) {
    const stop = STOPS[i];
    line.textContent = stop.text;
    line.dataset.id = stop.id;
    mark.replaceChildren(tag(stop.source ? 'real' : 'fiction'), stop.source ? el('span', null, ` ${KINO.source(stop.source)}`) : '');
    line.classList.remove('arrive');
    void line.offsetWidth;
    line.classList.add('arrive');
  }

  function enter(i) {
    if (at >= 0) scenes[STOPS[at].id].leave?.();
    at = i;
    from = window.scrollY;
    caption(i);
    // Still scenes: the page is simply there, behind the veil.
    if (state.reduced) scrollTo(aim(STOPS[i].id, 0));
    scenes[STOPS[i].id].enter?.();
  }

  function start() {
    if (state.kino || !ready()) return false;
    clearShield();
    restore = snapshot();
    state.kino = true;
    t = 0; at = -1; progress = -1;
    overlay.hidden = false;
    overlay.classList.remove('spent');
    fullButton.hidden = !(document.fullscreenEnabled && document.documentElement.requestFullscreen);
    document.body.classList.add('kino-on');
    soundWasOff = !audio.on;
    if (soundWasOff) audio.toggle();
    wake();
    expected = window.scrollY;
    enter(0);
    overlay.focus({ preventScroll: true });
    emit('kino', true);
    return true;
  }

  /** Put everything back. `where`: the section the visitor is left at. */
  function finish(where) {
    if (!state.kino) return;
    scenes[STOPS[at].id].leave?.();
    state.kino = false;
    document.body.classList.remove('kino-on');
    restore();
    restore = null;
    window.scrollTo({ top: where, behavior: 'instant' });
    scrolled();
    if (soundWasOff && audio.on) audio.toggle();
    sleep();
    if (wentFull && document.fullscreenElement) document.exitFullscreen().catch(() => {});
    wentFull = false;
    emit('kino', false);
    document.activeElement?.blur();
  }

  function clearShield() {
    clearTimeout(spent);
    overlay.hidden = true;
    overlay.classList.remove('spent');
  }
  /** Stop at once: the visitor stays at the scene that was on screen, with full control. */
  function stop({ shield = false } = {}) {
    if (!state.kino) return;
    const stop = STOPS[at];
    finish(aim(stop.id, 0));
    if (!shield) return clearShield();
    // The press that stopped it must not also click whatever lay underneath.
    overlay.classList.add('spent');
    spent = setTimeout(clearShield, 700);
  }

  function done() {
    finish(0);
    clearShield();
    end.showModal();
    explore.focus({ preventScroll: true });
  }

  // ---- Every way out ----
  function fullscreen() {
    if (document.fullscreenElement) { wentFull = false; document.exitFullscreen().catch(() => {}); }
    else document.documentElement.requestFullscreen?.().then(() => { wentFull = true; }).catch(() => {});
  }
  fullButton.addEventListener('click', fullscreen);
  stopButton.addEventListener('click', () => stop());
  window.addEventListener('keydown', (e) => {
    if (!state.kino || e.repeat) return;
    const shortcut = e.ctrlKey || e.metaKey || e.altKey;
    if (!shortcut) e.preventDefault();
    e.stopImmediatePropagation();
    if (!shortcut && e.code === 'KeyF' && !fullButton.hidden) return fullscreen();
    stop();
  }, true);
  overlay.addEventListener('pointerdown', (e) => {
    if (!state.kino || e.target === fullButton) return;
    e.preventDefault();
    stop({ shield: true });
  });
  for (const type of ['pointerup', 'pointercancel']) {
    overlay.addEventListener(type, () => { if (!state.kino && !overlay.hidden) { clearTimeout(spent); spent = setTimeout(clearShield, 60); } });
  }
  overlay.addEventListener('click', (e) => { if (e.target !== fullButton) { e.preventDefault(); e.stopPropagation(); } });
  window.addEventListener('wheel', () => stop(), { passive: true, capture: true });
  window.addEventListener('touchstart', (e) => { if (state.kino && e.target !== fullButton) stop({ shield: true }); }, { passive: true, capture: true });
  // Anything else that moves the page: a scroll bar, a browser's own gesture.
  window.addEventListener('scroll', () => { if (state.kino && Math.abs(window.scrollY - expected) > 3) stop(); }, { passive: true });
  window.addEventListener('resize', () => { if (state.kino) expected = window.scrollY; });
  window.addEventListener('hashchange', () => stop());
  document.addEventListener('fullscreenchange', () => {
    // Leaving full screen (the browser keeps Esc for itself there) stops the show as well.
    if (state.kino && wentFull && !document.fullscreenElement) { wentFull = false; stop(); }
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && state.kino) wake(); });

  function frame(dt) {
    if (!state.kino) return;
    t += dt;
    if (t >= KINO_LENGTH) return done();
    let i = Math.max(0, at);
    while (i < STOPS.length - 1 && t >= starts[i + 1]) i++;
    if (i !== at) enter(i);
    const stop = STOPS[at], inside = t - starts[at], u = clamp(inside / stop.s, 0, 1);
    if (state.reduced) {
      veil.style.opacity = clamp(1 - Math.min(inside, stop.s - inside) / FADE, 0, 1);
      scrollTo(aim(stop.id, 0));
    } else {
      veil.style.opacity = 0;
      // One smooth movement to the scene, then it may drift on within it.
      const k = clamp(inside / TRAVEL, 0, 1), ease = k * k * (3 - 2 * k);
      const goal = aim(stop.id, u);
      scrollTo(from + (goal - from) * ease);
    }
    scenes[stop.id].tick?.(dt, u, inside);
    const share = Math.round(t / KINO_LENGTH * 400);
    if (share !== progress) { progress = share; bar.style.transform = `scaleX(${share / 400})`; }
  }

  return {
    start, stop, frame,
    get at() { return t; },
    get scene() { return at < 0 ? null : STOPS[at].id; },
    get running() { return state.kino; },
  };
}
