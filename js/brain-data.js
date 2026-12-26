// Procedural brain: surface cloud, neuron graph, and the other shapes the cloud morphs into.
// Pure data, no DOM and no Three.js, so it can be checked in Node.
import { rng, noise3 } from './util.js';
import { WAVE_SPEED } from './config.js';

export const REGION_IDS = ['spomin', 'sanje', 'strah', 'jezik', 'gibanje'];

// Unit axes: x left/right, y up, z front.
const CENTRES = {
  spomin: [[0.45, -0.22, -0.1], [-0.45, -0.22, -0.1], 0.46],
  sanje: [[0.4, 0.38, -1.05], [-0.4, 0.38, -1.05], 0.68],
  strah: [[0.39, -0.17, 0.3], [-0.39, -0.17, 0.3], 0.5],
  jezik: [[-1.0, -0.08, 0.35], [-1.0, -0.08, 0.35], 0.62],
  gibanje: [[0.55, 0.85, 0.05], [-0.55, 0.85, 0.05], 0.55],
};

export function regionAt(x, y, z) {
  let best = -1, bestScore = 1;
  REGION_IDS.forEach((id, i) => {
    const [a, b, r] = CENTRES[id];
    for (const c of [a, b]) {
      const score = Math.hypot(x - c[0], y - c[1], z - c[2]) / r;
      if (score < bestScore) { bestScore = score; best = i; }
    }
  });
  return best;
}

export function regionCentre(i) {
  const [a, b] = CENTRES[REGION_IDS[i]];
  return a[0] <= b[0] ? a : b; // the left one faces the default camera
}

// One point on a cerebral hemisphere; returns null inside a fold (sulcus).
function cortex(rand, depth) {
  const u = rand() * 2 - 1, a = rand() * Math.PI * 2, s = Math.sqrt(1 - u * u);
  let dx = s * Math.cos(a), dy = u, dz = s * Math.sin(a);
  const side = rand() < 0.5 ? -1 : 1;
  dx = Math.abs(dx);
  // Winding grooves: the zero crossings of warped noise.
  const w = noise3(dx * 2.1 + 9, dy * 2.1, dz * 2.1) * 0.9;
  const fold = Math.abs(noise3(dx * 3.6 + w + side * 5, dy * 3.6 + w, dz * 3.6 - w));
  if (fold < 0.085 && rand() < 0.94) return null;
  const rim = fold < 0.15;
  if (!rim && rand() < 0.4) return null;
  const swell = 0.9 + Math.min(fold, 0.5) * 0.24;
  let x = dx * 0.92, y = dy * 0.98, z = dz * 1.52;
  if (y < 0) y *= 0.62;                               // flat underside
  if (z > 0) { x *= 1 - 0.16 * dz * dz; y *= 1 - 0.08 * dz; } // narrower forehead
  const temporal = Math.exp(-((dz - 0.22) ** 2) * 9 - ((dy + 0.55) ** 2) * 9);
  y -= temporal * 0.3; x *= 1 + temporal * 0.12;       // temporal lobe
  if (y < -0.2 && z < -0.55) y += (-0.55 - z) * 0.45;  // room for the cerebellum
  const k = swell * depth;
  return [side * (0.055 + x * k), y * k + 0.14, z * k, rim ? 1.65 : 0.16 + Math.min(fold, 0.5) * 0.45];
}

function cerebellum(rand, depth) {
  const u = rand() * 2 - 1, a = rand() * Math.PI * 2, s = Math.sqrt(1 - u * u);
  const side = rand() < 0.5 ? -1 : 1;
  const dx = Math.abs(s * Math.cos(a)), dy = u, dz = s * Math.sin(a);
  const stripe = Math.abs(Math.sin(dy * 17 + dx * 2));
  if (stripe < 0.35 && rand() < 0.85) return null;
  const k = depth * (0.93 + stripe * 0.08);
  return [side * (0.04 + dx * 0.68 * k), -0.62 + dy * 0.37 * k, -0.92 + dz * 0.56 * k, stripe < 0.6 ? 1.2 : 0.4];
}

function stem(rand) {
  const t = rand(), a = rand() * Math.PI * 2;
  const r = 0.25 - t * 0.12 + Math.exp(-((t - 0.22) ** 2) * 60) * 0.08;
  return [Math.cos(a) * r, -0.4 - t * 1.15, -0.28 - t * 0.28 + Math.sin(a) * r, 0.75];
}

