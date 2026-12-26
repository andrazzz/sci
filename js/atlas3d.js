// The atlas inside the brain: 20 structures as their own clouds, 15 connections as glowing cables
// with moving signals, and the comet that flies through a thought journey.
import * as THREE from 'three';
import { STRUCTURES } from './data/atlas.js';
import { CONNECTIONS } from './data/connections.js';
import { ANCHORS, COLORS, INDEX, buildStructures, cablePath } from './anatomy.js';
import { dotFragment } from './shaders.js';
import { atlasState, state } from './state.js';
import { clamp, damp, rng } from './util.js';

const N = STRUCTURES.length;
export const CABLE_COLORS = ['#f4efff', '#3ee6ff', '#ffd84d', '#ff6f61', '#ff4fd8', '#7dffb0', '#59a8ff', '#c8ff5a', '#a86bff', '#d68bff', '#ff9d42', '#ff8fb3', '#ff5a9e', '#46f0d0', '#ffb84d'];
const linked = CONNECTIONS.map((c) => c.ids.map((id) => INDEX[id]));
const TRAIL = 44;
const COMETS = 3;
const PATH = 420;           // dots of the route already travelled

const structureVertex = /* glsl */`
uniform float uPx, uAll, uTime, uCalm;
uniform float uLevel[${N}];
uniform vec3 uCol[${N}];
attribute float aStruct, aSeed;
varying vec3 vColor;
varying float vAlpha;
void main() {
  int s = int(aStruct + 0.5);
  float level = uLevel[s];
  vec3 p = position + 0.008 * uCalm * sin(uTime * 1.3 + aSeed * 60.0 + vec3(0.0, 2.0, 4.0));
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float bright = step(0.95, aSeed);
  // A slow glint runs through a lit structure.
  float glint = pow(max(0.0, sin(uTime * 2.2 * uCalm - p.y * 7.0 + p.z * 5.0 + aStruct)), 12.0) * step(0.9, level);
  gl_PointSize = max(1.0, uPx * (0.014 + bright * 0.022 + glint * 0.012) * (0.8 + min(level, 1.4) * 0.35) / -mv.z);
  float depth = clamp(1.0 - (-mv.z - length(cameraPosition)) * 0.4, 0.45, 1.25);
  vColor = uCol[s] * (0.85 + bright * 0.5) + glint * 0.6;
  vAlpha = level * (0.3 + bright * 0.5 + glint) * depth * uAll;
}
`;

const cableVertex = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
const cableFragment = /* glsl */`
uniform float uOn, uTime, uLen, uBoth, uCore, uCalm, uDim;
uniform vec2 uFree;          // the stretch of the screen (device pixels) not covered by the panels
uniform vec3 uColor;
varying vec2 vUv;
float pulse(float x) { float f = fract(x); return smoothstep(0.0, 0.62, f) * step(f, 0.7) * (f * f * 2.0); }
void main() {
  if (uOn < 0.01) discard;
  float x = vUv.x * uLen * 1.5;
  float p = pulse(x - uTime * 0.75 * max(uCalm, 0.2));
  if (uBoth > 0.5) p = max(p, pulse(-x - uTime * 0.6 * max(uCalm, 0.2) + 0.4));
  float grow = smoothstep(vUv.x - 0.08, vUv.x, uOn * 1.1);
  vec3 col = uColor + p * 0.55;
  float a = uCore > 0.5 ? 0.42 + p * 0.75 : 0.055 + p * 0.16;
  float clear = smoothstep(uFree.x - 30.0, uFree.x + 20.0, gl_FragCoord.x) * (1.0 - smoothstep(uFree.y - 20.0, uFree.y + 10.0, gl_FragCoord.x));
  gl_FragColor = vec4(col, a * grow * min(1.0, uOn * 1.5) * uDim * clear);
}
`;

