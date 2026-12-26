// Where the 20 structures, the points outside the brain and the bends of the cables are.
// Pure data (no DOM, no Three.js), so it can be checked in Node.
import { STRUCTURES } from './data/atlas.js';
import { CONNECTIONS } from './data/connections.js';
import { surfacePoint, buildGraph, buildCloud } from './brain-data.js';
import { rng } from './util.js';

export const INDEX = Object.fromEntries(STRUCTURES.map((s, i) => [s.id, i]));

// All anatomical data (this file, brain-data.js, data/) is written with x = left(-) to right(+),
// y up, z front. Three.js is right-handed, so a face looking along +z has its right side at -x.
// This is the one place where anatomical coordinates become scene coordinates.
export const toScene = ([x, y, z]) => [-x, y, z];

/** A scene position as seen from the left side of the head: [to the right, down, towards the viewer]. */
export const fromLeft = (p) => { const [x, y, z] = toScene(p); return [-z, -y, x]; };

/** The living network and its point cloud (brain-data.js), placed in the scene. */
export function sceneBrain(neurons, points) {
  const graph = buildGraph(neurons);
  const cloud = buildCloud(points, graph.nodes); // found by nearness, so before anything moves
  for (const n of graph.nodes) [n.x, n.y, n.z] = toScene([n.x, n.y, n.z]);
  for (let i = 0; i < points; i++) cloud.brain.set(toScene(cloud.brain.subarray(i * 3, i * 3 + 3)), i * 3);
  return { graph, cloud };
}

export const COLORS = [
  '#ff6f61', '#3ee6ff', '#ffd84d', '#a86bff', '#ff4fd8', '#7dffb0', '#ff9d42', '#59a8ff', '#ff5a9e', '#c8ff5a',
  '#46f0d0', '#ffd84d', '#ff6f61', '#d68bff', '#3ee6ff', '#ff9d42', '#ff4fd8', '#7dffb0', '#f4efff', '#ff8fb3',
];

// Points outside the brain that signals start from or reach.
export const OUTSIDE = {
  mreznica: { name: 'mrežnica', at: [-0.34, -0.02, 1.86] },
  // The two halves of the left retina: the one by the nose and the one by the temple.
  nosna: { name: 'mrežnica ob nosu', at: [-0.36, -0.02, 1.86] },
  sencna: { name: 'mrežnica ob sencu', at: [-0.7, -0.02, 1.76] },
  uho: { name: 'uho', at: [-1.48, -0.24, -0.05] },
  nos: { name: 'nos', at: [-0.05, -0.55, 1.78] },
  koza: { name: 'koža', at: [-1.5, 0.62, 0.3] },
  hrbtenjaca: { name: 'hrbtenjača', at: [-0.34, -1.78, -0.62] },
  roka: { name: 'roka', at: [-1.05, -1.62, -0.05] },
  veke: { name: 'veke', at: [-0.5, -0.62, 1.82] },
  vrat: { name: 'vrat', at: [0.55, -1.62, 0.15] },
  vohalna: { name: 'vohalna skorja', at: [-0.2, -0.24, 0.66] },
};

// Written for the right side (x > 0); in a route they stand on the left unless they end with "*".
// hiazma: the optic chiasm, on the midline in front of the hypothalamus and before the thalamus.
// trakt: its outer edge, where the fibres that stay on their side pass.
// koleno: the lateral geniculate body, the part of the thalamus for sight.
// kriz: in the midbrain, where the way out of the cerebellum changes sides.
// kraka, medula: the front of the brain stem, and low in the medulla where the motor path crosses.
const BENDS = { fornix: [0.12, 0.5, -0.2], stria: [0.3, 0.36, -0.12], uncus: [0.78, -0.3, 0.46],
  hiazma: [0, -0.15, 0.62], trakt: [0.26, -0.15, 0.62], koleno: [0.42, 0.04, -0.08], kriz: [0, -0.22, -0.34],
  kraka: [0.24, -0.4, -0.2], medula: [0, -1.12, -0.5] };

// Which surface points belong to which lobe or strip: u left-right, v down-up, w back-front.
const AREAS = {
  celni: (u, v, w) => w > 0.14 && v > -0.18,
  temenski: (u, v, w) => w < -0.14 && w > -0.68 && v > 0.3,
  sencni: (u, v, w) => v < -0.04 && Math.abs(u) > 0.42 && w > -0.42 && w < 0.5,
  zatilni: (u, v, w) => w < -0.66 && v > -0.3,
  prefrontalna: (u, v, w) => w > 0.62 && v > -0.25,
  motoricna: (u, v, w) => w > 0.02 && w < 0.16 && v > 0.22,
  telesnocutna: (u, v, w) => w > -0.18 && w < -0.04 && v > 0.22,
  broca: (u, v, w) => u < -0.45 && Math.hypot(v + 0.06, w - 0.44) < 0.21,
  wernicke: (u, v, w) => u < -0.45 && Math.hypot(v - 0, w + 0.37) < 0.21,
  vidna: (u, v, w) => Math.abs(u) < 0.32 && w < -0.8 && Math.abs(v) < 0.3,
};

