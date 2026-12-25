// One persistent WebGL scene behind the whole page: renderer, camera poses, bloom and quality control.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { BRAIN, CAMERA, QUALITY, PALETTE, SYNAPSE } from './config.js';
import { REGIONS, WAVES } from './content.js';
import { createBrain, graph } from './brain.js';
import { skyVertex, skyFragment, spriteVertex, dotFragment, toneShader } from './shaders.js';
import { regionCentre } from './brain-data.js';
import { createSynapseVisuals } from './synapse-visuals.js';
import { clamp, damp, lerp, rng } from './util.js';
import { state } from './state.js';

const SCENES = ['brain', 'synapse', 'memory', 'grow', 'waves'];
const forceHigh = new URLSearchParams(location.search).get('q') === 'high';

export const view = {
  yaw: CAMERA.home.yaw, pitch: CAMERA.home.pitch, dist: CAMERA.home.dist, target: [0, 0, 0],
  region: -1, synapseProgress: 0, lastInput: -10,
};
// What the camera is really doing right now.
export const pose = { yaw: CAMERA.home.yaw - 1.4, pitch: 0.5, dist: 9, x: 0, y: 0, z: 0, shiftX: 0, shiftY: 0 };
export const weights = { brain: 1, synapse: 0, memory: 0, grow: 0, waves: 0 };
export const quality = { level: 0, frameMs: 16 };

export function focusRegion(i) {
  view.region = i;
  if (i < 0) {
    Object.assign(view, { dist: CAMERA.home.dist, pitch: CAMERA.home.pitch, target: [0, 0, 0] });
    return;
  }
  const c = regionCentre(i);
  // Look at the region from its own side of the head.
  const yaw = Math.atan2(c[0] * 1.6, c[2] * 0.8);
  view.yaw = yaw + Math.PI * 2 * Math.round((view.yaw - yaw) / (Math.PI * 2));
  view.pitch = clamp(Math.atan2(c[1], 1.1) * 0.9, -0.5, 1.0);
  view.dist = i === 2 || i === 0 ? 3.9 : 4.3;
  view.target = [c[0] * 0.45, c[1] * 0.55, c[2] * 0.45];
}

