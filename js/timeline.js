// How the map grew, from Gage to 2191: one cloud of points that changes shape and grows denser.
// The densities are not to scale.
import { TIMELINE } from './data/timeline.js';
import { MAPPED } from './data/facts.js';
import { PALETTE } from './config.js';
import { surfacePoint } from './brain-data.js';
import { el, cites, tag } from './cite.js';
import { canvas2d, rng } from './util.js';
import { state, emit } from './state.js';

const MAX = 12000;
// Where on the side view of the brain a story happened: [x, y, radius].
const MARKS = { 0: [0.6, -0.15, 0.3], 1: [0.55, 0.16, 0.17], 3: [0.08, 0.3, 0.2] };

const inBall = (rand) => {
  for (;;) {
    const x = rand() * 2 - 1, y = rand() * 2 - 1, z = rand() * 2 - 1;
    if (x * x + y * y + z * z <= 1) return [x, y, z];
  }
};
// Point clouds, roughly within -1..1.
const SHAPES = {
  human(rand) {
    const [x, y, z] = surfacePoint(rand);
    return [z / 1.6, -(y + 0.06) / 1.5, -x / 1.6]; // the forehead to the right, as in the atlas
  },
  worm(rand, i) {
    const t = i / 302, head = t < 0.6 ? Math.floor(rand() * 2) : 1;
    const s = head ? t : -0.95 + rand() * 0.16; // many cells crowd in the head
    const u = head ? t * 2 - 1 : s;
    return [u, Math.sin(u * 4.2) * 0.26 + (rand() - 0.5) * 0.09, (rand() - 0.5) * 0.09];
  },
  fly(rand) {
    const [x, y, z] = inBall(rand);
    const part = rand();
    if (part < 0.5) return [x * 0.42, y * 0.42, z * 0.3];
    const side = part < 0.75 ? -1 : 1, shell = Math.hypot(x, y, z) || 1;
    return [side * 0.72 + (x / shell) * 0.3, (y / shell) * 0.55, (z / shell) * 0.25];
  },
  cube(rand) {
    const p = [rand() * 1.3 - 0.65, rand() * 1.3 - 0.65, rand() * 1.3 - 0.65];
    if (rand() < 0.35) p[Math.floor(rand() * 3)] = rand() < 0.5 ? -0.65 : 0.65; // crisp faces
    return p;
  },
  mouse(rand) {
    const [x, y, z] = inBall(rand);
    const part = rand();
    if (part < 0.08) return [0.85 + x * 0.16, y * 0.13 + 0.05, z * 0.13 + (rand() < 0.5 ? -0.16 : 0.16)];
    if (part < 0.72) return [x * 0.6 + 0.18, y * 0.36, z * 0.52];
    return [x * 0.25 - 0.62, y * 0.3 + 0.08, z * 0.55];
  },
};

export function initTimeline(section) {
  const $ = (s) => section.querySelector(s);
  const years = $('#years'), card = $('#era'), count = $('#era-count');
  const from = new Float32Array(MAX * 3), now = new Float32Array(MAX * 3), shade = new Uint8Array(MAX);
  let current = -1, points = 0, shown = 0, turn = 0, moving = true, drawn = '';

  const buttons = TIMELINE.map((e, i) => {
    const b = el('button', e.fiction ? 'year fiction-year' : 'year', el('i', null), el('span', null, e.year));
    b.type = 'button';
    b.setAttribute('aria-label', `${e.year}, ${e.title}${e.fiction ? ' (zgodba 2191)' : ''}`);
    b.addEventListener('click', () => select(i));
    years.append(el('li', e.fiction ? 'z' : null, b));
    return b;
  });
  $('#mapped').append(MAPPED.t, ' ', cites(MAPPED.s));

  function select(i) {
    i = Math.max(0, Math.min(TIMELINE.length - 1, i));
    if (i === current) return;
    current = i;
    const e = TIMELINE[i];
    buttons.forEach((b, k) => b.setAttribute('aria-current', k === i ? 'step' : 'false'));
    const b = buttons[i].parentElement, row = years;
    row.scrollLeft = b.offsetLeft - row.clientWidth / 2 + b.offsetWidth / 2;
    card.className = e.fiction ? 'fiction' : 'real';
    card.replaceChildren(tag(e.fiction ? 'fiction' : 'real'), el('b', 'era-year', e.year), el('h3', null, e.title),
      el('p', null, e.t, ' ', e.s ? cites(e.s) : null));
    count.textContent = e.count ? `${e.count} (gostota točk ni v merilu)` : 'Gostota točk ni v merilu.';
    const rand = rng(100 + i), shape = SHAPES[e.shape];
    points = e.points;
    for (let p = 0; p < MAX; p++) {
      const q = shape(rand, p % (e.shape === 'worm' ? 302 : MAX));
      from.set(q, p * 3);
      const mark = MARKS[i];
      shade[p] = mark && Math.hypot(q[0] - mark[0], q[1] - mark[1]) < mark[2] ? PALETTE.length : Math.floor(rand() * PALETTE.length);
    }
    if (state.reduced) { now.set(from); shown = points; }
    moving = true;
    emit('era', i);
  }
  $('#era-back').addEventListener('click', () => select(current - 1));
  $('#era-next').addEventListener('click', () => select(current + 1));
  select(0);
  // Start as a cloud of nothing in particular, and gather on first sight.
  const scatter = rng(3);
  for (let i = 0; i < MAX * 3; i++) now[i] = (scatter() - 0.5) * 4;

  const view = canvas2d($('#map-cloud'), ({ ctx, w, h }, dt) => {
    const wide = w > 860;
    const cx = w * (wide ? 0.64 : 0.5), cy = h * (wide ? 0.42 : 0.25);
    const scale = wide ? Math.min(w * 0.27, h * 0.36) : Math.min(w * 0.43, h * 0.2);
    const k = state.reduced ? 1 : 1 - Math.exp(-3 * dt);
    shown += (points - shown) * k;
    if (!state.reduced) turn += dt * 0.35;
    const a = Math.sin(turn) * 0.5, cos = Math.cos(a), sin = Math.sin(a);
    const n = Math.min(MAX, Math.round(shown));
    // Without motion nothing changes until another year or another size: leave the picture be.
    const still = `${current} ${ctx.canvas.width} ${ctx.canvas.height}`;
    if (state.reduced && !moving && drawn === still) return;
    drawn = still;
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';
    if (moving) {
      let far = 0;
      for (let i = 0; i < MAX * 3; i++) { const d = from[i] - now[i]; now[i] += d * k; if (Math.abs(d) > far) far = Math.abs(d); }
      moving = far > 0.002;
    }
    const big = n < 600 ? 3.6 : n < 3000 ? 2.4 : 1.6;
    for (let c = 0; c <= PALETTE.length; c++) {
      ctx.fillStyle = c < PALETTE.length ? PALETTE[c] : '#ffffff';
      ctx.globalAlpha = c < PALETTE.length ? 0.78 : 1;
      for (let i = 0; i < n; i++) {
        if (shade[i] !== c) continue;
        const x = now[i * 3], z = now[i * 3 + 2];
        const depth = 1 + (z * cos - x * sin) * 0.22;
        const size = big * depth * (c === PALETTE.length ? 1.6 : 1);
        ctx.fillRect(cx + (x * cos + z * sin) * scale * depth - size / 2, cy + now[i * 3 + 1] * scale * depth - size / 2, size, size);
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  });

  return { select, frame: view.frame, get current() { return current; }, get points() { return points; } };
}
