// The road of a ride: along a drawn cable, or along the places of a thought journey.
// Pure data (no DOM, no Three.js), so it can be checked in Node.
import { CONNECTIONS } from './data/connections.js';
import { JOURNEYS } from './data/journeys.js';
import { STRUCTURES } from './data/atlas.js';
import { FX } from './content.js';
import { INDEX, OUTSIDE, drawnRoute, routePoints, placeAt, structureOf } from './anatomy.js';

const ARC = 30; // points of one leg of a journey
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const capital = (s) => s[0].toUpperCase() + s.slice(1);

/** Lead in and out, round the corners, and say how far along the road each stop lies. Every stop
    brings `i`, the point of the road it was built at. */
function finish(points, stops, title, colour) {
  const run = (a, b, length) => {
    const d = far(a, b) || 1;
    return [0, 1, 2].map((k) => a[k] + (a[k] - b[k]) / d * length);
  };
  const lead = (from, next, length) => Array.from({ length: 8 }, (_, i) => run(from, next, length * (i + 1) / 8));
  let road = [...lead(points[0], points[3], 0.35).reverse(), ...points, ...lead(points.at(-1), points.at(-4), 0.3)];
  for (let pass = 0; pass < 140; pass++) {
    road = road.map((p, i) => (i === 0 || i === road.length - 1 ? p : p.map((v, k) => v / 2 + (road[i - 1][k] + road[i + 1][k]) / 4)));
  }
  const along = [0];
  for (let i = 1; i < road.length; i++) along.push(along[i - 1] + far(road[i - 1], road[i]));
  const length = along.at(-1);
  for (const stop of stops) {
    stop.u = along[stop.i + 8] / length; // past the eight points of the way in
    delete stop.i;
  }
  return { points: road, stops, title, colour, length };
}

export function cableRoad(k, colour) {
  const route = CONNECTIONS[k].routes[0];
  const drawn = drawnRoute(k, 0);
  let from = 0;
  // The drawn line runs through the stops in order: each is looked for after the one before, and
  // its nearest point is taken; a later return to the same place belongs to a later stop.
  const stops = route.filter((stop) => stop[0] !== '~').map((stop, n, all) => {
    const right = stop.endsWith('*'), name = right ? stop.slice(0, -1) : stop;
    const struct = name[0] === '@' ? -1 : INDEX[name];
    const label = struct < 0 ? capital(OUTSIDE[name.slice(1)].name) : STRUCTURES[struct].name;
    const point = routePoints([stop])[0];
    let i = from, near = Infinity;
    for (let p = from; p < drawn.length; p++) {
      const d = far(drawn[p], point);
      if (d < near) { near = d; i = p; } else if (d > near + 0.5) break;
    }
    if (!n) i = 0;
    if (n === all.length - 1) i = drawn.length - 1;
    from = i;
    return { name: label + (right ? FX.ride.far : ''), struct, point, i };
  });
  return finish(drawn, stops, CONNECTIONS[k].name, colour);
}

export function journeyRoad(j) {
  const journey = JOURNEYS[j];
  const stops = [], points = [];
  let last = null;
  const made = [];
  const leg = (from, to) => {
    // The same bow as the signal of the journey draws. A way back over the same leg swings aside, so
    // the road makes a loop there instead of turning on the spot.
    const back = made.some(([a, b]) => far(a, to) < 0.05 && far(b, from) < 0.05);
    made.push([from, to]);
    const m = [(from[0] + to[0]) * 0.72, (from[1] + to[1]) / 2 + (back ? 1.1 : 0.55), (from[2] + to[2]) / 2 + (back ? 0.9 : 0)];
    for (let i = points.length ? 1 : 0; i <= ARC; i++) {
      const e = i / ARC, u = 1 - e;
      points.push([0, 1, 2].map((k) => u * u * from[k] + 2 * u * e * m[k] + e * e * to[k]));
    }
  };
  for (const step of journey.steps) {
    const id = step.at[0];
    const at = placeAt(id);
    if (step.from) { const via = placeAt(step.from); if (last && far(last, via) > 0.05) { leg(last, via); last = via; } }
    if (last && far(last, at) < 0.05) continue;
    if (last) leg(last, at);
    last = at;
    stops.push({ name: step.place, struct: id[0] === '@' ? -1 : structureOf(id), point: at, i: points.length ? points.length - 1 : 0 });
  }
  stops.at(-1).i = points.length - 1; // the destination is where the road ends
  return { ...finish(points, stops, journey.name, journey.color), id: journey.id };
}
