// "Vidina skrivnost": seven fragments, each found by doing something different, and the diary that
// keeps them. Nothing about a fragment is written into the page before it is found.
import { state, on, emit } from './state.js';
import { FRAGMENTS, DIARY, HINT_BUTTONS, AFTERWARDS } from './data/story.js';
import { MEMORIES } from './content.js';
import { NIGHT } from './data/waves.js';
import { el, tag } from './cite.js';
import { celebrate } from './celebrate.js';

const KEY = 'mreza-diary';
const IDS = FRAGMENTS.map((f) => f.id);
const SVG = 'http://www.w3.org/2000/svg';

// The last and longest stretch of REM.
export const DAWN = (() => {
  let at = 0, best = null;
  for (const [stage, minutes] of NIGHT) {
    if (stage === 'REM' && (!best || minutes >= best[1] - best[0])) best = [at, at + minutes];
    at += minutes;
  }
  return best;
})();

export function initMystery({ openEnding }) {
  const found = new Set();
  const hints = {};
  let introSeen = false, saves = true;

  // ---- What is remembered: it may be missing, broken or forbidden ----
  try {
    localStorage.setItem(`${KEY}-probe`, '1');
    localStorage.removeItem(`${KEY}-probe`);
  } catch { saves = false; }
  try {
    const data = JSON.parse(localStorage.getItem(KEY));
    if (Array.isArray(data?.found)) for (const id of data.found) if (IDS.includes(id)) found.add(id);
    for (const id of IDS) if (Number.isInteger(data?.hints?.[id])) hints[id] = Math.max(0, Math.min(3, data.hints[id]));
    introSeen = data?.intro === true;
  } catch { /* damaged or closed: the night starts anew */ }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify({ v: 1, found: [...found], hints, intro: introSeen })); } catch { saves = false; }
  }

  // ---- The button in the header ----
  const button = document.getElementById('diary');
  const count = button.querySelector('b');
  const gems = button.querySelector('.gems');
  gems.replaceChildren(...FRAGMENTS.map(() => el('i', null)));
  function paintButton() {
    count.textContent = `${found.size}/7`;
    button.setAttribute('aria-label', `${DIARY.button} ${found.size}/7`);
    [...gems.children].forEach((gem, k) => {
      const f = FRAGMENTS[k];
      gem.classList.toggle('on', found.has(f.id));
      gem.style.setProperty('--c', found.has(f.id) ? f.color : '');
    });
    button.classList.toggle('whole', found.size === 7);
  }

  // ---- The end of the page remembers too ----
  let after = null;
  function paintEnd() {
    if (found.size === 7 && !after) {
      after = el('p', 'fiction end-after', tag('fiction'), ' ', AFTERWARDS);
      document.querySelector('#end .end-story').after(after);
    } else if (found.size < 7 && after) { after.remove(); after = null; }
  }

  // ---- The diary ----
  const dialog = el('dialog', 'diary');
  dialog.id = 'diary-dialog';
  dialog.setAttribute('aria-labelledby', 'diary-title');
  document.body.append(dialog);
  let showIntro = false, asking = false, said = '', back = null, fresh = null;

  const push = (className, text, onClick) => {
    const b = el('button', className, text);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  };

  // Seven places around a hole in the map; the found ones light up and reach for each other.
  function constellation() {
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', '-110 -110 220 220');
    svg.setAttribute('class', 'constellation');
    svg.setAttribute('aria-hidden', 'true');
    const make = (name, attributes, parent = svg) => {
      const node = document.createElementNS(SVG, name);
      for (const [k, v] of Object.entries(attributes)) node.setAttribute(k, v);
      parent.append(node);
      return node;
    };
    const at = FRAGMENTS.map((_, i) => {
      const a = i / 7 * Math.PI * 2 - Math.PI / 2;
      return [Math.cos(a) * 82, Math.sin(a) * 82];
    });
    for (const r of [34, 58, 82, 100]) make('circle', { r, class: 'orbit' });
    for (let i = 0; i < 7; i++) {
      make('line', { x1: 0, y1: 0, x2: at[i][0], y2: at[i][1], class: found.has(IDS[i]) ? 'spoke on' : 'spoke', style: `--c:${FRAGMENTS[i].color}` });
      for (let j = i + 1; j < 7; j++) {
        if (!found.has(IDS[i]) || !found.has(IDS[j])) continue;
        const mx = (at[i][0] + at[j][0]) * 0.22, my = (at[i][1] + at[j][1]) * 0.22;
        make('path', { d: `M${at[i]}Q${mx},${my} ${at[j]}`, class: 'thread' });
      }
    }
    for (let i = 0; i < 7; i++) {
      const on = found.has(IDS[i]);
      const g = make('g', { transform: `translate(${at[i]})`, class: on ? 'gem on' : 'gem', style: `--c:${FRAGMENTS[i].color}` });
      make('path', { d: 'M0,-19 L10,-6 L12,8 L2,17 L-9,11 L-12,-5 Z' }, g);
      if (on) make('path', { d: 'M0,-19 L1,1 L10,-6 M1,1 L12,8 M1,1 L2,17 M1,1 L-9,11 M1,1 L-12,-5', class: 'facets' }, g);
      else make('text', { y: 5, 'text-anchor': 'middle' }, g).textContent = '?';
    }
    make('circle', { r: 10 + found.size * 2.6, class: found.size ? 'core on' : 'core' });
    return svg;
  }

  function entry(f, i) {
    const li = el('li', found.has(f.id) ? 'found fiction' : 'lost');
    li.dataset.id = f.id;
    li.style.setProperty('--c', f.color);
    if (found.has(f.id)) {
      li.append(el('h3', null, f.name), tag('fiction'), el('p', null, f.text));
      li.tabIndex = -1;
      if (fresh === f.id) li.classList.add('fresh');
      return li;
    }
    const level = hints[f.id] || 0;
    const list = el('div', 'hint-list', ...f.hints.slice(0, level).map((text) => el('p', null, text)));
    list.setAttribute('aria-live', 'polite');
    if (level && !state.webgl && f.flat) list.append(el('p', 'hint-flat', f.flat));
    li.append(el('h3', null, el('span', 'mystery-mark', '?'), el('span', 'sr', ` ${i + 1}. drobec`)), list);
    if (level < 3) {
      const more = push('ghost hint-button', HINT_BUTTONS[level], () => {
        hints[f.id] = level + 1;
        save();
        paint();
        const next = dialog.querySelector(`[data-id="${f.id}"]`);
        const again = next.querySelector('.hint-button');
        (again || next).focus({ preventScroll: true });
        next.scrollIntoView({ block: 'nearest' });
      });
      li.append(more);
    } else li.tabIndex = -1;
    return li;
  }

  function paint() {
    const scroll = dialog.scrollTop;
    const close = push('close', '×', () => dialog.close());
    close.setAttribute('aria-label', DIARY.close);
    const progress = el('p', 'diary-progress', DIARY.progress[found.size]);
    progress.setAttribute('role', 'status');
    const nodes = [
      close,
      el('header', null, constellation(),
        el('div', null, el('h2', null, DIARY.title), progress,
          showIntro && found.size < 7 ? el('p', 'diary-intro fiction', tag('fiction'), ' ', DIARY.intro) : null,
          saves ? null : el('p', 'diary-warning', DIARY.unsaved),
          said ? el('p', 'diary-said', said) : null,
          found.size === 7 ? push('primary assemble', DIARY.assemble, () => { dialog.close(); openEnding(button); }) : null)),
      el('ol', 'fragments', ...FRAGMENTS.map(entry)),
    ];
    nodes[1].querySelector('h2').id = 'diary-title';
    if (asking) {
      const keep = push('ghost keep', DIARY.keep, () => { asking = false; paint(); dialog.querySelector('.restart')?.focus(); });
      const forget = push('primary forget', DIARY.forget, () => { reset(); });
      const box = el('div', 'confirm', el('p', null, DIARY.confirm), forget, keep);
      box.setAttribute('role', 'alertdialog');
      box.setAttribute('aria-label', DIARY.confirm);
      nodes.push(box);
    } else if (found.size || Object.keys(hints).length) {
      nodes.push(push('ghost restart', DIARY.restart, () => ask()));
    }
    dialog.replaceChildren(...nodes);
    dialog.scrollTop = scroll;
  }

  function ask() {
    asking = true;
    said = '';
    paint();
    const keep = dialog.querySelector('.keep');
    keep.scrollIntoView({ block: 'nearest' });
    keep.focus({ preventScroll: true });
  }

  function open({ intro = false, id = null, trigger = button } = {}) {
    showIntro = intro || !introSeen;
    introSeen = true;
    asking = false;
    said = '';
    back = trigger;
    fresh = id;
    save();
    closeToast();
    resume?.remove();
    paint();
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    emit('diary', true);
    const target = id && dialog.querySelector(`[data-id="${id}"]`);
    if (target) { target.scrollIntoView({ block: 'center' }); target.focus({ preventScroll: true }); }
    else dialog.querySelector('.close').focus({ preventScroll: true });
  }
  dialog.addEventListener('close', () => { emit('diary', false); if (back?.isConnected) back.focus({ preventScroll: true }); });
  // A click on the dimmed page closes it.
  dialog.addEventListener('pointerdown', (e) => {
    const box = dialog.getBoundingClientRect();
    if (e.target === dialog && (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom)) dialog.close();
  });
  button.addEventListener('click', () => open());

  function reset() {
    found.clear();
    for (const id of IDS) delete hints[id];
    asking = false;
    introSeen = false;
    showIntro = true;
    said = DIARY.forgotten;
    fresh = null;
    waiting = null;
    era++;
    order.length = 0; tune.length = 0; picked = -1; manualDepth = 0; chem = 'glutamat'; strength = 60;
    save();
    closeToast();
    resume?.remove();
    paintButton();
    paintEnd();
    if (dialog.open) { paint(); dialog.querySelector('.close').focus({ preventScroll: true }); }
  }

  // ---- The small card that says something was found ----
  const toast = el('div', 'toast');
  toast.hidden = true;
  toast.setAttribute('role', 'status');
  document.querySelector('header.top').after(toast);
  let toastTimer = 0, waiting = null, shown = null, era = 0;
  function closeToast() {
    clearTimeout(toastTimer);
    shown = null;
    toast.hidden = true;
    toast.replaceChildren();
  }
  function showToast(f) {
    if (state.ride || state.film || state.kino) { waiting = f; return; }
    closeToast();
    shown = f;
    toast.style.setProperty('--c', f.color);
    toast.append(el('p', null, DIARY.found(found.size)),
      el('div', null,
        push('primary', DIARY.read, () => { closeToast(); open({ id: f.id }); }),
        found.size === 7 ? push('primary', DIARY.assemble, () => { closeToast(); openEnding(button); }) : null,
        push('ghost', DIARY.close, () => { closeToast(); button.focus({ preventScroll: true }); })));
    toast.hidden = false;
    // Not while the visitor is on it, and not under the card that ends the Kino.
    const stay = () => toast.matches(':hover, :focus-within') || found.size === 7 || document.getElementById('kino-end')?.open;
    const wait = () => { toastTimer = setTimeout(() => (stay() ? wait() : closeToast()), 14000); };
    wait();
  }
  const flush = () => { const f = waiting; waiting = null; if (f) showToast(f); };
  on('ride-left', flush);
  // The Kino hides the page: a notice waits for its end.
  on('kino', (running) => {
    if (!running) return flush();
    if (shown) { waiting = shown; closeToast(); }
  });

  // ---- Finding ----
  function find(id, { from, delay = 0 } = {}) {
    if (found.has(id) || state.kino) return false;
    const i = IDS.indexOf(id), f = FRAGMENTS[i];
    found.add(id);
    save(); // kept at once, the show comes after
    const total = found.size;
    emit('fragment', { id, n: total });
    const box = from?.getBoundingClientRect?.();
    const start = box && box.width
      ? { x: Math.max(20, Math.min(innerWidth - 20, box.left + box.width / 2)), y: Math.max(40, Math.min(innerHeight - 40, box.top + box.height / 2)) }
      : { x: innerWidth / 2, y: innerHeight / 2 };
    const since = era; // forgetting the progress also forgets this show
    setTimeout(() => since === era && celebrate({
      color: f.color, seed: i + 1, from: start,
      to: () => { const b = button.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; },
      done: () => {
        if (since !== era) return;
        paintButton();
        paintEnd();
        button.classList.remove('got');
        void button.offsetWidth;
        button.classList.add('got');
        showToast(f);
      },
    }), delay);
    return true;
  }

  // ---- The seven ways in ----
  const at = (selector) => document.querySelector(selector);
  // 1: a storm charged almost to the full, or asked for with a screen reader.
  const storm = () => find('d1', { from: at('#storm'), delay: 2400 });
  on('storm', (strength) => { if (strength >= 0.9) storm(); });
  on('storm-spoken', storm);
  // 2: the amygdala, and the depth moved there by the visitor's own hand.
  let picked = -1, manualDepth = 0;
  const fear = () => { if (picked === 'amigdala' && manualDepth >= 80) find('d2', { from: at('#card') }); };
  // Closing the card keeps the choice: on a phone it covers the depth slider.
  on('atlas-select', (id) => { if (id) { picked = id; fear(); } });
  on('depth-user', (value) => { manualDepth = value; fear(); });
  // 3: the boat ridden to its end. Without 3D, its last step.
  let journey = '';
  on('journey', (id) => { journey = id; });
  on('ride-arrive', (id) => { if (id === 'coln') find('d3', { delay: 900 }); });
  on('journey-step', ({ last }) => { if (!state.webgl && last && journey === 'coln') find('d3', { from: at('#journeys .step') }); });
  // 4: endorphins at nearly full strength.
  let chem = 'glutamat', strength = 60;
  const stone = () => { if (chem === 'endorfini' && strength >= 95) find('d4', { from: at(state.section === 'synapse' ? '#strength' : '#chem-list') }); };
  on('chem', (id) => { chem = id; stone(); });
  on('strength', (value) => { strength = value; stone(); });
  // 5: three memories, one straight after another.
  const order = [];
  on('memory', (i) => {
    if (state.kino) return;
    order.push(MEMORIES[i][0]);
    if (order.length > 3) order.shift();
    if (order.join() === 'macka,zarnica,svetilnik') find('d5', { from: at('#memory-list'), delay: 1800 });
  });
  // 6: the lullaby: high, high, middle, low.
  const tune = [];
  on('tune-press', (band) => {
    tune.push({ band, t: performance.now() });
    if (tune.length > 4) tune.shift();
    const right = tune.length === 4 && tune.every((n, k) => n.band === [0, 0, 1, 2][k] && (!k || n.t - tune[k - 1].t <= 2000));
    if (right) find('d6', { delay: 500 });
  });
  // 7: a moment near dawn, held by the visitor.
  let dawnTimer = 0;
  const stopDawn = () => { clearTimeout(dawnTimer); dawnTimer = 0; };
  on('night-user', (minute) => {
    const inside = minute >= DAWN[0] && minute < DAWN[1];
    if (!inside) return stopDawn();
    if (!dawnTimer && !found.has('d7')) dawnTimer = setTimeout(() => { dawnTimer = 0; find('d7', { from: at('#hypnogram') }); }, 2000);
  });
  on('night-play', stopDawn);

  // ---- Back again ----
  let resume = null;
  if (found.size && found.size < 7) {
    resume = el('div', 'resume', el('p', null, DIARY.back(found.size)),
      push('primary', DIARY.resume, () => open()),
      push('ghost', DIARY.restart, () => { open(); ask(); }),
      push('close', '×', () => resume.remove()));
    resume.lastChild.setAttribute('aria-label', DIARY.close);
    resume.setAttribute('role', 'region');
    resume.setAttribute('aria-label', DIARY.title);
    document.querySelector('header.top').after(resume);
  }

  paintButton();
  paintEnd();
  return {
    open, find, reset,
    get found() { return [...found]; },
    get hints() { return { ...hints }; },
  };
}
