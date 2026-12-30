// The visitor's own brain, grown from three test results: a 3D network drawn on a 2D canvas, so the
// same picture works on screen, in the saved PNG and without WebGL. Everything is built once;
// drawing a frame allocates nothing.
import { rng, noise3, clamp } from './util.js';

const PALETTES = {
  hitro: ['#3ee6ff', '#4d8bff', '#8ffbe0', '#e6fdff'],
  tipicno: ['#b67bff', '#ff4fd8', '#7a6bff', '#f1dcff'],
  pocasi: ['#ffd84d', '#ff9d42', '#ff6f61', '#fff3b8'],
  neutral: ['#cbbcff', '#ffb3ec', '#a9e8ff', '#f4efff'],
};
// Signals: how fast they travel, how long their tails are, how many of them.
const PACE = { hitro: [1.5, 7, 150], tipicno: [0.75, 5, 110], pocasi: [0.32, 4, 80], neutral: [0.6, 4, 90] };
// Neurons, their size, neighbours each one reaches for.
const DENSITY = { vec: [1700, 0.72, 3], tipicno: [850, 1.1, 3], manj: [330, 2.15, 3], neutral: [640, 1.3, 2] };
export const GROWTH = [0.14, 0.64, 0.83, 1]; // how much has grown after 0, 1, 2 and 3 tests

const PITCH = 1.22; // seen from above and a little from behind