export function surfacePoint(rand) {
  for (;;) {
    const pick = rand();
    const depth = rand() < 0.86 ? 1 : 0.45 + rand() * 0.5;
    const p = pick < 0.82 ? cortex(rand, depth) : pick < 0.94 ? cerebellum(rand, depth) : stem(rand);
    if (p) return [...p, depth];
  }
}

export function buildGraph(count, rand = rng(11)) {
  const nodes = [];
  while (nodes.length < count) {
    const [x, y, z] = surfacePoint(rand);
    if (nodes.every((n) => Math.hypot(n.x - x, n.y - y, n.z - z) > 0.11)) {
      nodes.push({ x, y, z, color: 0, region: regionAt(x, y, z), links: [], out: [] });
    }
  }
  nodes.forEach((n) => { n.color = Math.floor(rand() * 5); });
  const edges = [];
  const have = new Set();
  const dist = (i, j) => Math.hypot(nodes[i].x - nodes[j].x, nodes[i].y - nodes[j].y, nodes[i].z - nodes[j].z);
  const link = (i, j) => {
    const key = i < j ? `${i}:${j}` : `${j}:${i}`;
    if (i === j || have.has(key)) return;
    have.add(key);
    edges.push({ a: i, b: j, len: dist(i, j) });
    nodes[i].links.push(j);
    nodes[j].links.push(i);
  };
  nodes.forEach((_, i) => {
    nodes.map((__, j) => [dist(i, j), j]).sort((p, q) => p[0] - q[0]).slice(1, 4).forEach(([, j]) => link(i, j));
  });
  // Long association tracts.
  for (let k = 0; k < count * 0.09;) {
    const i = Math.floor(rand() * count), j = Math.floor(rand() * count);
    const d = dist(i, j);
    if (d > 0.7 && d < 1.6) { link(i, j); k++; }
  }
  // Join any islands so a wave can reach the whole brain.
  for (;;) {
    const seen = waveTimes(nodes, 0, Infinity, 'links');
    if (seen.every((t) => t >= 0)) break;
    let best = [Infinity];
    seen.forEach((t, i) => {
      if (t < 0) return;
      seen.forEach((u, j) => { if (u < 0 && dist(i, j) < best[0]) best = [dist(i, j), i, j]; });
    });
    link(best[1], best[2]);
  }
  orient(nodes, edges, link, dist, rand);
  return { nodes, edges };
}

// Chemical synapses are one-way: give every connection a direction (from edge.a to edge.b),
// spread evenly, then add the few connections needed so a signal from any neuron can reach all.
function orient(nodes, edges, link, dist, rand) {
  const give = (e) => {
    const a = nodes[e.a], b = nodes[e.b];
    const balance = (n) => n.out.length * 2 - n.links.length;
    if (balance(a) > balance(b) || (balance(a) === balance(b) && rand() < 0.5)) [e.a, e.b] = [e.b, e.a];
    nodes[e.a].out.push(e.b);
  };
  edges.forEach(give);
  // Neurons that cannot be reached from neuron 0, or cannot reach it, get one new connection each round.
  const reach = (next) => {
    const seen = new Set([0]);
    for (const i of seen) for (const j of next[i]) seen.add(j);
    return seen;
  };
  for (const forward of [true, false]) {
    for (;;) {
      const next = nodes.map((n) => (forward ? n.out : []));
      if (!forward) nodes.forEach((n, i) => n.out.forEach((j) => next[j].push(i)));
      const seen = reach(next);
      if (seen.size === nodes.length) break;
      let best = [Infinity];
      for (const i of seen) {
        nodes.forEach((_, j) => {
          if (!seen.has(j) && !nodes[i].links.includes(j) && dist(i, j) < best[0]) best = [dist(i, j), i, j];
        });
      }
      const [, inside, outside] = best;
      const from = forward ? inside : outside, to = forward ? outside : inside;
      link(from, to);
      nodes[from].out.push(to);
    }
  }
}

