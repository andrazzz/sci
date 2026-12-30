// The atlas: list and search, depth control, connections, the card of a structure and the names
// that hang on the 3D brain. Everything but the names works without 3D.
import { STRUCTURES } from './data/atlas.js';
import { CONNECTIONS } from './data/connections.js';
import { BRAIN_NUMBERS, CARD_NUMBERS, SPEED } from './data/facts.js';
import { REGIONS, STORY_PLACES, STORY_SOURCES, FX } from './content.js';
import { COLORS, CROSSINGS, INDEX, crossingPoint, toScene } from './anatomy.js';
import { el, cites, tag, real, fiction, figure } from './cite.js';
import { atlasState, state, emit } from './state.js';

// The same palette as the cables in 3D.
const CABLE = ['#f4efff', '#3ee6ff', '#ffd84d', '#ff6f61', '#ff4fd8', '#7dffb0', '#59a8ff', '#c8ff5a', '#a86bff', '#d68bff', '#ff9d42', '#ff8fb3', '#ff5a9e', '#46f0d0', '#ffb84d'];
const plain = (s) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
const storiesAt = (id) => REGIONS.filter((r) => r.at === id || r.also === id);

export function initAtlas(section, { onSelect }) {
  const $ = (s) => section.querySelector(s);
  const list = $('#structure-list'), card = $('#card'), search = $('#atlas-search'), depth = $('#depth');
  const labels = $('#labels'), empty = $('#atlas-empty');
  let selected = -1, story = -1, returnTo = null;

  // ---- List ----
  const buttons = new Array(STRUCTURES.length);
  for (const [deep, title] of [[false, 'Na površju'], [true, 'Globoko']]) {
    const group = el('div', 'group');
    const items = el('ul', null);
    group.append(el('h3', null, title), items);
    STRUCTURES.forEach((s, i) => {
      if (s.deep !== deep) return;
      const b = el('button', 'structure', el('span', 'node'), s.name);
      b.type = 'button';
      b.style.setProperty('--c', COLORS[i]);
      b.setAttribute('aria-pressed', 'false');
      b.setAttribute('aria-controls', 'card');
      b.addEventListener('click', () => { returnTo = b; select(selected === i ? -1 : i); });
      buttons[i] = b;
      items.append(el('li', null, b));
    });
    list.append(group);
  }
  search.addEventListener('input', () => {
    const q = plain(search.value.trim());
    let found = 0;
    STRUCTURES.forEach((s, i) => {
      const hit = !q || plain(`${s.full} ${s.name} ${s.latin}`).includes(q);
      buttons[i].parentElement.hidden = !hit;
      found += hit;
    });
    for (const group of list.children) group.hidden = !group.querySelector('li:not([hidden])');
    empty.hidden = found > 0;
  });
  search.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const i = buttons.findIndex((b) => !b.parentElement.hidden);
    if (i >= 0) { returnTo = search; select(i); }
  });

  // ---- Depth: peeling the cortex away ----
  const setDepth = (value) => {
    depth.value = value;
    atlasState.peel = value / 100;
    depth.setAttribute('aria-valuetext', value < 30 ? 'površje' : value < 70 ? 'skorja se razpira' : 'globoke strukture');
  };
  depth.addEventListener('input', () => { setDepth(Number(depth.value)); emit('depth-user', Number(depth.value)); });
  setDepth(0);

  // ---- Tabs ----
  const tabs = [...section.querySelectorAll('[role="tab"]')];
  const showTab = (tab) => {
    for (const t of tabs) {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      section.querySelector(`#${t.getAttribute('aria-controls')}`).hidden = !on;
    }
  };
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => showTab(t));
    t.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const next = tabs[(i + 1) % tabs.length];
      next.focus(); showTab(next);
    });
  });

  // ---- Riding along a cable ----
  function rideButton(k, text) {
    const b = el('button', 'ghost ride-button', text);
    b.type = 'button';
    b.dataset.ride = k;
    b.setAttribute('aria-label', `${FX.ride.button}: ${CONNECTIONS[k].name}`);
    b.addEventListener('click', () => emit('ride-cable', { k, colour: CABLE[k], from: b }));
    return b;
  }

  // ---- Connections ----
  const connections = $('#connection-list');
  const switches = CONNECTIONS.map((c, k) => {
    const input = el('input', null);
    input.type = 'checkbox';
    input.setAttribute('role', 'switch');
    input.id = `cable-${c.n}`;
    // Switching one on by hand picks it; pointing at its row or moving the keyboard there shows it alone.
    input.addEventListener('change', () => { setCable(k, input.checked); atlasState.cablePick = input.checked ? k : -1;
      // A path that changes sides is turned so that the crossing shows.
      if (input.checked && CROSSINGS[CONNECTIONS[k].n]) emit('look', CROSSINGS[CONNECTIONS[k].n].look);
    });
    const label = el('label', null, input, el('span', 'wire'), el('span', 'cable-name', c.name));
    label.htmlFor = input.id;
    // Shown once the cable is lit: ride along it.
    const li = el('li', null, label, el('p', null, `${c.path}: ${c.what}. `, cites(c.s)), rideButton(k, FX.ride.button));
    li.style.setProperty('--c', CABLE[k]);
    const point = (on) => { atlasState.cableFocus = on && atlasState.cables[k] ? k : -1; };
    li.addEventListener('pointerenter', () => point(true));
    li.addEventListener('pointerleave', () => point(false));
    li.addEventListener('focusin', () => point(true));
    li.addEventListener('focusout', () => point(false));
    input.addEventListener('change', () => point(input.checked));
    connections.append(li);
    return input;
  });
  connections.before(real(SPEED.t, SPEED.s, 'Kako hitro potuje'));
  const setCable = (k, on) => {
    atlasState.cables[k] = on ? 1 : 0;
    switches[k].checked = on;
    // Cables run through the depths.
    if (on && atlasState.peel < 0.55) setDepth(70);
  };
  $('#cables-all').addEventListener('click', () => { atlasState.cablePick = atlasState.cableFocus = -1; CONNECTIONS.forEach((_, k) => setCable(k, true)); });
  $('#cables-none').addEventListener('click', () => { atlasState.cablePick = atlasState.cableFocus = -1; CONNECTIONS.forEach((_, k) => setCable(k, false)); });

  // ---- The card ----
  const overview = () => [
    tag('real'),
    el('h3', null, 'Celi možgani'),
    ...BRAIN_NUMBERS.map(figure),
    el('p', 'small', 'Izberi kraj na seznamu ali ga klikni na sliki.'),
  ];

  const fact = (title, item, className) => el('div', `fact ${className || ''}`, el('dt', null, title), el('dd', null, item.t, ' ', cites(item.s)));

  function related(i) {
    const id = STRUCTURES[i].id;
    const own = CONNECTIONS.map((c, k) => [c, k]).filter(([c]) => c.ids.includes(id));
    if (!own.length) return null;
    const box = el('div', 'real links-here', el('strong', null, 'Povezave od tu'));
    const ul = el('ul', null);
    for (const [c, k] of own) {
      const li = el('li', null, el('b', null, c.name), ` ${c.what}. `, cites(c.s), ' ', rideButton(k, FX.ride.short));
      li.style.setProperty('--c', CABLE[k]);
      ul.append(li);
    }
    box.append(ul);
    return box;
  }

  function storyBlock(r) {
    const k = REGIONS.indexOf(r);
    const panel = el('div', 'story fiction', tag('fiction'), el('h4', null, r.title), el('p', 'story-text', r.story));
    panel.id = 'story';
    const place = el('div', 'real', tag('real'), el('p', 'story-place', STORY_PLACES[r.id], ' ', cites(STORY_SOURCES[r.id])));
    const open = el('button', 'ghost story-open', `Vidina zgodba: ${r.title}`);
    open.type = 'button';
    open.dataset.story = r.id;
    open.setAttribute('aria-expanded', 'false');
    const wrap = el('div', 'story-wrap', open);
    open.addEventListener('click', () => {
      const show = !panel.isConnected;
      if (show) wrap.append(panel, place);
      else { panel.remove(); place.remove(); }
      open.setAttribute('aria-expanded', String(show));
      story = show ? k : -1;
      emit('story', story);
      if (!show) return;
      // Not under the row of buttons that sticks to the bottom of the card.
      card.style.scrollPaddingBottom = `${card.querySelector('.card-actions').offsetHeight}px`;
      panel.scrollIntoView({ block: 'nearest' });
    });
    return wrap;
  }

  function button(className, text, onClick, label) {
    const b = el('button', className, text);
    b.type = 'button';
    if (label) b.setAttribute('aria-label', label);
    b.addEventListener('click', onClick);
    return b;
  }

  // The card is built anew for the next structure: the keyboard stays on the same button.
  function stepButton(which, text, by) {
    const b = button('ghost', text, () => {
      select((selected + by) % STRUCTURES.length);
      card.querySelector(`[data-step="${which}"]`).focus({ preventScroll: true });
    });
    b.dataset.step = which;
    return b;
  }

  function fill() {
    card.replaceChildren();
    card.classList.toggle('overview', selected < 0);
    if (selected < 0) {
      card.style.removeProperty('--c');
      const shut = button('close overview-close', '×', () => { showNumbers(false); numbers.focus({ preventScroll: true }); }, 'Zapri številke');
      card.append(shut, ...overview());
      return;
    }
    const s = STRUCTURES[selected];
    card.style.setProperty('--c', COLORS[selected]);
    const fire = button('ghost', 'Pošlji signal od tu', () => emit('fire-from', selected));
    fire.dataset.fire = '';
    const n = STRUCTURES.length;
    const number = CARD_NUMBERS[s.id];
    card.append(
      button('close', '×', () => close(true), 'Zapri kartico'),
      el('h3', null, s.full),
      el('p', 'latin', s.latin),
      tag('real'),
      el('dl', 'real', fact('Kje je', s.where), fact('Kaj dela', s.does), fact('Presenečenje', s.surprise, 'surprise')),
      el('details', 'real', el('summary', null, 'Če je poškodovan'), el('p', null, s.damage.t, ' ', cites(s.damage.s))),
      ...[number && figure(number), related(selected)].filter(Boolean),
      el('div', 'fiction vida', tag('fiction'), el('p', null, `Vida: »${s.vida}«`)),
      ...storiesAt(s.id).map(storyBlock),
      el('div', 'card-actions',
        stepButton('prev', 'Prejšnji', n - 1),
        stepButton('next', 'Naslednji', 1),
        fire),
    );
    card.scrollTop = 0;
  }

  function select(i) {
    if (i === selected) return;
    selected = i;
    atlasState.selected = i;
    showNumbers(false);
    story = -1;
    buttons.forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
    if (i >= 0) {
      setDepth(STRUCTURES[i].deep ? 80 : 0);
      // Keep the chosen name visible in its own list, without moving the page.
      const b = buttons[i], box = list.getBoundingClientRect(), r = b.getBoundingClientRect();
      if (r.top < box.top || r.bottom > box.bottom) list.scrollTop += r.top - box.top - box.height / 3;
      if (r.left < box.left || r.right > box.right) list.scrollLeft += r.left - box.left - 8;
    }
    fill();
    card.hidden = false;
    section.classList.toggle('open', i >= 0);
    onSelect(i);
    emit('atlas-select', i < 0 ? '' : STRUCTURES[i].id);
    emit('story', -1);
    if (i >= 0) emit('region', i);
  }

  function close(focus) {
    const back = returnTo?.isConnected && returnTo !== search ? returnTo : buttons[selected];
    select(-1);
    if (focus) back?.focus({ preventScroll: true });
  }
  fill();

  // On a small screen the numbers about the whole brain open on request.
  const numbers = $('#numbers');
  const showNumbers = (on) => {
    card.classList.toggle('shown', on);
    numbers.setAttribute('aria-expanded', String(on));
  };
  numbers.addEventListener('click', () => {
    const on = !card.classList.contains('shown');
    select(-1);
    showNumbers(on);
    if (on) card.querySelector('.close').focus({ preventScroll: true });
  });

  // ---- Names on the brain ----
  const pins = STRUCTURES.map((s, i) => {
    const b = el('button', 'pin', el('i', null), el('span', null, s.name));
    b.type = 'button';
    b.tabIndex = -1; // the list is the keyboard way to the same places
    b.style.setProperty('--c', COLORS[i]);
    b.addEventListener('click', () => { returnTo = buttons[i]; select(selected === i ? -1 : i); });
    b.addEventListener('pointerenter', () => { atlasState.hover = i; });
    b.addEventListener('pointerleave', () => { atlasState.hover = -1; });
    labels.append(b);
    return { b, x: 0, y: 0, w: 0, left: -9, show: false, was: '' };
  });
  const names = CONNECTIONS.map((c, k) => {
    const span = el('span', 'cable-pin', c.name);
    span.style.setProperty('--c', CABLE[k]);
    span.hidden = true;
    labels.append(span);
    return { span, x: 0, y: 0, w: 0, left: -40, show: false, was: '' };
  });
  // Over a chosen path that changes sides: where it crosses, and which half of the head is which.
  const signs = ['', 'leva stran', 'desna stran'].map((text) => {
    const span = el('span', 'cross-pin', text);
    span.hidden = true;
    labels.append(span);
    return { span, x: 0, y: 0, w: 0, left: -40, show: false, was: '' };
  });
  const order = [...pins, ...names, ...signs];
  // The name of a crossing stays at its place: it goes first and the others make room.
  signs[0].fixed = true;
  const byHeight = (a, b) => !!b.fixed - !!a.fixed || a.y - b.y;
  const point = {};
  let widthOf = 0;

  /** Hang the names on their places. Called once per frame while the atlas is in view. */
  function frame(atlas, project) {
    const box = labels.getBoundingClientRect();
    if (box.bottom < 0 || box.top > window.innerHeight) return;
    const narrow = window.innerWidth <= 860;
    if (widthOf !== window.innerWidth) { widthOf = window.innerWidth; for (const p of order) p.w = 0; }
    const picked = selected < 0 && atlasState.cables[atlasState.cablePick] ? CONNECTIONS[atlasState.cablePick] : null;
    const crossing = picked && CROSSINGS[picked.n];
    for (let i = 0; i < pins.length; i++) {
      const s = STRUCTURES[i], pin = pins[i];
      let show = s.deep ? atlasState.peel > 0.3 : atlasState.peel < 0.45;
      // With one path picked, only its places are named.
      if (picked) show = picked.ids.includes(s.id);
      if (narrow) show = false;
      if (selected >= 0) show = i === selected || atlas.levels[i] > 0.55;
      pin.show = show;
      if (!show) continue;
      const a = atlas.anchors[i];
      project(a[0], a[1], a[2], point);
      pin.x = point.x - box.left; pin.y = point.y - box.top;
      // Between the two panels, never under them.
      if (!narrow) pin.x = Math.max(box.width > 1100 ? 400 : 380, Math.min(pin.x, box.width - 400 - pin.w));
      else pin.x = Math.max(9, Math.min(pin.x, box.width - pin.w)); // on a phone whole on the screen
    }
    let switched = 0;
    for (let k = 0; k < names.length; k++) switched += atlasState.cables[k];
    for (let k = 0; k < names.length; k++) {
      const name = names[k];
      // With many cables on, their names would bury the picture: the list has them.
      name.show = !narrow && (switched <= 5 || atlas.cableDim(k) > 0.6) && atlasState.cables[k] === 1 && atlas.cableLevel(k) > 0.5;
      if (!name.show) continue;
      const m = atlas.middles[k];
      project(m.x, m.y, m.z, point);
      name.x = point.x - box.left; name.y = point.y - box.top;
    }
    for (let k = 0; k < signs.length; k++) {
      const sign = signs[k];
      sign.show = !!crossing;
      if (!crossing) continue;
      if (!k && sign.span.textContent !== crossing.text) { sign.span.textContent = crossing.text; sign.w = 0; }
      const [x, y, z] = k ? toScene([k === 1 ? -1.05 : 1.05, crossing.look[1] > 1 ? 0.2 : 0.95, 0]) : crossingPoint(picked.n);
      project(x, y, z, point);
      // The name of the crossing stands just above it, so the lines stay in sight.
      sign.x = point.x - box.left; sign.y = point.y - box.top - (k ? 0 : 20);
    }
    // Names never sit on top of one another: each moves down past those above it.
    order.sort(byHeight);
    for (let i = 0; i < order.length; i++) {
      const p = order[i];
      const node = p.b || p.span;
      if (node.hidden === p.show) node.hidden = !p.show;
      if (!p.show) continue;
      if (!p.w) p.w = node.offsetWidth;
      // A name hangs from its left edge. Moving down can run into another one, so look again.
      for (let again = true; again;) {
        again = false;
        for (let j = 0; j < i; j++) {
          const q = order[j];
          const a = p.x + p.left, b = q.x + q.left;
          if (q.show && b < a + p.w && a < b + q.w && Math.abs(p.y - q.y) < 29.5) { p.y = q.y + 30; again = true; }
        }
      }
      const x = Math.round(p.x), y = Math.round(p.y);
      const at = `translate(${x}px, ${y}px)`;
      if (at !== p.was) { node.style.transform = at; p.was = at; }
    }
    for (let i = 0; i < pins.length; i++) {
      const on = i === selected ? 'true' : 'false';
      if (pins[i].b.dataset.on !== on) pins[i].b.dataset.on = on;
    }
  }

  return {
    select, close, frame, setDepth,
    open(id) { select(INDEX[id]); },
    get current() { return selected; },
    get story() { return story; },
    hide() { if (!state.webgl) return; labels.hidden = true; },
  };
}