const onSphere = (rand) => {
  const u = rand() * 2 - 1, a = rand() * Math.PI * 2, s = Math.sqrt(1 - u * u);
  return [s * Math.cos(a), u, s * Math.sin(a)];
};
// Points on (mostly) the skin of an ellipsoid.
const blob = (c, r) => (rand, side) => {
  const d = onSphere(rand), k = rand() < 0.7 ? 1 : 0.4 + rand() * 0.6;
  return [(c[0] + d[0] * r[0] * k) * side, c[1] + d[1] * r[1] * k, c[2] + d[2] * r[2] * k];
};
// Points in a tube along a curve t -> [x, y, z].
const tube = (curve, radius) => (rand, side) => {
  const t = rand(), p = curve(t), d = onSphere(rand), r = radius(t);
  return [(p[0] + d[0] * r) * side, p[1] + d[1] * r, p[2] + d[2] * r];
};
const bezier = (a, b, c) => (t) => [0, 1, 2].map((k) => (1 - t) ** 2 * a[k] + 2 * t * (1 - t) * b[k] + t * t * c[k]);

const caudate = tube((t) => {
  const a = -0.6 + t * 4.2;
  return [0.2, 0.12 + Math.sin(a) * 0.22, 0.14 + Math.cos(a) * 0.34];
}, (t) => 0.06 - t * 0.035);
const putamen = blob([0.37, 0.08, 0.22], [0.07, 0.13, 0.24]);

// Deep structures have a shape of their own.
const SHAPES = {
  hipokampus: tube(bezier([0.42, -0.2, 0.26], [0.6, -0.28, -0.3], [0.24, 0.12, -0.42]), (t) => 0.085 - t * 0.04),
  amigdala: blob([0.4, -0.18, 0.36], [0.11, 0.09, 0.12]),
  talamus: blob([0.15, 0.14, -0.08], [0.13, 0.12, 0.23]),
  hipotalamus: blob([0.07, -0.09, 0.2], [0.06, 0.065, 0.08]),
  gangliji: (rand, side) => (rand() < 0.55 ? caudate : putamen)(rand, side),
  deblo: tube(bezier([0, -0.04, -0.2], [0, -0.55, -0.22], [0, -1.22, -0.52]), (t) => 0.2 - t * 0.1 + Math.exp(-((t - 0.32) ** 2) * 50) * 0.08),
  kalozum: (rand) => {
    const t = rand(), a = t * Math.PI, x = (rand() - 0.5) * 0.34;
    const thick = 0.035 + (rand() - 0.5) * 0.06;
    // An arch from the front (with its hook) to the back.
    return [x, 0.2 + Math.sin(a) * (0.27 + thick), Math.cos(a) * (0.66 + thick)];
  },
  slusna: blob([0.77, 0.04, -0.08], [0.09, 0.045, 0.15]),
  inzula: blob([0.56, 0.08, 0.28], [0.035, 0.2, 0.28]),
};

const COUNT = { celni: 1500, temenski: 1100, sencni: 1200, zatilni: 800, prefrontalna: 800, motoricna: 700, telesnocutna: 650, broca: 420, wernicke: 420, vidna: 450,
  slusna: 420, hipokampus: 900, amigdala: 500, talamus: 800, hipotalamus: 320, gangliji: 1100, mali: 1500, deblo: 1100, kalozum: 1300, inzula: 650 };

/** The points that draw each structure: [{ points: Float32Array(n * 3) }] in the order of STRUCTURES. */
export function buildStructures(scale = 1, rand = rng(41)) {
  // One shared sample of the surface; every area takes what falls inside it.
  const surface = [];
  while (surface.length < 24000) {
    const [x, y, z, , depth] = surfacePoint(rand);
    if (depth === 1) surface.push([x, y, z]);
  }
  return STRUCTURES.map((s) => {
    const n = Math.round(COUNT[s.id] * scale);
    const points = new Float32Array(n * 3);
    if (SHAPES[s.id]) {
      for (let i = 0; i < n; i++) points.set(toScene(SHAPES[s.id](rand, s.pair && i % 2 ? 1 : -1)), i * 3);
    } else {
      const inside = s.id === 'mali'
        ? surface.filter(([x, y, z]) => y < -0.3 && z < -0.55 && Math.abs(x) < 0.8)
        : surface.filter(([x, y, z]) => AREAS[s.id](x / 0.97, (y - 0.14) / 0.98, z / 1.5));
      // A little proud of the surface, so it stands out from the cloud.
      for (let i = 0; i < n; i++) {
        const p = inside[Math.floor(rand() * inside.length)];
        const j = () => (rand() - 0.5) * 0.035;
        points.set(toScene([p[0] * 1.015 + j(), p[1] + (p[1] - 0.1) * 0.012 + j(), p[2] * 1.012 + j()]), i * 3);
      }
    }
    return { points };
  });
}

