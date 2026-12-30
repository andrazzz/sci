// "Tvoj um": three short tests and the brain that grows from them. The tests run in a window of their
// own with their own animation loop, so that times are taken from the frame that really drew the
// stimulus to the event that answered it. Results stay in this browser.
import { MIND, TESTS, INKS, SENTENCE } from './data/mind.js';
import {
  REACTION, SPAN, STROOP, median, judge, reactionClass, spanClass, stroopClass, spanStart, spanStep,
  stroopDeck, stroopScore, parseStore, shapeSeed, traits,
} from './mind-score.js';
import { buildPortrait, drawPortrait, drawStars, GROWTH } from './portrait.js';
import { paintPoster } from './portrait-png.js';
import { canvas2d, damp, drawGlow, rng } from './util.js';
import { el, tag, real } from './cite.js';
import { state, emit } from './state.js';

const KEY = 'mreza-mind';
const ORDER = ['odziv', 'spomin', 'stroop'];
const SVG = 'http://www.w3.org/2000/svg';
// Nine places on the brain seen from above, as shares of the board.
const PLACES = [[30, 14], [66, 11], [47, 30], [17, 40], [81, 36], [36, 55], [66, 58], [24, 77], [57, 82]];
const HUES = ['#3ee6ff', '#ff4fd8', '#ffd84d', '#a86bff', '#ff6f61', '#3fe58c', '#6f9dff', '#ff9d42', '#8ffbe0'];
const BURST = Array.from({ length: 14 }, (_, i) => [Math.cos(i * 2.4), Math.sin(i * 2.4), 0.55 + (i % 4) * 0.15]);

const button = (className, text, onClick, id) => {
  const b = el('button', className, text);
  b.type = 'button';
  if (id) b.id = id;
  if (onClick) b.addEventListener('click', onClick);
  return b;
};

function shapeSvg(index, className) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '-60 -60 120 120');
  svg.setAttribute('class', className);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('preserveAspectRatio', 'none');
  const star = Array.from({ length: 10 }, (_, i) => {
    const a = i * Math.PI / 5 - Math.PI / 2, r = i % 2 ? 27 : 58;
    return `${(Math.cos(a) * r).toFixed(1)},${(Math.sin(a) * r).toFixed(1)}`;
  }).join(' ');
  const [name, attributes] = [['circle', { r: 55 }], ['rect', { x: -52, y: -52, width: 104, height: 104 }],
    ['polygon', { points: '0,-56 57,48 -57,48' }], ['polygon', { points: star }]][index];
  const node = document.createElementNS(SVG, name);
  for (const [k, v] of Object.entries(attributes)) node.setAttribute(k, v);
  node.setAttribute('vector-effect', 'non-scaling-stroke');
  svg.append(node);
  return svg;
}

