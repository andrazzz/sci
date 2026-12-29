// The opening film: when it plays, its captions, how it is skipped and how it hands the page back.
// The picture itself is film3d.js. With reduced motion it is a row of still pictures, not a flight.
import { state, emit } from './state.js';
import { FILM, FILM_UI } from './data/story.js';
import { SOUND } from './content.js';
import { clamp } from './util.js';

const STARTS = FILM.reduce((list, [, , seconds]) => [...list, list.at(-1) + seconds], [0]);
const LENGTH = STARTS.at(-1);
const STILLS = [1.7, 5.4, 8.7, 10.9, 13.1, LENGTH]; // one picture per caption
const HOLD = 2.8, FADE = 0.45;
const SEEN = 'mreza-film';
const SCROLL_KEYS = ['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '];

export function initFilm({ scene, make, audio, onStart, onEnd }) {
  const root = document.getElementById('film');
  const line = document.getElementById('film-line');
  const veil = root.querySelector('.film-veil');
  const bar = root.querySelector('.film-progress i');
  const skipButton = document.getElementById('film-skip');
  const soundButton = document.getElementById('film-sound');
  const soundWord = soundButton.querySelector('span');
  const again = document.getElementById('film-again');
  let stage = null, t = 0, cue = -1, back = null, still = false, held = 0, shade = -1, progress = -1;

  again.querySelector('span').textContent = FILM_UI.again;
  again.setAttribute('aria-label', FILM_UI.againLabel);

  function sound(on) {
    soundButton.setAttribute('aria-pressed', String(on));
    soundWord.textContent = on ? SOUND.on : SOUND.off;
    // Switched on in the middle: the score joins where the picture is.
    if (on && state.film && cue >= 0) emit('film-cue', cue);
  }
  audio.changed(sound);
  soundButton.addEventListener('click', () => audio.toggle());

  function setVeil(value) {
    const v = Math.round(clamp(value, 0, 1) * 50) / 50;
    if (v !== shade) { shade = v; veil.style.opacity = v; }
  }
  function caption(i) {
    if (i === cue) return;
    cue = i;
    line.textContent = FILM[i][1];
    line.dataset.id = FILM[i][0];
    emit('film-cue', i);
  }

  function start(trigger = null) {
    const view = scene();
    if (!view || state.film || state.play || state.ride) return false;
    back = trigger;
    stage = make(view);
    state.film = true;
    still = state.reduced;
    t = 0; cue = -1; held = 0; shade = -1; progress = -1;
    window.scrollTo({ top: 0, behavior: 'instant' });
    document.documentElement.classList.remove('film-first');
    document.body.classList.add('filming');
    root.classList.add('running');
    try { localStorage.setItem(SEEN, '1'); } catch { /* it will play again next time */ }
    onStart();
    view.setStage(stage);
    caption(0);
    // A film that cannot start must never keep the page covered.
    try { stage.place(still ? STILLS[0] : 0, still); } catch (error) { console.error(error); finish(true); return false; }
    setVeil(1);
    skipButton.focus({ preventScroll: true });
    return true;
  }

  function finish(skipped) {
    if (!state.film) return;
    state.film = false;
    const intro = still && !skipped ? 1 : stage.intro;
    const view = scene();
    view?.setStage(null);
    stage.dispose();
    stage = null;
    root.classList.remove('running');
    document.body.classList.remove('filming');
    emit('rush', 0);
    onEnd({ intro, arrived: !skipped, skipped });
    if (back) back.focus({ preventScroll: true });
    else document.activeElement?.blur();
  }
  const skip = () => finish(true);

  // ---- Every way out ----
  // Before the page's script has run, the little script in the head listens to the same button.
  root.addEventListener('click', (e) => { if (state.film && !e.target.closest('#film-sound')) skip(); });
  window.addEventListener('wheel', (e) => { if (state.film) { e.preventDefault(); skip(); } }, { passive: false, capture: true });
  window.addEventListener('touchmove', (e) => { if (state.film) { if (e.cancelable) e.preventDefault(); skip(); } }, { passive: false, capture: true });
  window.addEventListener('keydown', (e) => {
    if (!state.film || e.ctrlKey || e.metaKey || e.altKey) return;
    const onButton = e.target.closest?.('button');
    if (e.key === 'Escape' || (SCROLL_KEYS.includes(e.key) && !(e.key === ' ' && onButton))) {
      e.preventDefault();
      e.stopImmediatePropagation();
      skip();
    }
  }, true);
  window.addEventListener('hashchange', () => { if (state.film) skip(); });
  again.addEventListener('click', (e) => { e.stopPropagation(); start(again); });

  function frame(dt) {
    if (!state.film) return;
    if (!scene()) return finish(true);
    state.time += dt;
    if (still) {
      held += dt;
      const i = Math.max(0, cue);
      if (held >= HOLD) {
        if (i + 1 >= FILM.length) return finish(false);
        held = 0;
        caption(i + 1);
        stage.place(STILLS[cue], true);
      }
      // A short fade into and out of each picture.
      setVeil(1 - Math.min(held, HOLD - held) / FADE);
    } else {
      t += dt;
      if (t >= LENGTH) { stage.place(LENGTH); return finish(false); }
      let i = 0;
      while (i < FILM.length - 1 && t >= STARTS[i + 1]) i++;
      caption(i);
      stage.place(t);
      // Out of the dark at the start.
      setVeil(1 - t / 1.1);
      // Each caption breathes in and out.
      const inside = t - STARTS[i], left = STARTS[i + 1] - t;
      line.style.opacity = i === FILM.length - 1 ? clamp(inside / 0.5, 0, 1) : clamp(Math.min(inside, left) / 0.45, 0, 1);
      // Wind of the flight.
      const speed = t < 14 ? 0.25 + Math.max(0, t - 6) * 0.16 : Math.max(0, 1.5 - (t - 14) * 0.6);
      if (Math.floor(t * 2) !== Math.floor((t - dt) * 2)) emit('rush', speed);
    }
    if (still) line.style.opacity = 1;
    const done = Math.round((still ? (cue + held / HOLD) / FILM.length : t / LENGTH) * 300);
    if (done !== progress) { progress = done; bar.style.transform = `scaleX(${done / 300})`; }
  }

  return {
    start, skip, frame,
    get at() { return t; },
    get caption() { return cue; },
    get still() { return still; },
    get stage() { return stage; },
    /** Jump to a moment (tests and screenshots). */
    seek(to) {
      if (!state.film) return;
      t = to;
      let i = 0;
      while (i < FILM.length - 1 && t >= STARTS[i + 1]) i++;
      caption(i);
      line.style.opacity = 1;
      setVeil(0);
      bar.style.transform = `scaleX(${t / LENGTH})`;
      stage.place(t);
    },
  };
}