/** Research coordinates (-1..1) to the coordinates of the 3D brain. */
export const toModel = ([x, y, z]) => [x * 0.97, y * 0.98 + 0.14, z * 1.5];

// Where a structure's name hangs (the left one of a pair, which faces the default camera).
const PLACES = STRUCTURES.map((s) => toModel(s.at));
export const ANCHORS = PLACES.map(toScene);

/** The points a cable runs through; "*" means the right hemisphere. */
export function routePoints(route) {
  return route.map((stop) => {
    const right = stop.endsWith('*');
    const name = right ? stop.slice(0, -1) : stop;
    const p = name[0] === '@' ? OUTSIDE[name.slice(1)].at : name[0] === '~' ? BENDS[name.slice(1)] : PLACES[INDEX[name]];
    // Bends are written for the right side; everything else for the left.
    const x = name[0] === '~' ? -p[0] : p[0];
    return toScene([right ? Math.abs(x) : x, p[1], p[2]]);
  });
}

/** A cable as SAMPLES points of a smooth line through its stops, lifted into a gentle bow. */
const SAMPLES = 97;
export function cablePath(route, bow = 0, rounding = 220) {
  const stops = routePoints(route);
  const lengths = stops.slice(1).map((p, i) => Math.hypot(p[0] - stops[i][0], p[1] - stops[i][1], p[2] - stops[i][2]));
  const total = lengths.reduce((a, b) => a + b, 0);
  // Even steps along the straight stretches, then the corners are rounded off; the ends stay.
  let points = Array.from({ length: SAMPLES }, (_, s) => {
    let along = s / (SAMPLES - 1) * total, i = 0;
    while (i < lengths.length - 1 && along > lengths[i]) along -= lengths[i++];
    const u = lengths[i] ? Math.min(1, along / lengths[i]) : 0;
    return [0, 1, 2].map((k) => stops[i][k] + (stops[i + 1][k] - stops[i][k]) * u);
  });
  for (let pass = 0; pass < rounding; pass++) {
    points = points.map((p, i) => (i === 0 || i === SAMPLES - 1 ? p : p.map((v, k) => v / 2 + (points[i - 1][k] + points[i + 1][k]) / 4)));
  }
  return points.map((p, i) => [p[0], p[1] + Math.sin(i / (SAMPLES - 1) * Math.PI) * bow * total, p[2]]);
}

/** The line of route r of connection k, exactly as it is drawn. */
export function drawnRoute(k, r) {
  const { n, routes } = CONNECTIONS[k];
  // Cables arc like tracts, each to its own height. The visual path stays low: it has to cross in its place.
  const bow = n === 4 ? 0 : 0.03 + (k % 4) * 0.022;
  // Routes of one cable run side by side, so that where they share a stretch both are seen.
  const aside = (r - (routes.length - 1) / 2) * 0.03;
  return cablePath(routes[r], bow, n === 4 ? 70 : 220).map(([x, y, z]) => [x, y + aside, z]);
}

/** Where the drawn lines of connection number n change sides (the average, if two of them do). */
export function crossingPoint(n) {
  const k = CONNECTIONS.findIndex((c) => c.n === n);
  const found = CONNECTIONS[k].routes.flatMap((_, r) => {
    const p = drawnRoute(k, r);
    const i = p.findIndex((q, j) => j && q[0] * p[0][0] <= 0);
    if (i < 0 || !p[0][0]) return [];
    const a = p[i - 1], b = p[i], t = a[0] / (a[0] - b[0]);
    return [a.map((v, c) => v + (b[c] - v) * t)];
  });
  return [0, 1, 2].map((c) => found.reduce((sum, p) => sum + p[c], 0) / found.length);
}

/** The paths that change sides: what to say there, and from where it shows (yaw, pitch of the view). */
const ABOVE = [-Math.PI / 2, 1.2], FRONT = [0, 0.08];
export const CROSSINGS = {
  4: { text: 'križišče vidnih živcev', look: ABOVE },
  5: { text: 'križanje v podaljšani hrbtenjači', look: FRONT },
  6: { text: 'križanje v deblu', look: FRONT },
  8: { text: 'križanje v srednjih možganih', look: ABOVE },
};

/** Position of a place named in a journey. */
// "*" again means the right side.
export const placeAt = (id) => {
  const right = id.endsWith('*'), name = right ? id.slice(0, -1) : id;
  const p = name[0] === '@' ? OUTSIDE[name.slice(1)].at : PLACES[INDEX[name]];
  return toScene(right ? [Math.abs(p[0]), p[1], p[2]] : p);
};
/** The structure a journey place lights up, or undefined for a point outside the brain. */
export const structureOf = (id) => INDEX[id.replace('*', '')];
