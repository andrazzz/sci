// "Zaigraj na možgane": the brain as an instrument. Pitch is the height of a neuron, stereo its side,
// timbre its region. What was played leaves glowing threads and can be heard again as a loop.
import { state, emit } from './state.js';
import { FX } from './content.js';
import { PADS } from './data/story.js';
import { el, tag } from './cite.js';
import { clamp, drawGlow } from './util.js';

const TRAIL = 48;              // notes still glowing
const FADE = 5;                // seconds a note stays on screen
const KEPT = 48;               // notes remembered for the loop
const GRID = 0.14, GAP = 1.1;  // the loop: notes on a grid, long pauses shortened
// Physical keys (KeyboardEvent.code, named after the US layout), so every keyboard plays the same.
const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm']; // high, middle, low
const COLOURS = ['#ffd84d', '#a86bff', '#ff6f61', '#3ee6ff', '#ff4fd8', '#7dffb0'];

export function initPlay({ hero, actions, scene, three, audio, onChange, focusBack }) {
  const button = el('button', 'ghost fx-button play-button', el('i', null), el('span', null, FX.play.button));
  button.type = 'button';
  button.id = 'play';
  button.setAttribute('aria-pressed', 'false');
  actions.append(button);
  if (actions.dataset.sub) actions.append(el('small', null, actions.dataset.sub));

  const canvas = el('canvas', 'play-canvas');
  canvas.id = 'play-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.hidden = true;

  const make = (className, text, onClick, label) => {
    const b = el('button', className, text);
    b.type = 'button';
    if (label) b.setAttribute('aria-label', label);
    b.addEventListener('click', onClick);
    return b;
  };
  const turn = (flip) => {
    const icon = document.createElement('span');
    icon.innerHTML = `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"${flip ? ' style="transform:scaleX(-1)"' : ''}><path d="M5 12a7 7 0 1 0 2.5-5.4M7.6 2.5v4.3h4.3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`;
    return icon.firstChild;
  };
  const loopButton = make('primary', FX.play.loop, () => (looping ? stopLoop() : startLoop()));
  loopButton.id = 'play-loop';
  const clearButton = make('ghost', FX.play.clear, () => clear());
  clearButton.id = 'play-clear';
  const closeButton = make('ghost', FX.play.close, () => toggle(false));
  closeButton.id = 'play-close';
  const soundButton = make('ghost', FX.play.sound, async () => { await audio.toggle(); });
  const silent = el('p', 'play-silent', FX.play.silent, ' ', soundButton);
  silent.id = 'play-silent';
  const count = el('p', 'play-count', FX.play.played(0));
  count.setAttribute('role', 'status');
  const coarse = window.matchMedia('(pointer: coarse)');
  const bar = el('div', 'play-ui',
    el('div', 'play-head', el('h2', null, FX.play.title), el('p', null, coarse.matches ? FX.play.howTouch : FX.play.how), el('p', 'play-fiction fiction', tag('fiction'), ' ', FX.play.fiction), silent, count),
    el('div', 'play-bar',
      make('ghost', turn(false), () => three.orbit(-0.45, 0), FX.play.left),
      loopButton, clearButton,
      make('ghost', turn(true), () => three.orbit(0.45, 0), FX.play.right),
      closeButton));
  bar.id = 'play-ui';
  bar.hidden = true;
  document.body.append(canvas, bar);
  audio.changed((on) => { silent.hidden = on; });

  // Rings of fixed size, so that nothing is allocated while drawing.
  const ids = new Int16Array(TRAIL), ages = new Float32Array(TRAIL).fill(FADE);
  let head = 0;
  let played = [], loop = [], looping = false, clock = 0, next = 0, length = 0, total = 0;
  const under = new Map(); // pointer -> the neuron it is on
  const at = { x: 0, y: 0 }, to = { x: 0, y: 0 };
  let ctx = null, width = 0, height = 0, dirty = true;

  function show(i) {
    ids[head] = i; ages[head] = 0;
    head = (head + 1) % TRAIL;
    dirty = true;
  }
  function note(i, { record = true, level = 0.13 } = {}) {
    show(i);
    three.touchNeuron(i);
    emit('note', { i, level });
    if (!record) return;
    if (looping) stopLoop();
    played.push({ i, t: performance.now() / 1000 });
    if (played.length > KEPT) played.shift();
    count.textContent = FX.play.played(++total);
    loopButton.disabled = false;
  }
  function startLoop() {
    if (!played.length) return;
    let t = 0;
    loop = played.map((n, k) => {
      if (k) t += Math.max(1, Math.round(Math.min(GAP, n.t - played[k - 1].t) / GRID)) * GRID;
      return { i: n.i, t };
    });
    length = t + GRID * 6;
    clock = 0; next = 0; looping = true;
    loopButton.textContent = FX.play.stop;
    loopButton.setAttribute('aria-pressed', 'true');
  }
  function stopLoop() {
    looping = false;
    loopButton.textContent = FX.play.loop;
    loopButton.setAttribute('aria-pressed', 'false');
  }
  function clear() {
    stopLoop();
    played = []; loop = []; total = 0;
    ages.fill(FADE);
    count.textContent = FX.play.played(0);
    loopButton.disabled = true;
    dirty = true;
  }

  let before = null; // the view and the place of the page as they were
  // ---- Without 3D the instrument is three tones ----
  let pads = null;
  function flat() {
    if (!pads) {
      pads = el('dialog', 'pads');
      pads.setAttribute('aria-label', PADS.title);
      const pad = (band, name, height) => {
        const b = el('button', 'pad', name);
        b.type = 'button';
        b.dataset.band = band;
        const press = () => { emit('note', { i: 0, level: 0.13, height }); emit('tune-press', band); };
        b.addEventListener('pointerdown', (e) => { if (e.button === 0) press(); });
        b.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); press(); } });
        b.addEventListener('click', (e) => { if (e.detail === 0) e.preventDefault(); });
        return b;
      };
      pads.append(el('h2', null, PADS.title), el('p', 'small', PADS.note), pad(0, PADS.high, 0.9), pad(1, PADS.mid, 0), pad(2, PADS.low, -0.9),
        make('ghost', FX.play.sound, async () => { await audio.toggle(); }), make('primary', FX.play.close, () => pads.close()));
      pads.addEventListener('keydown', (e) => {
        const letter = /^Key[A-Z]$/.test(e.code) ? e.code[3].toLowerCase() : '';
        const row = letter ? ROWS.findIndex((r) => r.includes(letter)) : -1;
        if (row >= 0 && !e.repeat) pads.querySelector(`[data-band="${row}"]`).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      });
      document.body.append(pads);
    }
    pads.showModal();
  }

  function toggle(on) {
    if (on && !state.webgl) return flat();
    if (on === state.play || (on && !scene())) return;
    state.play = on;
    if (on) {
      const { yaw, pitch, dist } = three.view;
      before = { scroll: window.scrollY, view: { yaw, pitch, dist } };
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
    document.body.classList.toggle('playing', on);
    button.setAttribute('aria-pressed', String(on));
    bar.hidden = canvas.hidden = !on;
    silent.hidden = audio.on;
    under.clear();
    clear();
    onChange(on);
    if (!on) {
      Object.assign(three.view, before.view, { lastInput: performance.now() / 1000 });
      window.scrollTo({ top: before.scroll, behavior: 'instant' });
    }
    if (on) closeButton.focus({ preventScroll: true });
    else (focusBack?.() || button).focus({ preventScroll: true });
  }
  button.addEventListener('click', () => toggle(true));

  // Where the brain is on screen right now.
  const box = { left: 0, right: 0, top: 0, bottom: 0 };
  function outline(view) {
    box.left = box.top = Infinity; box.right = box.bottom = -Infinity;
    for (const n of three.graph.nodes) {
      view.project(n.x, n.y, n.z, at);
      box.left = Math.min(box.left, at.x); box.right = Math.max(box.right, at.x); box.top = Math.min(box.top, at.y); box.bottom = Math.max(box.bottom, at.y);
    }
    return box;
  }
  const nearestTo = (view, x, y) => {
    let best = -1, near = Infinity;
    three.graph.nodes.forEach((n, i) => {
      view.project(n.x, n.y, n.z, at);
      const d = Math.hypot(at.x - x, at.y - y);
      if (d < near) { near = d; best = i; }
    });
    return best;
  };

  // ---- Hands ----
  function touch(e, pressed) {
    const view = scene();
    if (!view) return;
    let i = view.pick(e.clientX, e.clientY, e.pointerType === 'mouse' ? 28 : 40);
    // A press tells which third of the brain it fell into, also between two neurons.
    if (pressed) {
      const { left, right, top, bottom } = outline(view);
      if (e.clientX >= left && e.clientX <= right && e.clientY >= top && e.clientY <= bottom) {
        if (i < 0) i = nearestTo(view, e.clientX, e.clientY);
        emit('tune-press', Math.min(2, Math.floor((e.clientY - top) / (bottom - top) * 3)));
      }
    }
    if (i < 0 || under.get(e.pointerId) === i) return;
    under.set(e.pointerId, i);
    note(i);
  }
  const playing = (e) => state.play && !e.target.closest('button, a, input, .play-head');
  hero.addEventListener('pointerdown', (e) => { if (e.button === 0 && playing(e)) { under.delete(e.pointerId); touch(e, true); } });
  hero.addEventListener('pointermove', (e) => { if (playing(e) && (e.pointerType === 'mouse' || e.buttons)) touch(e); });
  for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, (e) => under.delete(e.pointerId));

  // ---- Keys: three rows are three heights, along a row from left to right ----
  function key(code) {
    const view = scene();
    const letter = /^Key[A-Z]$/.test(code) ? code[3].toLowerCase() : '';
    const row = letter ? ROWS.findIndex((r) => r.includes(letter)) : -1;
    if (!view || row < 0) return false;
    const { left, right, top, bottom } = outline(view);
    const x = left + (right - left) * (ROWS[row].indexOf(letter) + 0.5) / ROWS[row].length;
    const y = top + (bottom - top) * [0.2, 0.46, 0.72][row];
    note(nearestTo(view, x, y));
    emit('tune-press', row);
    return true;
  }
  window.addEventListener('keydown', (e) => {
    if (!state.play || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
    // The volume slider keeps the keys that move it.
    if (e.target.matches?.('input') && /^(Arrow|Page|Home|End)/.test(e.key)) return;
    if (['PageUp', 'PageDown', 'Home', 'End'].includes(e.key) || (e.key === ' ' && !e.target.closest('button'))) return e.preventDefault();
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); return three.orbit(e.key === 'ArrowLeft' ? -0.2 : 0.2, 0); }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); return three.orbit(0, e.key === 'ArrowUp' ? 0.15 : -0.15); }
    if (!e.repeat) key(e.code);
  });

  // ---- The glowing trails ----
  function size() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    width = window.innerWidth; height = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
    ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', () => { width = 0; });

  function draw(dt) {
    if (!width) size();
    const view = scene();
    ctx.clearRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    const nodes = three.graph.nodes;
    let alive = false, previous = false;
    for (let k = 0; k < TRAIL; k++) {
      const s = (head + k) % TRAIL; // oldest first
      ages[s] += dt;
      const life = 1 - ages[s] / FADE;
      if (life <= 0) { previous = false; continue; }
      alive = true;
      const n = nodes[ids[s]];
      const colour = COLOURS[n.region < 0 ? 5 : n.region];
      view.project(n.x, n.y, n.z, at);
      // A thread to the note before.
      if (previous) {
        const p = nodes[ids[(s + TRAIL - 1) % TRAIL]];
        view.project(p.x, p.y, p.z, to);
        const mx = (at.x + to.x) / 2 - (at.y - to.y) * 0.18, my = (at.y + to.y) / 2 + (at.x - to.x) * 0.18;
        ctx.strokeStyle = colour;
        ctx.beginPath(); ctx.moveTo(to.x, to.y); ctx.quadraticCurveTo(mx, my, at.x, at.y);
        ctx.globalAlpha = life * 0.18; ctx.lineWidth = 9; ctx.stroke();
        ctx.globalAlpha = life * 0.95; ctx.lineWidth = 1.8; ctx.stroke();
      }
      previous = true;
      // The newest notes reach out to their real neighbours.
      if (ages[s] < 1.4) {
        const reach = Math.min(1, ages[s] * 2.5);
        ctx.globalAlpha = (1 - ages[s] / 1.4) * 0.8;
        ctx.strokeStyle = colour; ctx.lineWidth = 1;
        for (const j of n.links) {
          view.project(nodes[j].x, nodes[j].y, nodes[j].z, to);
          const x = at.x + (to.x - at.x) * reach, y = at.y + (to.y - at.y) * reach;
          ctx.beginPath(); ctx.moveTo(at.x, at.y); ctx.lineTo(x, y); ctx.stroke();
          drawGlow(ctx, colour, x, y, 6);
        }
        if (!state.reduced) {
          ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.arc(at.x, at.y, 10 + ages[s] * 55, 0, Math.PI * 2); ctx.stroke();
        }
      }
      ctx.globalAlpha = clamp(life * 1.2, 0, 1);
      drawGlow(ctx, colour, at.x, at.y, 14 + Math.max(0, 1 - ages[s] * 2) * 30);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    dirty = alive;
  }

  clear();
  return {
    toggle, note, key, startLoop, stopLoop, button,
    get looping() { return looping; },
    get played() { return played.map((n) => n.i); },
    frame(dt) {
      if (!state.play) return;
      if (!scene()) return toggle(false);
      if (looping) {
        clock += dt;
        while (next < loop.length && loop[next].t <= clock) note(loop[next++].i, { record: false, level: 0.1 });
        if (clock >= length) { clock -= length; next = 0; }
      }
      if (dirty) draw(dt);
    },
  };
}