export function createAtlas(uPx) {
  const group = new THREE.Group();
  const scale = state.phone ? 0.6 : 1;
  const clouds = buildStructures(scale);
  const total = clouds.reduce((n, c) => n + c.points.length / 3, 0);
  const position = new Float32Array(total * 3), struct = new Float32Array(total), seed = new Float32Array(total);
  const rand = rng(61);
  let at = 0;
  clouds.forEach((c, s) => {
    position.set(c.points, at * 3);
    for (let i = 0; i < c.points.length / 3; i++, at++) { struct[at] = s; seed[at] = rand(); }
  });
  const attributes = (entries) => {
    const g = new THREE.BufferGeometry();
    for (const [name, array, size] of entries) g.setAttribute(name, new THREE.BufferAttribute(array, size));
    return g;
  };
  const uniforms = {
    uPx, uAll: { value: 0 }, uTime: { value: 0 }, uCalm: { value: 1 },
    uLevel: { value: new Float32Array(N) }, uCol: { value: COLORS.map((c) => new THREE.Color(c)) },
  };
  const glowing = { transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending };
  const points = new THREE.Points(attributes([['position', position, 3], ['aStruct', struct, 1], ['aSeed', seed, 1]]),
    new THREE.ShaderMaterial({ uniforms, vertexShader: structureVertex, fragmentShader: dotFragment, ...glowing }));
  points.frustumCulled = false;
  group.add(points);

  // Cables
  const uFree = { value: new THREE.Vector2(-1e5, 1e5) };
  const cables = CONNECTIONS.map((connection, k) => {
    const own = {
      uOn: { value: 0 }, uTime: uniforms.uTime, uCalm: uniforms.uCalm, uBoth: { value: connection.both ? 1 : 0 },
      uColor: { value: new THREE.Color(CABLE_COLORS[k]) }, uLen: { value: 1 }, uDim: { value: 1 }, uFree,
    };
    const meshes = [];
    let middle = null;
    connection.routes.forEach((route, r) => {
      // Cables arc like tracts, each to its own height. The visual path stays low: it has to cross in its place.
      const bow = connection.n === 4 ? 0 : 0.03 + (k % 4) * 0.022;
      // Routes of one cable run side by side, so that where they share a stretch both are seen.
      const aside = (r - (connection.routes.length - 1) / 2) * 0.03;
      const curve = new THREE.CatmullRomCurve3(cablePath(route, bow, connection.n === 4 ? 70 : 220).map(([x, y, z]) => new THREE.Vector3(x, y + aside, z)));
      const length = curve.getLength();
      if (!middle) middle = curve.getPointAt(0.5);
      for (const [radius, core] of [[0.008, 1], [0.034, 0]]) {
        const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 96, radius, 6, false), new THREE.ShaderMaterial({
          uniforms: { ...own, uLen: { value: length }, uCore: { value: core } }, vertexShader: cableVertex, fragmentShader: cableFragment, ...glowing,
        }));
        mesh.frustumCulled = false;
        mesh.visible = false;
        meshes.push(mesh);
        group.add(mesh);
      }
    });
    return { meshes, on: own.uOn, dim: own.uDim, middle };
  });

  // Comets of a thought journey: a bright head and its trail.
  const DOTS = TRAIL * COMETS + PATH;
  const cp = new Float32Array(DOTS * 3), cc = new Float32Array(DOTS * 3), cs = new Float32Array(DOTS), ca = new Float32Array(DOTS);
  const cometGeo = attributes([['position', cp, 3], ['aCol', cc, 3], ['aSize', cs, 1], ['aAlpha', ca, 1]]);
  const cometAll = { value: 0 };
  const comets = new THREE.Points(cometGeo, new THREE.ShaderMaterial({
    uniforms: { uPx, uAll: cometAll },
    vertexShader: `attribute float aSize, aAlpha; attribute vec3 aCol; uniform float uPx, uAll; varying vec3 vColor; varying float vAlpha;
      void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = uPx * aSize / -mv.z; vColor = aCol; vAlpha = aAlpha * uAll; }`,
    fragmentShader: dotFragment, ...glowing,
  }));
  comets.frustumCulled = false;
  group.add(comets);

  const colour = new THREE.Color(), white = new THREE.Color('#ffffff'), tint = new THREE.Color();
  // A quadratic arc bowing away from the middle of the head, written straight into the buffer.
  function arc(j, from, to, e) {
    const u = 1 - e;
    const mx = (from[0] + to[0]) * 0.72, my = (from[1] + to[1]) / 2 + 0.55, mz = (from[2] + to[2]) / 2;
    cp[j * 3] = u * u * from[0] + 2 * u * e * mx + e * e * to[0];
    cp[j * 3 + 1] = u * u * from[1] + 2 * u * e * my + e * e * to[1];
    cp[j * 3 + 2] = u * u * from[2] + 2 * u * e * mz + e * e * to[2];
  }

  // The legs already travelled stay as strings of running lights.
  function drawRoute(journey, time) {
    const legs = journey.legs.length;
    for (let i = 0; i < PATH; i++) {
      const j = TRAIL * COMETS + i;
      if (!legs) { ca[j] = 0; continue; }
      const per = PATH / legs, leg = journey.legs[Math.min(legs - 1, Math.floor(i / per))];
      const e = (i % per) / per;
      arc(j, leg[0], leg[1], e);
      const run = Math.max(0, Math.sin(e * 22 - time * 5)) ** 6;
      cc[j * 3] = colour.r; cc[j * 3 + 1] = colour.g; cc[j * 3 + 2] = colour.b;
      cs[j] = 0.022 + run * 0.035;
      ca[j] = 0.34 + run * 0.6;
    }
  }

  function drawComets(journey, time) {
    colour.set(journey.colour);
    for (let c = 0; c < COMETS; c++) {
      const to = journey.to[c];
      const from = journey.from[0] || to;
      for (let i = 0; i < TRAIL; i++) {
        const j = c * TRAIL + i;
        if (!to) { ca[j] = 0; continue; }
        const t = clamp(journey.k * 1.35 - i * 0.008, 0, 1);
        arc(j, from, to, t * t * (3 - 2 * t));
        // Sparks tumble around the path.
        const wob = i ? 0.012 + i * 0.0006 : 0;
        cp[j * 3] += Math.sin(i * 3.7 + time * 9) * wob;
        cp[j * 3 + 1] += Math.cos(i * 2.3 + time * 7) * wob;
        const head = 1 - i / TRAIL;
        tint.copy(colour).lerp(white, head * head * 0.7);
        cc[j * 3] = tint.r; cc[j * 3 + 1] = tint.g; cc[j * 3 + 2] = tint.b;
        cs[j] = i ? 0.02 + head * 0.08 : 0.3 + 0.05 * Math.sin(time * 6);
        ca[j] = i ? head * 0.75 : 1;
      }
    }
    drawRoute(journey, time);
    for (const key in cometGeo.attributes) cometGeo.attributes[key].needsUpdate = true;
  }

  const levels = uniforms.uLevel.value;
  const wanted = new Float32Array(N);

  /** atlas and journey: how much each of the two scenes is in view (0..1). */
  function update(dt, atlas, journey, free) {
    const all = Math.min(1, atlas + journey);
    group.visible = all > 0.01;
    if (!group.visible) return;
    const { selected, hover, peel, journey: trip } = atlasState;
    const rate = state.reduced ? 1000 : 6;
    uniforms.uAll.value = all;
    uniforms.uTime.value = state.time;
    uniforms.uCalm.value = state.reduced ? 0.1 : 1;
    const inJourney = journey > atlas;
    for (let s = 0; s < N; s++) {
      let v;
      if (inJourney) v = trip.now.includes(s) ? 1.35 : trip.visited[s] ? 0.55 : 0.14;
      else {
        v = STRUCTURES[s].deep ? 0.14 + peel * 0.76 : 0.95 - peel * 0.88;
        if (selected >= 0) v = s === selected ? 1.5 : v * 0.3;
        if (s === hover) v = Math.max(v + 0.35, 0.8);
      }
      wanted[s] = v;
    }
    if (!inJourney && selected >= 0) {
      for (let k = 0; k < linked.length; k++) {
        if (!linked[k].includes(selected)) continue;
        for (const s of linked[k]) if (s !== selected) wanted[s] = Math.max(wanted[s], 0.7);
      }
    }
    for (let s = 0; s < N; s++) levels[s] = damp(levels[s], wanted[s], rate, dt);
    uFree.value.set(free ? free[0] : -1e5, free ? free[1] : 1e5);
    // With several cables switched on, the one pointed at (or chosen) stands out and the rest step back.
    let switched = 0;
    for (let k = 0; k < cables.length; k++) switched += atlasState.cables[k];
    const focus = atlasState.cableFocus >= 0 ? atlasState.cableFocus : atlasState.cablePick;
    for (let k = 0; k < cables.length; k++) {
      const on = !inJourney && (atlasState.cables[k] || (selected >= 0 && linked[k].includes(selected))) ? 1 : 0;
      const cable = cables[k];
      cable.on.value = damp(cable.on.value, on, state.reduced ? 1000 : 3.5, dt);
      const chosen = focus >= 0 && atlasState.cables[focus] ? k === focus : selected >= 0 && linked[k].includes(selected);
      const lit = chosen || (switched < 3 && atlasState.cableFocus < 0) ? 1 : atlasState.cableFocus >= 0 || focus >= 0 && atlasState.cables[focus] ? 0.08 : 0.4;
      cable.dim.value = damp(cable.dim.value, lit, state.reduced ? 1000 : 8, dt);
      const show = cable.on.value > 0.01;
      for (let m = 0; m < cable.meshes.length; m++) cable.meshes[m].visible = show;
    }
    for (const m of cables) for (let i = 0; i < m.meshes.length; i++) m.meshes[i].material.uniforms.uOn.value = m.on.value * atlas;
    cometAll.value = journey;
    comets.visible = journey > 0.02;
    if (comets.visible) drawComets(trip, state.time);
  }

  // A few points of every structure, for clicking it in the picture.
  const samples = clouds.map((c) => {
    const n = c.points.length / 3;
    return Array.from({ length: 40 }, (_, i) => Array.from(c.points.subarray((Math.floor(i * n / 40) + (i % 2)) * 3 % c.points.length, (Math.floor(i * n / 40) + (i % 2)) * 3 % c.points.length + 3)));
  });

  return { group, update, samples, anchors: ANCHORS, middles: cables.map((c) => c.middle), levels, cableLevel: (k) => cables[k].on.value, cableDim: (k) => cables[k].dim.value };
}