export function initMind(section) {
  // ---- What is remembered ----
  let saves = true;
  let store = parseStore(null);
  try {
    localStorage.setItem(`${KEY}-probe`, '1');
    localStorage.removeItem(`${KEY}-probe`);
    store = parseStore(localStorage.getItem(KEY));
  } catch { saves = false; }
  const save = () => {
    try { localStorage.setItem(KEY, JSON.stringify({ v: 1, ...store })); } catch { saves = false; }
  };
  const fresh = () => {
    const word = new Uint32Array(1);
    crypto.getRandomValues(word);
    return word[0] || 1;
  };
  if (!store.seed) store.seed = fresh();
  let random = Math.random;

  // ---- The portrait: one model, drawn in the section and in the result window ----
  let model = null, grown = GROWTH[0];
  const target = () => GROWTH[Object.keys(store.results).length];
  function rebuild() {
    model = buildPortrait(traits(store), shapeSeed(store));
  }
  rebuild();
  grown = target();

  function portraitView(canvas) {
    let time = 0, turn = 0, drag = null, still = '';
    canvas.addEventListener('pointerdown', (e) => { if (e.button === 0) drag = e.clientX; });
    canvas.addEventListener('pointermove', (e) => { if (drag !== null) { turn += (e.clientX - drag) * 0.008; drag = e.clientX; } });
    for (const type of ['pointerup', 'pointercancel', 'pointerleave']) canvas.addEventListener(type, () => { drag = null; });
    const view = canvas2d(canvas, ({ ctx, w, h, sizes }, dt) => {
      // Growing takes a few seconds, slow enough to be watched.
      if (!state.reduced) {
        const goal = target();
        grown = goal > grown ? Math.min(goal, grown + dt * 0.11 + (goal - grown) * dt * 0.25) : damp(grown, goal, 4, dt);
        time += dt;
      } else grown = target();
      if (state.reduced) {
        const same = `${model.seed} ${grown} ${turn.toFixed(2)} ${sizes} ${w}`;
        if (same === still) return;
        still = same;
      }
      ctx.clearRect(0, 0, w, h);
      drawStars(ctx, model, w, h, Math.min(1, w / 600));
      drawPortrait(ctx, model, { x: w / 2, y: h * 0.49, w, h, grown, time: state.reduced ? 3.3 : time, yaw: 0.06 + turn + (state.reduced ? 0 : Math.sin(time * 0.23) * 0.24) });
    });
    return view;
  }

  function sentence() {
    const t = traits(store);
    const parts = [t.speed && SENTENCE.odziv[t.speed], t.density && SENTENCE.spomin[t.density], t.bridge && SENTENCE.stroop[t.bridge]].filter(Boolean);
    if (!parts.length) return MIND.empty;
    let text = parts.join(' ').replace(/^in /, '').replace(/,$/, '.');
    if (!text.endsWith('.')) text += '.';
    return text[0].toUpperCase() + text.slice(1);
  }
  const value = (id) => {
    const r = store.results[id];
    if (!r) return MIND.unfinished;
    return id === 'odziv' ? TESTS.odziv.ms(r.ms) : id === 'spomin' ? String(r.n) : `${r.diff} ms`;
  };
  const wordsFor = (id) => {
    const r = store.results[id];
    if (!r) return '';
    const key = id === 'odziv' ? reactionClass(r.ms) : id === 'spomin' ? spanClass(r.n) : stroopClass(r.diff);
    return TESTS[id].words[key];
  };
  const lineFor = (id) => {
    const r = store.results[id];
    return r ? TESTS[id].line(id === 'odziv' ? r.ms : id === 'spomin' ? r.n : r.diff) : '';
  };
  const facts = (id) => {
    const t = TESTS[id];
    const box = el('details', 'more mind-facts', el('summary', null, `${MIND.facts}: ${t.name}`),
      ...t.facts.map(([text, s]) => real(text, s)),
      t.colourBlind ? real(...t.colourBlind) : null,
      el('p', 'mind-never', el('strong', null, `${MIND.never}: `), t.never));
    box.dataset.test = id;
    return box;
  };

  // ---- The section ----
  const $ = (s) => section.querySelector(s);
  $('#mind-title').textContent = MIND.title;
  $('#mind-lead').textContent = MIND.lead;
  $('#mind-always').textContent = MIND.always;
  const list = $('#mind-tests');
  const cards = ORDER.map((id, i) => {
    const result = el('span', 'mind-value'), words = el('p', 'mind-word');
    const start = button('ghost', MIND.start, () => open(id, start), `mind-start-${id}`);
    start.setAttribute('aria-describedby', `mind-name-${id}`);
    const name = el('h3', null, el('i', null, String(i + 1)), TESTS[id].name);
    name.id = `mind-name-${id}`;
    const item = el('li', null, name, result, start, words);
    list.append(item);
    return { item, result, words, start };
  });
  $('#mind-facts').append(...ORDER.map(facts));
  const caption = $('#mind-sentence'), partial = $('#mind-partial'), note = $('#mind-note');
  const saveButton = $('#mind-save'), replayButton = $('#mind-replay'), eraseButton = $('#mind-erase'), confirm = $('#mind-confirm');
  saveButton.textContent = MIND.save;
  replayButton.textContent = MIND.replay;
  eraseButton.textContent = MIND.erase;
  $('#mind-portrait-title').textContent = MIND.portrait;
  $('#mind-closing').textContent = MIND.closing;
  $('#mind-mark').textContent = MIND.mark;
  const view = portraitView($('#portrait'));

  function paint() {
    const done = Object.keys(store.results).length;
    cards.forEach((card, i) => {
      const id = ORDER[i];
      card.item.classList.toggle('done', !!store.results[id]);
      card.result.textContent = store.results[id] ? value(id) : '';
      card.words.textContent = wordsFor(id);
      card.start.textContent = store.results[id] ? MIND.again : MIND.start;
    });
    caption.textContent = sentence();
    partial.textContent = done && done < 3 ? MIND.partial(done) : '';
    $('#mind-closing').hidden = !done;
    saveButton.disabled = !done;
    replayButton.hidden = !done;
    eraseButton.hidden = !done;
    confirm.hidden = true;
    if (!saves) note.textContent = MIND.unsaved;
  }

  confirm.append(el('p', null, MIND.eraseAsk),
    button('primary', MIND.eraseYes, () => erase(), 'mind-erase-yes'),
    button('ghost', MIND.eraseNo, () => { confirm.hidden = true; eraseButton.hidden = false; eraseButton.focus(); }, 'mind-erase-no'));
  eraseButton.addEventListener('click', () => { confirm.hidden = false; eraseButton.hidden = true; confirm.querySelector('#mind-erase-no').focus(); });
  function erase() {
    store = { seed: fresh(), date: '', results: {} };
    try { localStorage.removeItem(KEY); } catch { /* nothing was kept */ }
    rebuild();
    grown = target();
    paint();
    note.textContent = MIND.erased;
    cards[0].start.focus({ preventScroll: true });
  }
  replayButton.addEventListener('click', () => open('odziv', replayButton));

  // ---- The saved picture ----
  let written = [];
  async function poster() {
    const made = await paintPoster(model, {
      title: MIND.portrait, sentence: sentence(), stamp: MIND.stamp,
      date: new Date(`${store.date || today()}T12:00:00`).toLocaleDateString('sl-SI'),
      rows: ORDER.map((id) => ({ name: TESTS[id].name, value: store.results[id] ? value(id) : '–' })),
      grown: target(),
    });
    written = made.written;
    return made.canvas;
  }
  saveButton.addEventListener('click', async () => {
    const canvas = await poster();
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = el('a');
      a.href = url;
      a.download = 'mreza7-portret-uma.png';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    }, 'image/png');
  });
  const today = () => new Date().toLocaleDateString('sv-SE');

  // ---- The window in which a test runs ----
  const dialog = el('dialog', 'lab');
  dialog.id = 'lab';
  dialog.setAttribute('aria-labelledby', 'lab-title');
  const title = el('h2');
  title.id = 'lab-title';
  const abort = button('ghost', MIND.abort, () => dialog.close(), 'lab-abort');
  const body = el('div', 'lab-body');
  const say = el('p', 'lab-say');
  say.setAttribute('role', 'status');
  const hold = el('div', 'lab-paused', el('p', null, MIND.paused), button('primary', MIND.resume, () => resume(), 'lab-resume'));
  hold.hidden = true;
  dialog.append(el('header', null, title, abort), body, hold);
  document.body.append(dialog);

  let test = null, run = null, loop = 0, last = 0, back = null, paused = false, result = null;

  function open(id, trigger) {
    back = trigger || back;
    test = id;
    if (!dialog.open) { dialog.showModal(); emit('lab', true); }
    intro();
    cancelAnimationFrame(loop);
    last = 0;
    loop = requestAnimationFrame(tick);
  }
  dialog.addEventListener('close', () => {
    cancelAnimationFrame(loop);
    run = null; result = null; paused = false; hold.hidden = true;
    body.replaceChildren();
    emit('lab', false);
    paint();
    back?.focus({ preventScroll: true });
  });

  function tick(now) {
    loop = requestAnimationFrame(tick);
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
    last = now;
    if (document.hidden || paused) return;
    run?.frame(now, dt);
    result?.frame(dt);
  }

  function frameFor(view, ...children) {
    body.dataset.view = view;
    body.replaceChildren(...children.filter(Boolean));
    body.scrollTop = 0;
    hold.hidden = true;
    paused = false;
  }

  function intro() {
    const t = TESTS[test];
    run = null; result = null;
    title.textContent = t.name;
    say.textContent = '';
    let shapes = null;
    if (test === 'stroop') {
      const box = el('input');
      box.type = 'checkbox'; box.id = 'lab-shapes';
      box.checked = store.results.stroop?.shapes === true;
      shapes = el('label', 'lab-switch', box, el('span', null, t.shapes));
    }
    const go = button('primary', MIND.start, () => start(shapes?.querySelector('input').checked), 'lab-go');
    frameFor('intro', el('div', 'lab-card',
      el('p', 'lab-how', t.how),
      t.example ? el('p', 'small', t.example) : null,
      shapes, shapes ? el('p', 'small', t.shapesNote) : null,
      go, el('p', 'small', MIND.always)));
    go.focus({ preventScroll: true });
  }

  function start(shapes) {
    result = null;
    run = { odziv: reaction, spomin: span, stroop: (x) => stroop(x) }[test](shapes);
  }

  function finish(id, data) {
    store.results[id] = data;
    store.date = today();
    save();
    rebuild();
    // Part of it dies back and grows again, so that the change can be watched.
    grown = Math.max(GROWTH[0], Math.min(grown, target() - 0.32));
    note.textContent = '';
    paint();
    emit('mind-grow', Object.keys(store.results).length);
    showResult(id);
  }

  /** `failed`: the words for a run that gave no result. */
  function showResult(id, failed, errors) {
    run = null;
    const next = ORDER[ORDER.indexOf(id) + 1];
    const canvas = el('canvas', 'lab-portrait');
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', MIND.portrait);
    canvas.id = 'lab-portrait';
    const again = button('ghost', MIND.again, () => intro(), 'lab-again');
    const forward = next
      ? button('primary', `${MIND.next}: ${TESTS[next].name}`, () => { test = next; intro(); }, 'lab-next')
      : button('primary', MIND.done, () => { back = saveButton; dialog.close(); section.querySelector('.mind-figure').scrollIntoView({ block: 'center' }); }, 'lab-done');
    const extra = id === 'stroop' && store.results.stroop?.shapes && !failed ? el('p', 'small', TESTS.stroop.shapesNote) : null;
    frameFor('result',
      failed ? null : canvas,
      el('div', 'lab-card',
        failed ? null : el('p', 'lab-value', value(id)),
        failed ? null : el('p', 'lab-line', lineFor(id)),
        el('p', 'lab-word', failed || wordsFor(id)),
        errors !== undefined ? el('p', 'small', TESTS.stroop.errors(errors)) : id === 'stroop' && !failed ? el('p', 'small', TESTS.stroop.errors(store.results.stroop.errors)) : null,
        extra,
        el('div', 'actions', again, forward),
        facts(id),
        el('p', 'small', MIND.always)));
    result = failed ? null : portraitView(canvas);
    (failed ? again : forward).focus({ preventScroll: true });
  }

  // ---- Reaction ----
  function reaction() {
    const t = TESTS.odziv;
    const canvas = el('canvas', 'rx-canvas');
    const word = el('span', 'rx-word', t.wait);
    const dots = el('span', 'rx-dots', ...Array.from({ length: REACTION.tries }, () => el('i')));
    const pad = button('rx-pad', null, null, 'rx-pad');
    pad.append(canvas, word, dots);
    pad.setAttribute('aria-label', t.name);
    frameFor('run', pad, say);
    say.textContent = t.wait;
    pad.focus({ preventScroll: true });
    const ctx = canvas.getContext('2d');
    let w = 0, h = 0;
    const size = () => {
      const dpr = Math.min(devicePixelRatio || 1, 1.5);
      if (canvas.clientWidth === w && canvas.clientHeight === h) return;
      w = canvas.clientWidth; h = canvas.clientHeight;
      canvas.width = w * dpr; canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const times = [];
    let phase = 'wait', at = null, t0 = 0, clock = 0, lit = 0;

    function draw() {
      size();
      const x = w / 2, y = h * 0.46, r = Math.min(w, h) * 0.3;
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'lighter';
      const bright = phase === 'lit' ? 1 : lit;
      // Dendrites reaching out of the cell.
      for (let i = 0; i < BURST.length; i++) {
        const [dx, dy, len] = BURST[i];
        const ex = x + dx * r * (1 + len), ey = y + dy * r * len * 1.25;
        ctx.strokeStyle = bright > 0.5 ? '#ffd84d' : '#6a4bd0';
        ctx.globalAlpha = 0.3 + bright * 0.7;
        ctx.lineWidth = 1.5 + bright * 3;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo((x + ex) / 2 - dy * r * 0.3, (y + ey) / 2 + dx * r * 0.3, ex, ey);
        ctx.stroke();
        drawGlow(ctx, bright > 0.5 ? '#ffd84d' : '#a86bff', ex, ey, 7 + bright * 16);
      }
      ctx.globalAlpha = 0.5 + bright * 0.5;
      drawGlow(ctx, bright > 0.5 ? '#ffd84d' : '#a86bff', x, y, r * (0.45 + bright * 0.75 + (state.reduced ? 0 : 0.04 * Math.sin(clock * 2.4))));
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    function feedback(text, now) {
      phase = 'shown';
      at = now + 1200;
      word.textContent = text;
      say.textContent = text;
    }
    function press(stamp) {
      if (phase === 'shown' || phase === 'done') return;
      const now = performance.now();
      if (phase === 'wait') { lit = 0; return feedback(t.early, now); }
      const ms = stamp - t0;
      const kind = judge(ms);
      lit = 0.35;
      if (kind === 'early') return feedback(t.early, now);
      if (kind === 'slow') return feedback(t.slow, now);
      times.push(Math.round(ms));
      dots.children[times.length - 1].classList.add('on');
      feedback(t.ms(Math.round(ms)), now);
      emit('mind-light', times.length);
    }
    pad.addEventListener('pointerdown', (e) => { if (e.button === 0) { e.preventDefault(); press(e.timeStamp); } });
    pad.addEventListener('click', (e) => e.preventDefault());

    return {
      press,
      times,
      get phase() { return phase; },
      get from() { return t0; },
      frame(now, dt) {
        clock += dt;
        lit = Math.max(0, lit - dt * 1.5);
        pad.dataset.phase = phase;
        if (phase === 'wait') {
          at ??= now + REACTION.waitMin + random() * (REACTION.waitMax - REACTION.waitMin);
          if (now >= at) {
            phase = 'lit';
            t0 = now; // the time of the very frame that draws the light
            word.textContent = t.now;
            say.textContent = t.now;
            pad.dataset.phase = phase;
          }
        } else if (phase === 'lit') {
          if (now - t0 > 3000) feedback(t.slow, now);
        } else if (phase === 'shown' && now >= at) {
          if (times.length >= REACTION.tries) {
            phase = 'done';
            return finish('odziv', { ms: Math.round(median(times)) });
          }
          phase = 'wait';
          at = null;
          word.textContent = t.wait;
          say.textContent = t.wait;
        }
        draw();
      },
      pause() {
        if (phase === 'done') return;
        lit = 0;
        // Five times are in: no sixth try, the next frame after the return ends the test.
        if (times.length >= REACTION.tries) { phase = 'shown'; at = 0; return; }
        phase = 'wait'; at = null;
        word.textContent = t.wait;
      },
    };
  }

  // ---- Memory span ----
  function span() {
    const t = TESTS.spomin;
    const board = el('div', 'span-board');
    const map = document.createElementNS(SVG, 'svg');
    map.setAttribute('viewBox', '0 0 100 100');
    map.setAttribute('aria-hidden', 'true');
    const line = (d, className) => {
      const p = document.createElementNS(SVG, 'path');
      p.setAttribute('d', d);
      p.setAttribute('class', className);
      map.append(p);
    };
    // The brain from above: two halves and their furrows.
    line('M48 3C28 1 9 17 7 40C4 70 24 97 48 96C50 70 46 40 48 3Z', 'half');
    line('M52 3C72 1 91 17 93 40C96 70 76 97 52 96C50 70 54 40 52 3Z', 'half');
    for (const d of ['M13 30q14 4 18 16t14 8', 'M10 58q12-6 20 4t15 2', 'M22 14q4 14 18 10', 'M20 80q8-10 22-6', 'M87 30q-14 4-18 16t-14 8', 'M90 58q-12-6-20 4t-15 2', 'M78 14q-4 14-18 10', 'M80 80q-8-10-22-6', 'M30 46q6 10-2 18', 'M70 46q-6 10 2 18']) line(d, 'furrow');
    const links = document.createElementNS(SVG, 'g');
    links.setAttribute('class', 'trail-lines');
    map.append(links);
    board.append(map);
    const spots = PLACES.map(([x, y], i) => {
      const badge = el('em');
      const b = button('spot', el('b', null, String(i + 1)), () => pick(i));
      b.append(badge);
      b.dataset.i = i;
      b.setAttribute('aria-label', t.region(i + 1));
      b.style.left = `${x}%`;
      b.style.top = `${y}%`;
      b.style.setProperty('--c', HUES[i]);
      board.append(b);
      return b;
    });
    const status = el('p', 'span-status');
    frameFor('run', status, board, say);
    spots[0].focus({ preventScroll: true });

    let s = spanStart(), sequence = [], picked = [], phase = 'show', clock = 0, shown = -1, message = '';
    const clear = () => {
      for (const b of spots) { b.classList.remove('lit', 'picked', 'wrong'); b.lastChild.textContent = ''; }
      links.replaceChildren();
    };
    function connect(a, b) {
      const [x1, y1] = PLACES[a], [x2, y2] = PLACES[b];
      const p = document.createElementNS(SVG, 'path');
      p.setAttribute('d', `M${x1} ${y1}Q${(x1 + x2) / 2 + (y2 - y1) * 0.18} ${(y1 + y2) / 2 - (x2 - x1) * 0.18} ${x2} ${y2}`);
      p.setAttribute('stroke', HUES[b]);
      links.append(p);
    }
    function deal() {
      const nine = spots.map((_, i) => i);
      for (let i = 8; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [nine[i], nine[j]] = [nine[j], nine[i]];
      }
      sequence = nine.slice(0, s.length);
      picked = [];
      phase = 'show';
      clock = -0.8;
      shown = -1;
      clear();
      status.textContent = t.look;
      say.textContent = message ? `${message} ${t.look}` : t.look;
      board.dataset.phase = phase;
    }
    function judgeRound(correct) {
      const length = s.length;
      s = spanStep(s, correct);
      phase = 'between';
      clock = 0;
      board.dataset.phase = phase;
      message = s.over ? '' : correct ? t.held(s.length) : t.again;
      status.textContent = message || (correct ? t.held(length) : t.line(s.best || 0));
      say.textContent = status.textContent;
    }
    function pick(i) {
      if (phase !== 'turn') return;
      const k = picked.length;
      picked.push(i);
      spots[i].classList.add('picked');
      spots[i].lastChild.textContent = `${k + 1}.`;
      if (sequence[k] !== i) { spots[i].classList.add('wrong'); return judgeRound(false); }
      if (k) connect(sequence[k - 1], i);
      emit('mind-light', i);
      if (picked.length === sequence.length) judgeRound(true);
    }
    deal();
    return {
      pick,
      get sequence() { return [...sequence]; },
      get phase() { return phase; },
      get state() { return s; },
      frame(now, dt) {
        clock += dt;
        if (phase === 'show') {
          if (clock < 0) return;
          const step = (SPAN.on + SPAN.off) / 1000;
          const i = Math.floor(clock / step);
          const on = i < sequence.length && clock - i * step < SPAN.on / 1000 ? i : -1;
          if (on !== shown) {
            if (shown >= 0) spots[sequence[shown]].classList.remove('lit');
            if (on >= 0) {
              spots[sequence[on]].classList.add('lit');
              if (on) connect(sequence[on - 1], sequence[on]);
              say.textContent = t.region(sequence[on] + 1);
              emit('mind-light', sequence[on]);
            }
            shown = on;
          }
          if (i >= sequence.length) {
            phase = 'turn';
            clear();
            board.dataset.phase = phase;
            status.textContent = t.turn;
            say.textContent = t.turn;
          }
        } else if (phase === 'between' && clock > 1.2) {
          if (!s.over) return deal();
          phase = 'done';
          if (s.best) finish('spomin', { n: s.best });
          else showResult('spomin', t.words.brez);
        }
      },
      // The sequence is shown again from the start.
      pause() { if (phase === 'show' || phase === 'turn') { message = ''; deal(); } },
    };
  }

  // ---- Stroop ----
  function stroop(shapes) {
    const t = TESTS.stroop;
    const word = el('span', 'stroop-word');
    const outline = el('div', 'stroop-outline');
    const stimulus = el('div', 'stroop-stimulus', outline, word);
    const progress = el('p', 'stroop-progress');
    const answers = el('div', 'stroop-answers', ...INKS.map((ink, i) => {
      const b = button('stroop-answer', null, null);
      b.append(shapeSvg(i, 'stroop-icon'), ` ${ink.name}`, el('kbd', null, String(i + 1)));
      b.style.setProperty('--c', ink.colour);
      b.dataset.i = i;
      b.addEventListener('pointerdown', (e) => { if (e.button === 0) { e.preventDefault(); answer(i, e.timeStamp); } });
      // A click without a pointer comes from a screen reader or a focused button.
      b.addEventListener('click', (e) => { if (e.detail === 0) answer(i, e.timeStamp); });
      return b;
    }));
    const feedback = el('p', 'stroop-feedback');
    frameFor('run', progress, stimulus, feedback, answers, say);
    answers.firstChild.focus({ preventScroll: true });

    const practice = stroopDeck(random, 2).slice(0, STROOP.practice);
    const deck = [...practice, ...stroopDeck(random)];
    const trials = [];
    let at = 0, phase = 'gap', wait = null, t0 = 0;

    const blank = () => { word.textContent = '+'; word.style.color = ''; outline.replaceChildren(); stimulus.classList.remove('on'); };
    function answer(i, stamp) {
      if (phase !== 'show') return;
      const card = deck[at];
      const correct = i === card.ink;
      const ms = stamp - t0;
      if (at < practice.length) feedback.textContent = correct ? t.right : t.wrong;
      else { trials.push({ same: card.same, correct, ms }); feedback.textContent = ''; }
      say.textContent = feedback.textContent;
      at++;
      phase = 'gap';
      wait = null;
      blank();
    }
    blank();
    return {
      answer,
      trials,
      get phase() { return phase; },
      get card() { return deck[at]; },
      get at() { return at; },
      get from() { return t0; },
      frame(now) {
        if (phase === 'gap') {
          wait ??= now + STROOP.gap;
          if (now < wait) return;
          if (at >= deck.length) {
            phase = 'done';
            const score = stroopScore(trials);
            if (score.diff === null) return showResult('stroop', t.few, score.errors);
            return finish('stroop', { diff: score.diff, errors: score.errors, shapes: !!shapes });
          }
          const card = deck[at];
          word.textContent = INKS[card.word].word;
          word.style.color = INKS[card.ink].colour;
          if (shapes) { outline.replaceChildren(shapeSvg(card.ink, 'stroop-shape')); outline.style.color = INKS[card.ink].colour; }
          progress.textContent = at < practice.length ? t.practice(at + 1, practice.length) : t.real(at - practice.length + 1, deck.length - practice.length);
          say.textContent = `${INKS[card.word].word}, ${INKS[card.ink].name}`;
          stimulus.classList.add('on');
          phase = 'show';
          t0 = now; // the time of the frame that shows the word
          stimulus.dataset.ink = card.ink;
        }
        stimulus.dataset.phase = phase;
      },
      pause() { if (phase === 'done') return; phase = 'gap'; wait = null; blank(); },
    };
  }

  // ---- Keys and pausing ----
  dialog.addEventListener('keydown', (e) => {
    if (!run || e.ctrlKey || e.metaKey || e.altKey || paused) return;
    if (test === 'odziv' && (e.key === ' ' || e.key === 'Enter') && e.target !== abort) {
      e.preventDefault();
      if (!e.repeat) run.press(e.timeStamp);
      return;
    }
    const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1] ?? (/^[1-9]$/.test(e.key) ? e.key : null);
    if (!digit || e.repeat) return;
    e.preventDefault();
    if (test === 'spomin') run.pick(digit - 1);
    if (test === 'stroop' && digit <= 4) run.answer(digit - 1, e.timeStamp);
  });
  // Space on a focused button would click it on release: not during the reaction test.
  dialog.addEventListener('keyup', (e) => { if (run && test === 'odziv' && e.key === ' ' && e.target !== abort) e.preventDefault(); });

  function pause() {
    if (!dialog.open || !run || paused) return;
    paused = true;
    run.pause();
    hold.hidden = false;
  }
  function resume() {
    paused = false;
    last = 0;
    hold.hidden = true;
    (body.querySelector('#rx-pad, .spot, .stroop-answer') || abort).focus({ preventScroll: true });
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return (hold.hidden ? null : hold.querySelector('button').focus());
    pause();
  });

  paint();

  return {
    open,
    erase,
    poster,
    frame: view.frame,
    get isOpen() { return dialog.open; },
    get store() { return store; },
    get model() { return model; },
    get grown() { return grown; },
    get run() { return run; },
    get test() { return test; },
    get paused() { return paused; },
    get written() { return written; },
    /** Tests: a known random sequence. */
    seedRandom(seed) { random = rng(seed); },
  };
}