// Breadth-first wave, only in the direction of each connection: each hop is delayed by the length of the fibre it travels.
export function waveTimes(nodes, start, maxHops = Infinity, along = 'out') {
  const times = new Array(nodes.length).fill(-1);
  const hops = new Array(nodes.length).fill(0);
  times[start] = 0;
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head];
    if (hops[i] >= maxHops) continue;
    for (const j of nodes[i][along]) {
      if (times[j] >= 0) continue;
      const d = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].y - nodes[j].y, nodes[i].z - nodes[j].z);
      times[j] = times[i] + Math.max(WAVE_SPEED.minHop, d * WAVE_SPEED.secondsPerUnit);
      hops[j] = hops[i] + 1;
      queue.push(j);
    }
  }
  return times;
}

// ---- Morph targets: every cloud point has a home in each scene. ----
export const SYN_GAP = 0.42;

function synapseShape(rand) {
  const upper = rand() < 0.5;
  const a = rand() * Math.PI * 2;
  const t = rand();
  let r, y;
  if (t < 0.64) {                       // rounded head facing the gap
    const v = rand();
    r = 1.3 * Math.sqrt(v);
    y = SYN_GAP + Math.pow(r / 1.3, 4) * 0.55;
    if (rand() < 0.45) {                // back of the bulb
      const w = rand() * Math.PI * 0.5;
      r = 0.2 + 1.1 * Math.cos(w);
      y = SYN_GAP + 0.55 + Math.sin(w) * 0.95;
    }
  } else {                              // axon / dendrite fibre
    const s = rand();
    r = 0.2 + 0.08 * Math.sin(s * 14) + 0.25 * Math.exp(-s * 8);
    y = SYN_GAP + 1.4 + s * 3.2;
  }
  const n = 1 + noise3(Math.cos(a) * 3, y * 2, Math.sin(a) * 3) * 0.08;
  const bend = Math.max(0, y - 1.8);
  const x = Math.cos(a) * r * n + Math.sin(bend * 1.1) * 0.55 * (upper ? 1 : -1);
  return [x, upper ? y : -y, Math.sin(a) * r * n, upper ? 4 : 1];
}

function nebulaShape(rand) {
  const arm = Math.floor(rand() * 3), t = Math.pow(rand(), 0.7);
  const a = arm * 2.094 + t * 4.2 + (rand() - 0.5) * 0.7;
  const r = 0.4 + t * 4.6;
  return [Math.cos(a) * r, Math.sin(a) * r * 0.55 + (rand() - 0.5) * 0.5, -2.5 + Math.sin(a) * r * 0.35];
}

function fieldShape(rand) {
  const x = (rand() - 0.5) * 13, z = (rand() - 0.5) * 9 - 1.5;
  return [x, -2.1 + noise3(x * 0.6, 0, z * 0.6) * 0.55, z];
}

export function buildCloud(count, nodes, rand = rng(5)) {
  const out = {
    brain: new Float32Array(count * 3), syn: new Float32Array(count * 3), neb: new Float32Array(count * 3),
    field: new Float32Array(count * 3), wave: new Float32Array(count * 3),
    node: new Float32Array(count), region: new Float32Array(count), shade: new Float32Array(count),
    seed: new Float32Array(count), side: new Float32Array(count),
  };
  const cols = Math.ceil(Math.sqrt(count * 2.2)), rows = Math.ceil(count / cols);
  // Grid places in random order: at low quality only the first half of the points is drawn.
  const places = Array.from({ length: count }, (_, i) => i);
  const shuffle = rng(17);
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(shuffle() * (i + 1));
    [places[i], places[j]] = [places[j], places[i]];
  }
  for (let i = 0; i < count; i++) {
    const [x, y, z, light, depth] = surfacePoint(rand);
    let near = 0, best = Infinity;
    for (let j = 0; j < nodes.length; j++) {
      const n = nodes[j];
      const d = (n.x - x) ** 2 + (n.y - y) ** 2 + (n.z - z) ** 2;
      if (d < best) { best = d; near = j; }
    }
    out.brain.set([x, y, z], i * 3);
    const syn = synapseShape(rand);
    out.syn.set(syn.slice(0, 3), i * 3);
    out.side[i] = syn[3];
    out.neb.set(nebulaShape(rand), i * 3);
    out.field.set(fieldShape(rand), i * 3);
    const place = places[i];
    out.wave.set([((place % cols) / cols - 0.5) * 15, -1.5, (Math.floor(place / cols) / rows - 0.6) * 9], i * 3);
    out.node[i] = near;
    out.region[i] = regionAt(x, y, z);
    out.shade[i] = light * (depth < 1 ? 0.4 : 1);
    out.seed[i] = rand();
  }
  return out;
}