export function orbit(dYaw, dPitch, zoom = 1) {
  view.yaw += dYaw;
  view.pitch = clamp(view.pitch + dPitch, -1.1, 1.25);
  view.dist = clamp(view.dist * zoom, CAMERA.minDist, CAMERA.maxDist);
  view.lastInput = performance.now() / 1000;
}

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  if (!renderer.capabilities.isWebGL2) throw new Error('WebGL 2 required');
  THREE.ColorManagement.enabled = false;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, 0.1, 80);
  const color = (c) => new THREE.Color(c);

  const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    vertexShader: skyVertex, fragmentShader: skyFragment, depthWrite: false, depthTest: false,
    uniforms: { uTime: { value: 0 }, uAspect: { value: 1 }, uGround: { value: color(WAVES.mir.ground) }, uTintA: { value: color(PALETTE[3]) }, uTintB: { value: color(PALETTE[4]) } },
  }));
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  scene.add(sky);

  const brain = createBrain();
  scene.add(brain.group);

  // Drifting dust for depth.
  const rand = rng(31);
  const n = state.phone ? BRAIN.dustPoints / 2 : BRAIN.dustPoints;
  const dustGeo = new THREE.BufferGeometry();
  const dp = new Float32Array(n * 3), dc = new Float32Array(n * 3), ds = new Float32Array(n), da = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    dp.set([(rand() - 0.5) * 18, (rand() - 0.5) * 12, (rand() - 0.5) * 14], i * 3);
    const c = color(PALETTE[i % 5]);
    dc.set([c.r, c.g, c.b], i * 3);
    const big = rand() > 0.97;
    ds[i] = big ? 0.12 + rand() * 0.14 : 0.012 + rand() * 0.02;
    da[i] = big ? 0.09 : 0.5;
  }
  for (const [k, a, s] of [['position', dp, 3], ['aCol', dc, 3], ['aSize', ds, 1], ['aAlpha', da, 1]]) dustGeo.setAttribute(k, new THREE.BufferAttribute(a, s));
  const dust = new THREE.Points(dustGeo, new THREE.ShaderMaterial({
    uniforms: { uPx: brain.uniforms.uPx, uAll: { value: 1 } }, vertexShader: spriteVertex, fragmentShader: dotFragment,
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
  }));
  scene.add(dust);

  const synapse = createSynapseVisuals(brain.uniforms.uPx);
  scene.add(synapse.group);

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.45, 0.5, 0.42);
  composer.addPass(bloom);
  composer.addPass(new ShaderPass(toneShader));

  let width = 0, height = 0;
  const pixelRatio = () => Math.min(window.devicePixelRatio || 1, QUALITY.maxPixelRatio) * (quality.level > 0 ? 0.7 : 1);
  function resize() {
    width = canvas.clientWidth; height = canvas.clientHeight;
    const pr = pixelRatio();
    renderer.setPixelRatio(pr);
    renderer.setSize(width, height, false);
    composer.setPixelRatio(pr);
    composer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    sky.material.uniforms.uAspect.value = camera.aspect;
    brain.uniforms.uPx.value = height * pr / (2 * Math.tan(CAMERA.fov * Math.PI / 360));
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  // Lower quality if frames stay slow.
  let samples = 0, total = 0;
  function watchQuality(ms) {
    if (forceHigh || ms > 500) return;
    total += ms; samples++;
    if (samples < QUALITY.sampleFrames) return;
    quality.frameMs = total / samples;
    total = 0; samples = 0;
    if (quality.frameMs > QUALITY.slowFrameMs && quality.level < 3) {
      quality.level++;
      if (quality.level === 1) resize();
      if (quality.level === 2) bloom.enabled = false;
      if (quality.level === 3) brain.cloud.geometry.setDrawRange(0, Math.floor(brain.count * 0.5));
    }
  }

  const tmpA = color('#000'), tmpB = color('#000');
  const projected = new THREE.Vector3();

  function update(dt, sim) {
    const u = brain.uniforms;
    const snap = state.reduced;
    const rate = (r) => (snap ? 1000 : r);
    for (const s of SCENES) weights[s] = damp(weights[s], state.section === s ? 1 : 0, rate(2.6), dt);
    const sum = SCENES.reduce((a, s) => a + weights[s], 0);
    for (const s of SCENES) weights[s] /= sum;

    u.uTime.value = state.time;
    u.uCalm.value = state.reduced ? 0.12 : 1;
    u.uW.value.set(weights.synapse, weights.memory, weights.grow, weights.waves);
    u.uBrain.value = clamp((weights.brain - 0.35) / 0.65, 0, 1);
    u.uFire.value = sim.flash;
    u.uSpike.value = SYNAPSE.interval - sim.clock;
    brain.fibres.visible = brain.somata.visible = u.uBrain.value > 0.01;

    if (view.region >= 0) u.uActive.value = view.region;
    u.uActiveMix.value = damp(u.uActiveMix.value, view.region >= 0 ? 1 : 0, rate(3), dt);
    if (view.region < 0 && u.uActiveMix.value < 0.01) u.uActive.value = -1;

    const mode = WAVES[state.mode];
    u.uWaveHz.value = damp(u.uWaveHz.value, mode.hz, rate(2), dt);
    u.uWaveA.value.lerp(tmpA.set(mode.colors[0]), snap ? 1 : 1 - Math.exp(-2 * dt));
    u.uWaveB.value.lerp(tmpB.set(mode.colors[1]), snap ? 1 : 1 - Math.exp(-2 * dt));
    sky.material.uniforms.uGround.value.lerp(tmpA.set(mode.ground), snap ? 1 : 1 - Math.exp(-1.5 * dt));
    sky.material.uniforms.uTime.value = state.reduced ? 0 : state.time;

    // Idle drift on the brain.
    const idle = performance.now() / 1000 - view.lastInput > 4;
    if (idle && view.region < 0 && !state.reduced && !state.explore && weights.brain > 0.9 && u.uIntro.value >= 1) view.yaw += dt * 0.07 * state.tempo;

    // Blend the camera between the pose of each scene.
    const portrait = camera.aspect < 0.85;
    const fit = clamp(0.9 / camera.aspect, 1, 1.85);
    const lockedYaw = Math.PI * 2 * Math.round(view.yaw / (Math.PI * 2));
    const poses = {
      brain: [view.yaw, view.pitch, view.dist * fit * (view.region < 0 ? 0.99 : 1), ...view.target, portrait ? 0 : 0.215, portrait ? (view.region >= 0 ? -0.27 : -0.14) : 0],
      synapse: [lockedYaw, 0.04, lerp(10.5, 4.8, view.synapseProgress) * (portrait ? 1.35 : 1), 0, 0, 0, portrait ? 0 : 0.18, portrait ? -0.14 : 0],
      memory: [lockedYaw, 0, 8, 0, 0, 0, 0, 0],
      grow: [lockedYaw, 0.22, 7, 0, -0.6, 0, 0, 0],
      waves: [lockedYaw, 0.3, 7.2 * (portrait ? 1.2 : 1), 0, -0.9, 0, 0, 0],
    };
    const goal = new Array(8).fill(0);
    for (const s of SCENES) poses[s].forEach((x, i) => { goal[i] += x * weights[s]; });
    ['yaw', 'pitch', 'dist', 'x', 'y', 'z', 'shiftX', 'shiftY'].forEach((k, i) => {
      pose[k] = damp(pose[k], goal[i], rate(u.uIntro.value < 1 ? 1.3 : 3.2), dt);
    });
    const cp = Math.cos(pose.pitch);
    camera.position.set(pose.x + Math.sin(pose.yaw) * cp * pose.dist, pose.y + Math.sin(pose.pitch) * pose.dist, pose.z + Math.cos(pose.yaw) * cp * pose.dist);
    camera.lookAt(pose.x, pose.y, pose.z);
    camera.setViewOffset(width, height, -pose.shiftX * width, -pose.shiftY * height, width, height);
    camera.updateMatrixWorld();

    // Keep the additive glow from burning out where points crowd together.
    bloom.strength = lerp(0.45, 0.35, weights.synapse);
    dust.rotation.y = state.time * 0.008;
    synapse.update(sim, weights.synapse);
    composer.render(dt);
  }

  /** Screen position of a point in brain space, in CSS pixels. */
  function project(x, y, z) {
    projected.set(x, y, z).project(camera);
    return { x: (projected.x + 1) / 2 * width, y: (1 - projected.y) / 2 * height, z: projected.z };
  }

  /** Nearest neuron under the pointer, preferring the front of the brain. */
  function pick(px, py, radius = 18) {
    let best = -1, bestScore = Infinity;
    for (let i = 0; i < graph.nodes.length; i++) {
      const node = graph.nodes[i];
      const p = project(node.x, node.y, node.z);
      const d = Math.hypot(p.x - px, p.y - py);
      if (d < radius) {
        const score = d + camera.position.distanceTo(projected.set(node.x, node.y, node.z)) * 6;
        if (score < bestScore) { bestScore = score; best = i; }
      }
    }
    return best;
  }

  /** Screen positions of the neurons closest to a point, for the pointer threads. */
  const nearest = (px, py, count) => {
    const best = new Array(count).fill(null);
    const score = new Array(count).fill(Infinity);
    for (const n of graph.nodes) {
      const p = project(n.x, n.y, n.z);
      const d = Math.hypot(p.x - px, p.y - py);
      if (d > 200) continue;
      const sector = Math.min(count - 1, Math.floor((Math.atan2(p.y - py, p.x - px) / (Math.PI * 2) + 0.5) * count));
      const off = Math.abs(d - 115); // one neuron per direction, at arm's length
      if (off < score[sector]) { score[sector] = off; best[sector] = p; }
    }
    return best.filter(Boolean);
  };

  const regionPoints = () => REGIONS.map((_, i) => project(...regionCentre(i)));

  return { brain, update, pick, project, nearest, regionPoints, watchQuality, camera };
}
