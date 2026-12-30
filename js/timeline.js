// How the map grew, from Gage to 2191: one cloud of points that changes shape and grows denser.
// The densities are not to scale.
import { TIMELINE } from './data/timeline.js';
import { MAPPED } from './data/facts.js';
import { PALETTE } from './config.js';
import { surfacePoint } from './brain-data.js';
import { fromLeft } from './anatomy.js';
import { el, cites, tag } from './cite.js';
import { canvas2d, drawGlow, noise3, rng } from './util.js';
import { state, emit } from './state.js';

const MAX = 12000;
// Where on the side view of the brain a story happened: [x, y, radius].
const MARKS = { 0: [-0.6, -0.15, 0.3], 1: [-0.55, 0.16, 0.17], 3: [-0.08, 0.3, 0.2] };

// The body of the worm: its middle line and half its thickness along it, u from tail (-1) to head (1).
const WORM = 1.08;
const wormMiddle = (u) => Math.sin(u * 3.4) * 0.24;
const wormWidth = (u) => 0.15 * (u > 0 ? Math.sqrt(Math.max(0, 1 - u ** 4)) : Math.max(0, 1 - u ** 2) ** 0.75);

// Threads join near neighbours among the first NEAR points; each year of the list has more of them.
const NEAR = 1600;
const threadCount = (year) => Math.round(40 + 2400 * (year / (TIMELINE.length - 1)) ** 1.5);
function weave(points, count, wanted, rand) {
  const ends = new Uint16Array(wanted * 2);
  const n = Math.min(count, NEAR);
  for (let e = 0; e < wanted; e++) {
    const a = Math.floor(rand() * n);
    let best = a, near = Infinity;
    for (let k = 0; k < 90; k++) {
      const b = Math.floor(rand() * n);
      const d = (points[a * 3] - points[b * 3]) ** 2 + (points[a * 3 + 1] - points[b * 3 + 1]) ** 2 + (points[a * 3 + 2] - points[b * 3 + 2]) ** 2;
      if (d < near && d > 1e-6) { near = d; best = b; }
    }
    ends[e * 2] = a; ends[e * 2 + 1] = best;
  }
  return ends;
}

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
    const [right, down, near] = fromLeft([x, y + 0.06, z]); // the forehead to the left, as in the atlas
    return [right / 1.6, down / 1.5, near / 1.6];
  },
  // C. elegans, head to the right: a ring of nerves around the throat, a cord along the belly,
  // a thinner one along the back and a small knot in the tail. i runs over its 302 neurons.
  worm(rand, i) {
    const j = () => (rand() - 0.5) * 0.022;
    let u, v;
    if (i < 90) { // the nerve ring
      const a = i / 90 * Math.PI * 2;
      u = 0.66 + Math.cos(a) * 0.035; v = Math.sin(a) * 0.72;
    } else if (i < 180) { u = 0.5 + rand() * 0.34; v = (rand() - 0.5) * 1.3; } // ganglia of the head
    else if (i < 260) { u = 0.46 - (i - 180) / 80 * 1.2; v = 0.6; } // the belly is down
    else if (i < 285) { u = 0.44 - (i - 260) / 25 * 1.15; v = -0.6; }
    else { u = -0.74 - rand() * 0.12; v = (rand() - 0.5) * 0.9; }
    return [u * WORM + j(), wormMiddle(u) + v * wormWidth(u) + j(), j()];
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
  const from = new Float32Array(MAX * 3), now = new Float32Array(MAX * 3), shade = new Uint8Array(MAX), patch = new Uint8Array(MAX);
  let current = -1, points = 0, shown = 0, turn = 0, moving = true, drawn = '', threads = new Uint16Array(0), worm = 0;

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
      // Colour in patches, for the tall cinema: neighbours share one, so no area mixes to white.
      patch[p] = Math.floor((noise3(q[0] * 2.6 + 7, q[1] * 2.6, q[2] * 2.6) + 1) * 4.5) % PALETTE.length;
      const mark = MARKS[i];
      shade[p] = mark && Math.hypot(q[0] - mark[0], q[1] - mark[1]) < mark[2] ? PALETTE.length : Math.floor(rand() * PALETTE.length);
    }
    threads = weave(from, points, threadCount(i), rng(500 + i));
    if (state.reduced) { now.set(from); shown = points; worm = e.shape === 'worm' ? 1 : 0; }
    moving = true;
    emit('era', i);
  }
  $('#era-back').addEventListener('click', () => select(current - 1));
  $('#era-next').addEventListener('click', () => select(current + 1));
  select(0);
  // Start as a cloud of nothing in particular, and gather on first sight.
  const scatter = rng(3);
  for (let i = 0; i < MAX * 3; i++) now[i] = (scatter() - 0.5) * 4;

  const view = canvas2d($('#map-cloud'), ({ ctx, w, h, sizes }, dt) => {
    const wide = w > 860;
    // The cinema on a tall screen: the brain is seen from above and fills the frame.
    const tall = state.kino && h > w * 1.2;
    const cx = w * (wide && !state.kino ? 0.64 : 0.5), cy = h * (tall ? 0.43 : state.kino ? 0.45 : wide ? 0.42 : 0.25);
    const scale = tall ? Math.min(w * 0.64, h * 0.34) : wide ? Math.min(w * 0.27, h * 0.36) : Math.min(w * 0.43, h * 0.2);
    const k = state.reduced ? 1 : 1 - Math.exp(-3 * dt);
    shown += (points - shown) * k;
    if (!state.reduced) turn += dt * 0.35;
    const a = Math.sin(turn) * 0.5, cos = Math.cos(a), sin = Math.sin(a);
    const n = Math.min(MAX, Math.round(shown));
    // Without motion nothing changes until another year or another size: leave the picture be.
    const still = `${current} ${sizes} ${tall}`;
    if (state.reduced && !moving && drawn === still) return;
    drawn = still;
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';
    if (moving) {
      let far = 0;
      for (let i = 0; i < MAX * 3; i++) { const d = from[i] - now[i]; now[i] += d * k; if (Math.abs(d) > far) far = Math.abs(d); }
      moving = far > 0.002;
    }
    // Flat screen place of point i, and how near it is. Tall: front at the top, the sides left and right.
    const top = TIMELINE[current].shape === 'human';
    const depthOf = tall
      ? (i) => 1 - (now[i * 3 + 1] * cos + now[i * 3 + 2] * sin) * 0.12
      : (i) => 1 + (now[i * 3 + 2] * cos - now[i * 3] * sin) * 0.22;
    const px = tall
      ? (i) => cx + ((top ? now[i * 3 + 2] : -now[i * 3 + 1]) * cos + (top ? now[i * 3 + 1] : now[i * 3 + 2]) * sin * 0.5) * scale * depthOf(i)
      : (i) => cx + (now[i * 3] * cos + now[i * 3 + 2] * sin) * scale * depthOf(i);
    const py = tall ? (i) => cy + now[i * 3] * scale * depthOf(i) : (i) => cy + now[i * 3 + 1] * scale * depthOf(i);
    if (tall) {
      // Coloured light behind it, so that it does not hang in an empty screen.
      for (const [c, x, y, r] of [[0, -0.3, -0.35, 1.1], [1, 0.3, 0.3, 1.15], [2, 0, 0.05, 0.8]]) {
        ctx.globalAlpha = 0.2;
        drawGlow(ctx, PALETTE[c], cx + x * scale, cy + y * scale, scale * r);
      }
    }
    // The body of the worm fades in around its neurons.
    worm += ((TIMELINE[current].shape === 'worm' ? 1 : 0) - worm) * k;
    if (worm > 0.02) {
      ctx.save();
      if (tall) { ctx.translate(cx, cy); ctx.rotate(Math.PI / 2); ctx.translate(-cx, -cy); }
      drawBody(ctx, cx, cy, scale, cos, worm);
      ctx.restore();
    }
    // Threads between the points, more of them with every year.
    ctx.lineWidth = 1;
    ctx.globalAlpha = threads.length < 700 ? 0.6 : 0.3;
    for (let half = 0; half < 2; half++) {
      ctx.strokeStyle = PALETTE[half ? 3 : 1];
      ctx.beginPath();
      for (let e = half * 2; e < threads.length; e += 4) {
        const a = threads[e], b = threads[e + 1];
        if (a >= n || b >= n) continue;
        ctx.moveTo(px(a), py(a));
        ctx.lineTo(px(b), py(b));
      }
      ctx.stroke();
    }
    const big = (n < 600 ? 3.6 : n < 3000 ? 2.4 : 1.6) * (tall ? 1.5 : 1);
    // Painted over one another instead of added up: the colours stay colours.
    if (tall) ctx.globalCompositeOperation = 'source-over';
    for (let c = 0; c <= PALETTE.length; c++) {
      ctx.fillStyle = c < PALETTE.length ? PALETTE[c] : '#ffffff';
      ctx.globalAlpha = c < PALETTE.length ? 0.78 : 1;
      const colours = tall ? patch : shade;
      for (let i = 0; i < n; i++) {
        if (colours[i] !== c) continue;
        const size = big * depthOf(i) * (c === PALETTE.length ? 1.6 : 1);
        ctx.fillRect(px(i) - size / 2, py(i) - size / 2, size, size);
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  });

  // Its outline and the throat with the two bulbs, turning with the neurons.
  function drawBody(ctx, cx, cy, scale, cos, alpha) {
    const X = (u) => cx + u * WORM * cos * scale, Y = (u, v) => cy + (wormMiddle(u) + v * wormWidth(u)) * scale;
    ctx.globalAlpha = 0.75 * alpha;
    ctx.strokeStyle = PALETTE[1];
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let s = 0; s <= 80; s++) ctx[s ? 'lineTo' : 'moveTo'](X(s / 40 - 1), Y(s / 40 - 1, -1.45));
    for (let s = 80; s >= 0; s--) ctx.lineTo(X(s / 40 - 1), Y(s / 40 - 1, 1.45));
    ctx.closePath();
    ctx.stroke();
    ctx.globalAlpha = 0.08 * alpha;
    ctx.fillStyle = PALETTE[1];
    ctx.fill();
    ctx.globalAlpha = 0.5 * alpha;
    for (const [u, r] of [[0.8, 0.5], [0.55, 0.75]]) {
      ctx.beginPath();
      ctx.ellipse(X(u), Y(u, 0), 0.075 * WORM * scale * Math.abs(cos), r * wormWidth(u) * scale, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    // The two nerve cords.
    for (const [v, from] of [[0.6, -0.74], [-0.6, -0.71]]) {
      ctx.beginPath();
      for (let s = 0; s <= 40; s++) { const u = from + (0.62 - from) * s / 40; ctx[s ? 'lineTo' : 'moveTo'](X(u), Y(u, v)); }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  return { select, frame: view.frame, get current() { return current; }, get points() { return points; }, get threads() { return threads.length / 2; } };
}