/** Build the network. `traits` comes from mind-score.js. */
export function buildPortrait(traits, seed) {
  const rand = rng(seed);
  const palette = PALETTES[traits.speed || 'neutral'];
  const [count, size, reach] = DENSITY[traits.density && traits.density !== 'brez' ? traits.density : 'neutral'];
  const off = [rand() * 40, rand() * 40, rand() * 40];
  const wide = 0.94 + rand() * 0.12, long = 0.94 + rand() * 0.12;
  const fold = (x, y, z) => noise3(x * 3.1 + off[0], y * 3.1 + off[1], z * 3.1 + off[2]);

  /**
   * A point of one hemisphere from a direction: round and folded outside, a flat wall towards the
   * middle, so that the two halves lie against each other with one narrow furrow between them.
   */
  function surface(side, dx, dy, dz, depth) {
    const out = dx * side > 0;
    // How far from the hemisphere's own axis, sideways: outwards as it goes, inwards up to the wall.
    const sideways = out ? dx * 0.66 * wide : -side * 0.35 * Math.min(1, Math.abs(dx) * 1.8) ** 0.6;
    const taper = 1 - 0.14 * Math.max(0, -dz); // the forehead a little narrower
    const r = depth * (1 + 0.075 * noise3(dx * 2.4 + off[1], dy * 2.4 + off[2], dz * 2.4 + side * 7));
    return [side * 0.41 + sideways * (out ? r * taper : 1), dy * (dy > 0 ? 0.7 : 0.45) * r, dz * 1.18 * long * r];
  }
  const direction = () => {
    const u = rand() * 2 - 1, a = rand() * Math.PI * 2, s = Math.sqrt(1 - u * u);
    return [Math.cos(a) * s, u, Math.sin(a) * s];
  };

  // ---- Neurons: on the folds, thinned out in the furrows ----
  const pos = new Float32Array(count * 3), colour = new Uint8Array(count), big = new Float32Array(count),
    born = new Float32Array(count), phase = new Float32Array(count), sideOf = new Int8Array(count);
  for (let i = 0; i < count; i++) {
    const side = i % 2 ? 1 : -1;
    let p;
    for (let tries = 0; ; tries++) {
      const [dx, dy, dz] = direction();
      p = surface(side, dx, dy, dz, rand() < 0.82 ? 0.93 + rand() * 0.08 : 0.35 + rand() * 0.55);
      if (tries > 7 || Math.abs(fold(...p)) > 0.13) break;
    }
    pos.set(p, i * 3);
    sideOf[i] = side;
    // Colour in patches, so lobes can be told apart.
    const patch = noise3(p[0] * 1.6 + off[2], p[1] * 1.6, p[2] * 1.6 + off[0]);
    colour[i] = rand() < 0.07 ? 3 : patch > 0.14 ? 1 : patch < -0.16 ? 2 : 0;
    big[i] = size * (rand() > 0.965 ? 2.4 : 0.65 + rand() * 0.7);
    born[i] = clamp(Math.hypot(p[0] * 0.55, p[1] + 0.5, p[2] * 0.55) / 1.25 + (rand() - 0.5) * 0.12, 0, 0.98);
    phase[i] = rand() * 6.28;
  }

  // ---- Connections to the nearest neighbours of the same half ----
  const ends = [];
  const seen = new Set();
  const near = new Int32Array(reach), far = new Float64Array(reach);
  for (let i = 0; i < count; i++) {
    near.fill(-1); far.fill(Infinity);
    for (let j = i % 2; j < count; j += 2) {
      if (j === i) continue;
      const d = (pos[i * 3] - pos[j * 3]) ** 2 + (pos[i * 3 + 1] - pos[j * 3 + 1]) ** 2 + (pos[i * 3 + 2] - pos[j * 3 + 2]) ** 2;
      if (d >= far[reach - 1]) continue;
      let k = reach - 1;
      while (k && far[k - 1] > d) { far[k] = far[k - 1]; near[k] = near[k - 1]; k--; }
      far[k] = d; near[k] = j;
    }
    for (const j of near) {
      const key = i < j ? i * count + j : j * count + i;
      if (j < 0 || seen.has(key)) continue;
      seen.add(key);
      ends.push(i, j);
    }
  }
  const edges = Uint16Array.from(ends);
  // Grouped by colour, so each colour is one path.
  const edgeGroups = palette.map((_, c) => {
    const list = [];
    for (let e = 0; e < edges.length; e += 2) if (colour[edges[e]] === c) list.push(e);
    return Uint32Array.from(list);
  });

  // ---- Folds: lines that follow the furrows and give the shape of a brain ----
  const folds = [];
  for (let n = 0; n < 170; n++) {
    const side = n % 2 ? 1 : -1;
    let [dx, dy, dz] = direction();
    if (dy < -0.35) dy = -dy;
    const line = [];
    let heading = rand() * 6.28;
    for (let s = 0; s < 16; s++) {
      const p = surface(side, dx, dy, dz, 1);
      line.push(...p);
      heading += fold(...p) * 1.5;
      // Two directions along the surface.
      const l = Math.hypot(dx, dz) || 1;
      const ux = -dz / l, uz = dx / l;
      const vx = dy * uz, vy = dz * ux - dx * uz, vz = -dy * ux;
      const c = Math.cos(heading) * 0.085, w = Math.sin(heading) * 0.085;
      dx += ux * c + vx * w; dy += vy * w; dz += uz * c + vz * w;
      const len = Math.hypot(dx, dy, dz);
      dx /= len; dy /= len; dz /= len;
    }
    folds.push({ points: Float32Array.from(line), colour: n % 7 === 0 ? 1 : 0, born: clamp(Math.hypot(line[0] * 0.5, line[1] + 0.4, line[2] * 0.5) / 1.2, 0, 0.9) });
  }

  // ---- Bridges between the halves: the look of the third test ----
  const bridges = [];
  const bend = (from, to, shape, colourIndex, width) => {
    const N = 44, points = new Float32Array(N * 3);
    for (let s = 0; s < N; s++) {
      const t = s / (N - 1);
      const p = shape(t);
      for (let k = 0; k < 3; k++) points[s * 3 + k] = from[k] + (to[k] - from[k]) * t + p[k];
    }
    bridges.push({ points, colour: colourIndex, width, born: 0.45 + rand() * 0.25 });
  };
  const kind = traits.bridge || 'neutral';
  const inside = (side, y, z) => [side * (0.22 + rand() * 0.24), y, z];
  if (kind === 'hitro') {
    // Straight bundles, like beams.
    for (let b = 0; b < 7; b++) {
      const z = -0.72 + b * 0.24, y = 0.34 + Math.sin(b / 6 * Math.PI) * 0.26;
      for (let n = 0; n < 7; n++) {
        const dz = (rand() - 0.5) * 0.07, dy = (rand() - 0.5) * 0.09;
        const reachOut = 0.58 + rand() * 0.34;
        bend([-reachOut, y + dy, z + dz], [reachOut, y + dy, z + dz], () => [0, 0, 0], b % 3, n ? 0.8 : 2);
      }
    }
  } else if (kind === 'tipicno') {
    // Arcs that cross one another.
    for (let b = 0; b < 30; b++) {
      const z1 = -0.85 + rand() * 1.7, z2 = -z1 * (0.5 + rand() * 0.6) + (rand() - 0.5) * 0.3;
      const h = 0.2 + rand() * 0.5, lean = (rand() - 0.5) * 0.45;
      bend(inside(-1, 0.3, z1), inside(1, 0.3, z2), (t) => [0, Math.sin(t * Math.PI) * h, Math.sin(t * Math.PI * 2) * lean], b % 3, b % 5 ? 0.9 : 2.2);
    }
  } else if (kind === 'pocasi') {
    // Wide spirals.
    for (let b = 0; b < 9; b++) {
      const z = -0.75 + b * 0.19, turns = 1.5 + rand() * 1.5, radius = 0.24 + rand() * 0.26, turn = rand() * 6.28;
      for (let n = 0; n < 2; n++) {
        bend(inside(-1, 0.42, z), inside(1, 0.42, -z * 0.35), (t) => {
          const r = Math.sin(t * Math.PI) * radius, a = turn + n * Math.PI + t * turns * Math.PI * 2;
          return [Math.sin(a) * r * 0.35, Math.cos(a) * r + Math.sin(t * Math.PI) * 0.25, Math.sin(a) * r];
        }, (b + n) % 3, n ? 0.9 : 1.9);
      }
    }
  } else {
    for (let b = 0; b < 16; b++) {
      const z = -0.7 + b * 0.093 + (rand() - 0.5) * 0.08;
      bend(inside(-1, 0.28, z), inside(1, 0.28, z), (t) => [0, Math.sin(t * Math.PI) * (0.2 + (b % 3) * 0.08), 0], b % 3, 0.8);
    }
  }
  // The stem going down from the middle.
  for (let n = 0; n < 16; n++) {
    const a = n / 16 * Math.PI * 2;
    bend([Math.cos(a) * 0.3, 0.05, 0.15 + Math.sin(a) * 0.25], [Math.cos(a + 0.8) * 0.07, -1.05, 0.45 + Math.sin(a + 0.8) * 0.07], (t) => [0, 0, Math.sin(t * Math.PI) * 0.12], n % 2 ? 0 : 1, 1);
    bridges.at(-1).born = 0.02;
  }

  const [pace, tail, many] = PACE[traits.speed || 'neutral'];
  const pulses = Array.from({ length: many }, (_, i) => ({
    // Every third one runs across a bridge.
    bridge: i % 3 === 0 ? Math.floor(rand() * bridges.length) : -1,
    edge: Math.floor(rand() * (edges.length / 2)) * 2,
    offset: rand(), rate: 0.7 + rand() * 0.6,
  }));
  return {
    seed, traits, palette, count, pos, colour, big, born, phase, edges, edgeGroups, folds, bridges, pulses, pace, tail,
    // Where everything lands on screen this frame.
    sx: new Float32Array(count), sy: new Float32Array(count), sz: new Float32Array(count),
    stars: Array.from({ length: 90 }, () => [rand(), rand(), 0.4 + rand() * rand() * 2.2, Math.floor(rand() * 4)]),
  };
}

