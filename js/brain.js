// The living brain in Three.js: point cloud, curved fibres, neuron somata and signal waves.
import * as THREE from 'three';
import { BRAIN, PALETTE } from './config.js';
import { REGIONS } from './content.js';
import { WAVES } from './data/waves.js';
import { waveTimes } from './brain-data.js';
import { sceneBrain } from './anatomy.js';
import { cloudVertex, dotFragment, fibreVertex, fibreFragment, somaVertex, somaFragment } from './shaders.js';
import { rng } from './util.js';
import { state, emit } from './state.js';

const count = state.phone ? BRAIN.pointsPhone : BRAIN.pointsDesktop;
export const { graph, cloud: shape } = sceneBrain(state.phone ? BRAIN.neuronsPhone : BRAIN.neuronsDesktop, count);
const nodeCount = graph.nodes.length;
const nodeData = new Float32Array(nodeCount * 4).fill(-100);
let channel = 0;
export const stats = { touches: 0, waves: 0, lastStart: -1, lastReached: 0 };

/** Send a signal from one neuron through its real neighbours. */
export function fireWave(start, { maxHops, silent } = {}) {
  const times = waveTimes(graph.nodes, start, maxHops);
  channel = 1 - channel;
  let reached = 0;
  times.forEach((t, i) => {
    nodeData[i * 4 + channel] = t >= 0 ? state.time + t : -100;
    if (t >= 0) reached++;
  });
  if (brain) brain.nodeTex.needsUpdate = true;
  stats.waves++; stats.lastStart = start; stats.lastReached = reached;
  if (!silent) emit('wave', { start, reached, times });
}

/** Light one neuron, without a wave: the brain being played. */
export function touchNeuron(i) {
  stats.touches++;
  nodeData[i * 4 + channel] = state.time;
  if (brain) brain.nodeTex.needsUpdate = true;
}

export const randomNeuron = () => Math.floor(Math.random() * nodeCount);

let brain = null;

export function createBrain() {
  const nodeTex = new THREE.DataTexture(nodeData, nodeCount, 1, THREE.RGBAFormat, THREE.FloatType);
  nodeTex.needsUpdate = true;
  const color = (c) => new THREE.Color(c);
  const uniforms = {
    uPeel: { value: 0 }, uAtlas: { value: 0 }, uTime: { value: 0 }, uIntro: { value: 0 }, uCalm: { value: 1 }, uActive: { value: -1 }, uActiveMix: { value: 0 },
    uPx: { value: 800 }, uWake: { value: -1 }, uEnd: { value: 0 }, uHover: { value: -1 }, uBrain: { value: 1 }, uCharge: { value: 0 }, uStrike: { value: 0 }, uBurst: { value: 0 }, uRainbow: { value: 0 }, uFire: { value: 0 }, uSpike: { value: 9 },
    uW: { value: new THREE.Vector4() }, uWaveHz: { value: WAVES.alfa.hz },
    uWaveA: { value: color(WAVES.alfa.colors[0]) }, uWaveB: { value: color(WAVES.alfa.colors[1]) },
    tNodes: { value: nodeTex },
    uPal: { value: PALETTE.map(color) },
    uRegionCol: { value: REGIONS.map((r) => color(r.color)) },
  };
  const material = (vertexShader, fragmentShader) => new THREE.ShaderMaterial({
    uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false, depthTest: false,
    blending: THREE.AdditiveBlending,
  });
  const geometry = (attributes) => {
    const g = new THREE.BufferGeometry();
    for (const [name, [array, size]] of Object.entries(attributes)) g.setAttribute(name, new THREE.BufferAttribute(array, size));
    return g;
  };
  const group = new THREE.Group();

  // Cloud
  const c = shape;
  const colorIndex = new Float32Array(count);
  for (let i = 0; i < count; i++) colorIndex[i] = c.seed[i] < 0.88 ? graph.nodes[c.node[i]].color : Math.floor(c.seed[i] * 997) % 5;
  const cloudGeo = geometry({
    position: [c.brain, 3], aSyn: [c.syn, 3], aNeb: [c.neb, 3], aField: [c.field, 3], aWave: [c.wave, 3],
    aNode: [c.node, 1], aRegion: [c.region, 1], aShade: [c.shade, 1], aSeed: [c.seed, 1], aSide: [c.side, 1], aColor: [colorIndex, 1],
  });
  const cloud = new THREE.Points(cloudGeo, material(cloudVertex, dotFragment));

  // Fibres: curved tracts sampled into line segments.
  const S = BRAIN.fibreSegments;
  const verts = graph.edges.length * S * 2;
  const attr = Object.fromEntries(['aA', 'aB', 'aT', 'aColA', 'aColB', 'aRegA', 'aRegB', 'aSeed'].map((k) => [k, new Float32Array(verts)]));
  const pos = new Float32Array(verts * 3);
  const rand = rng(23);
  let v = 0;
  for (const e of graph.edges) {
    const a = graph.nodes[e.a], b = graph.nodes[e.b];
    const bend = e.len > 0.6 ? -0.45 : (rand() - 0.35) * 0.5;
    const ctrl = [
      (a.x + b.x) / 2 * (1 + bend) + (rand() - 0.5) * e.len * 0.5,
      (a.y + b.y) / 2 * (1 + bend) + (rand() - 0.5) * e.len * 0.5,
      (a.z + b.z) / 2 * (1 + bend) + (rand() - 0.5) * e.len * 0.5,
    ];
    const at = (t, k) => {
      const u = 1 - t;
      return u * u * [a.x, a.y, a.z][k] + 2 * u * t * ctrl[k] + t * t * [b.x, b.y, b.z][k];
    };
    const seed = rand();
    for (let s = 0; s < S; s++) {
      for (const t of [s / S, (s + 1) / S]) {
        pos.set([at(t, 0), at(t, 1), at(t, 2)], v * 3);
        attr.aA[v] = e.a; attr.aB[v] = e.b; attr.aT[v] = t; attr.aSeed[v] = seed;
        attr.aColA[v] = a.color; attr.aColB[v] = b.color; attr.aRegA[v] = a.region; attr.aRegB[v] = b.region;
        v++;
      }
    }
  }
  const fibres = new THREE.LineSegments(
    geometry({ position: [pos, 3], ...Object.fromEntries(Object.entries(attr).map(([k, a]) => [k, [a, 1]])) }),
    material(fibreVertex, fibreFragment),
  );

  // Somata
  const somata = new THREE.Points(geometry({
    position: [Float32Array.from(graph.nodes.flatMap((n) => [n.x, n.y, n.z])), 3],
    aNode: [Float32Array.from(graph.nodes, (_, i) => i), 1],
    aColor: [Float32Array.from(graph.nodes, (n) => n.color), 1],
    aRegion: [Float32Array.from(graph.nodes, (n) => n.region), 1],
  }), material(somaVertex, somaFragment));

  group.add(fibres, cloud, somata);
  group.traverse((o) => { o.frustumCulled = false; });
  brain = { group, uniforms, fibres, somata, cloud, nodeTex, count };
  return brain;
}