const sprites = new Map();
function dot(colour) {
  let s = sprites.get(colour);
  if (!s) {
    s = document.createElement('canvas');
    s.width = s.height = 48;
    const g = s.getContext('2d'), grad = g.createRadialGradient(24, 24, 0, 24, 24, 24);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.16, colour);
    grad.addColorStop(0.42, `${colour}55`);
    grad.addColorStop(1, `${colour}00`);
    g.fillStyle = grad;
    g.fillRect(0, 0, 48, 48);
    sprites.set(colour, s);
  }
  return s;
}
const glowAt = (ctx, colour, x, y, r) => ctx.drawImage(dot(colour), x - r, y - r, r * 2, r * 2);

// The camera of the frame being drawn (module-level, so projecting makes no objects).
let cx = 0, cy = 0, unit = 1, cosYaw = 1, sinYaw = 0, px = 0, py = 0, pz = 0;
const cosP = Math.cos(PITCH), sinP = Math.sin(PITCH);
function project(x, y, z) {
  const rx = x * cosYaw + z * sinYaw, rz = z * cosYaw - x * sinYaw;
  pz = y * sinP + rz * cosP;
  const k = unit * (1 + pz * 0.13);
  px = cx + rx * k;
  py = cy - (y * cosP - rz * sinP) * k;
}

function strokeLine(ctx, points, upto) {
  ctx.beginPath();
  for (let s = 0; s < upto; s++) {
    project(points[s * 3], points[s * 3 + 1], points[s * 3 + 2]);
    if (s) ctx.lineTo(px, py); else ctx.moveTo(px, py);
  }
}

/**
 * Draw the brain into the box [0, w] × [0, h] around (x, y).
 * `grown` 0..1, `time` in seconds, `yaw` in radians. The canvas is not cleared.
 */
export function drawPortrait(ctx, m, { x, y, w, h, grown, time, yaw }) {
  cx = x; cy = y;
  // Before the first test the brain sleeps: it breathes, slowly.
  const asleep = !m.traits.done && grown <= GROWTH[0];
  const breath = asleep ? Math.sin(time * 1.15) : 0;
  unit = Math.min(w / 2.4, h / 2.82) * (1 + breath * 0.028);
  cosYaw = Math.cos(yaw); sinYaw = Math.sin(yaw);
  const k = unit / 250; // line and dot sizes follow the size of the picture
  const g = grown * 1.08;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // A soft light in the colour of the core.
  ctx.globalAlpha = 0.2;
  glowAt(ctx, m.palette[0], cx, cy, unit * (0.5 + 0.68 * grown));
  ctx.globalAlpha = 0.13;
  project(-0.45, 0, 0); glowAt(ctx, m.palette[1], px, py, unit * 0.68 * grown);
  project(0.45, 0, 0); glowAt(ctx, m.palette[2], px, py, unit * 0.68 * grown);

  // Folds: faint where nothing has grown yet, so the shape to come can be guessed; on the sleeping
  // brain they glow and fade with its breath.
  for (let i = 0; i < m.folds.length; i++) {
    const f = m.folds[i];
    const a = clamp((g - f.born) * 3, 0, 1);
    ctx.strokeStyle = m.palette[f.colour];
    strokeLine(ctx, f.points, f.points.length / 3);
    const dream = asleep ? 1 + breath * 0.3 : 0;
    ctx.globalAlpha = 0.05 + 0.07 * a + 0.015 * dream; ctx.lineWidth = 6 * k; ctx.stroke();
    ctx.globalAlpha = 0.07 + 0.34 * a + 0.085 * dream; ctx.lineWidth = 1.2 * k; ctx.stroke();
  }

  // Neurons to the screen.
  const { count, pos, sx, sy, sz, born } = m;
  for (let i = 0; i < count; i++) {
    project(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
    sx[i] = px; sy[i] = py; sz[i] = pz;
  }
  const thin = m.count > 1200 ? 0.6 : 1;
  ctx.lineWidth = Math.max(0.6, (m.count < 500 ? 1.5 : 1) * k);
  for (let c = 0; c < m.palette.length; c++) {
    const list = m.edgeGroups[c];
    ctx.strokeStyle = m.palette[c];
    ctx.globalAlpha = 0.36 * thin;
    ctx.beginPath();
    for (let n = 0; n < list.length; n++) {
      const a = m.edges[list[n]], b = m.edges[list[n] + 1];
      if (born[a] >= g || born[b] >= g) continue;
      ctx.moveTo(sx[a], sy[a]);
      ctx.lineTo(sx[b], sy[b]);
    }
    ctx.stroke();
  }

  for (let i = 0; i < count; i++) {
    const age = (g - born[i]) * 9;
    if (age <= 0) continue;
    // A new neuron flashes into place, then breathes softly.
    const fresh = age < 1 ? 2.2 - age * 1.2 : 1;
    const twinkle = 0.86 + 0.14 * Math.sin(time * 1.7 + m.phase[i]);
    ctx.globalAlpha = clamp(0.62 + sz[i] * 0.3, 0.25, 1) * Math.min(1, age) * twinkle * (m.count > 1200 ? 0.8 : 1);
    glowAt(ctx, m.palette[m.colour[i]], sx[i], sy[i], 6.2 * m.big[i] * fresh * k * (1 + sz[i] * 0.16));
  }

  // Asleep: where the neurons will grow there are seeds, a few of them stirring in turn.
  if (asleep) {
    for (let i = 0; i < count; i += 2) {
      const stir = Math.max(0, Math.sin(time * 0.7 + m.phase[i] * 3)) ** 8;
      ctx.globalAlpha = 0.2 + 0.1 * breath + stir * 0.7;
      glowAt(ctx, m.palette[m.colour[i]], sx[i], sy[i], (3.4 + stir * 9) * k * (1 + sz[i] * 0.16));
    }
    // Soft rings leave the core with every breath, and small lights rise from it like dreams.
    project(0, -0.1, 0.2);
    for (let i = 0; i < 2; i++) {
      const u = (time * 0.183 + i / 2) % 1;
      ctx.strokeStyle = m.palette[i + 1];
      ctx.globalAlpha = 0.3 * Math.sin(u * Math.PI);
      ctx.lineWidth = 1.4 * k;
      ctx.beginPath();
      ctx.ellipse(px, py, unit * (0.1 + u * 0.75), unit * (0.1 + u * 0.82), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (let i = 0; i < 14; i++) {
      const u = (time * 0.07 + i * 0.618) % 1;
      ctx.globalAlpha = 0.75 * Math.sin(u * Math.PI);
      glowAt(ctx, m.palette[i % 4], px + Math.sin(u * 5 + i * 2.4) * unit * (0.12 + u * 0.5), py - u * unit * 1.25, (5 + (i % 4) * 2) * k);
    }
  }

  // Bridges, drawn from one side to the other as they grow.
  for (let i = 0; i < m.bridges.length; i++) {
    const b = m.bridges[i];
    const a = clamp((g - b.born) * 3.2, 0, 1);
    if (a <= 0) continue;
    ctx.strokeStyle = m.palette[b.colour];
    strokeLine(ctx, b.points, Math.max(2, Math.round(a * b.points.length / 3)));
    ctx.globalAlpha = 0.11; ctx.lineWidth = b.width * 6 * k; ctx.stroke();
    ctx.globalAlpha = 0.56; ctx.lineWidth = Math.max(0.6, b.width * 1.25 * k); ctx.stroke();
  }

  // Signals.
  for (let i = 0; i < m.pulses.length; i++) {
    const p = m.pulses[i];
    const at = (p.offset + time * m.pace * p.rate) % 1;
    if (p.bridge >= 0) {
      const b = m.bridges[p.bridge];
      if (g < b.born + 0.3) continue;
      const last = b.points.length / 3 - 1;
      for (let t = m.tail - 1; t >= 0; t--) {
        const u = at - t * 0.024;
        if (u < 0) continue;
        const s = Math.min(last - 1, Math.floor(u * last)), f = u * last - s, j = s * 3;
        project(b.points[j] + (b.points[j + 3] - b.points[j]) * f, b.points[j + 1] + (b.points[j + 4] - b.points[j + 1]) * f, b.points[j + 2] + (b.points[j + 5] - b.points[j + 2]) * f);
        ctx.globalAlpha = 1 - t / m.tail;
        glowAt(ctx, m.palette[t ? b.colour : 3], px, py, (11 - t * 1.1) * k);
      }
    } else {
      const a = m.edges[p.edge], b = m.edges[p.edge + 1];
      if (born[a] >= g || born[b] >= g) continue;
      const u = (at * 2.5) % 1;
      ctx.globalAlpha = Math.sin(u * Math.PI);
      glowAt(ctx, m.palette[3], sx[a] + (sx[b] - sx[a]) * u, sy[a] + (sy[b] - sy[a]) * u, 9 * k);
    }
  }

  // The core: where the growth began.
  project(0, -0.1, 0.2);
  ctx.globalAlpha = 0.75;
  glowAt(ctx, m.palette[0], px, py, unit * (0.16 + 0.03 * Math.sin(time * 2)));
  ctx.restore();
}

/** Far lights behind the brain. */
export function drawStars(ctx, m, w, h, scale = 1) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < m.stars.length; i++) {
    const s = m.stars[i];
    ctx.globalAlpha = 0.25 + s[2] * 0.18;
    glowAt(ctx, m.palette[s[3]], s[0] * w, s[1] * h, s[2] * 3.2 * scale);
  }
  ctx.restore();
}
