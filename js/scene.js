// One persistent WebGL scene behind the whole page: renderer, camera poses, bloom and quality control.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { BRAIN, CAMERA, QUALITY, PALETTE, SYNAPSE } from './config.js';
import { WAVES } from './data/waves.js';
import { CONNECTIONS } from './data/connections.js';
import { createAtlas } from './atlas3d.js';
import { ANCHORS } from './anatomy.js';
import { STRUCTURES } from './data/atlas.js';
import { createBrain, graph } from './brain.js';
import { skyVertex, skyFragment, spriteVertex, dotFragment, toneShader } from './shaders.js';
import { createQuality } from './quality.js';
import { createSynapseVisuals } from './synapse-visuals.js';
import { createStormVisuals } from './storm3d.js';
import { clamp, damp, lerp, rng } from './util.js';
import { state, atlasState } from './state.js';

const POSE = ['yaw', 'pitch', 'dist', 'x', 'y', 'z', 'shiftX', 'shiftY'];
const SCENES = ['brain', 'atlas', 'journey', 'synapse', 'memory', 'grow', 'waves', 'end', 'off'];
const SIGHT = CONNECTIONS.findIndex((c) => c.n === 4);
const forceHigh = new URLSearchParams(location.search).get('q') === 'high';

export const view = {
  yaw: CAMERA.home.yaw, pitch: CAMERA.home.pitch, dist: CAMERA.home.dist, target: [0, 0, 0],
  region: -1, focus: -1, synapseProgress: 0, chem: false, free: null, lastInput: -10,
};
// What the camera is really doing right now.
export const pose = { yaw: CAMERA.home.yaw + 1.4, pitch: 0.5, dist: 9, x: 0, y: 0, z: 0, shiftX: 0, shiftY: 0 };
export const weights = { brain: 1, atlas: 0, journey: 0, synapse: 0, memory: 0, grow: 0, waves: 0, end: 0, off: 0 };

/** Fly to a structure of the atlas, or back to the whole brain with -1. */
export function focusStructure(i) {
  view.focus = i;
  if (i < 0) {
    Object.assign(view, { dist: CAMERA.home.dist, pitch: CAMERA.home.pitch, target: [0, 0, 0] });
    return;
  }
  const c = ANCHORS[i];
  // Look at the structure from its own side of the head; midline ones from the left.
  const yaw = Math.abs(c[0]) < 0.2 ? 1.45 : Math.atan2(c[0] * 1.8, c[2] * 0.7);
  view.yaw = yaw + Math.PI * 2 * Math.round((view.yaw - yaw) / (Math.PI * 2));
  view.pitch = clamp(Math.atan2(c[1] - 0.1, 1.2) * 0.9, -0.5, 0.9);
  view.dist = STRUCTURES[i].deep ? 4.5 : 4.9;
  view.target = [c[0] * 0.35, c[1] * 0.4, c[2] * 0.35];
  view.lastInput = performance.now() / 1000;
}

/** Where the camera stands on the first screen: the film has to end exactly there. */
export function homePose(aspect) {
  const portrait = aspect < 0.85;
  return {
    yaw: view.yaw, pitch: view.pitch, dist: view.dist * clamp(0.9 / aspect, 1, 1.85) * 0.99,
    shiftX: portrait ? 0 : 0.215, shiftY: portrait ? -0.14 : 0,
  };
}

/** Turn to a given side, the short way round. The visitor can turn on from there. */
export function lookFrom([yaw, pitch]) {
  view.yaw = yaw + Math.PI * 2 * Math.round((view.yaw - yaw) / (Math.PI * 2));
  view.pitch = pitch;
  view.lastInput = performance.now() / 1000;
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
    uniforms: { uTime: { value: 0 }, uAspect: { value: 1 }, uGround: { value: color(WAVES.alfa.ground) }, uTintA: { value: color(PALETTE[3]) }, uTintB: { value: color(PALETTE[4]) } },
  }));
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  scene.add(sky);

  const brain = createBrain();
  scene.add(brain.group);
  const atlas = createAtlas(brain.uniforms.uPx);
  scene.add(atlas.group);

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

  const tempest = createStormVisuals(brain.uniforms);
  scene.add(tempest.group);

  const composer = new EffectComposer(renderer);
  const picture = new RenderPass(scene, camera);
  composer.addPass(picture);
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.45, 0.5, 0.42);
  composer.addPass(bloom);
  composer.addPass(new ShaderPass(toneShader));

  let width = 0, height = 0;
  const controller = createQuality(applyQuality);
  const { quality } = controller;
  const pixelRatio = () => Math.min(window.devicePixelRatio || 1, QUALITY.maxPixelRatio) * (quality.level > 0 ? 0.7 : 1);
  function resize() {
    if (!canvas.clientWidth || !canvas.clientHeight) return; // hidden: keep the last size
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

  function applyQuality(level) {
    resize();
    bloom.enabled = level < 2;
    brain.cloud.geometry.setDrawRange(0, level < 3 ? brain.count : Math.floor(brain.count * 0.5));
  }
  const watchQuality = (ms) => { if (!forceHigh) controller.watch(ms); };
  document.addEventListener('visibilitychange', () => controller.skipNext());

  let wake = -1;
  const tmpA = color('#000'), tmpB = color('#000');
  const projected = new THREE.Vector3();
  const goal = new Float64Array(POSE.length);
  function aim(w, yaw, pitch, dist, x, y, z, shiftX, shiftY) {
    goal[0] += yaw * w; goal[1] += pitch * w; goal[2] += dist * w; goal[3] += x * w;
    goal[4] += y * w; goal[5] += z * w; goal[6] += shiftX * w; goal[7] += shiftY * w;
  }
  // Screen positions of all neurons, worked out at most once per frame.
  const screen = graph.nodes.map(() => ({ x: 0, y: 0, z: 0, depth: 0 }));
  let stale = true;
  function neurons() {
    if (!stale) return screen;
    stale = false;
    graph.nodes.forEach((node, i) => {
      project(node.x, node.y, node.z, screen[i]);
      screen[i].depth = camera.position.distanceTo(projected.set(node.x, node.y, node.z));
    });
    return screen;
  }

  // A ride takes the picture over; the page's own view waits untouched and returns as it was.
  let stage = null;
  function setStage(next) {
    stage = next;
    picture.scene = next ? next.scene : scene;
    picture.camera = next ? next.camera : camera;
  }

  let settling = false;
  const settle = () => { settling = true; view.lastInput = performance.now() / 1000; };
  /** What the opening film borrows from the page's picture. */
  const borrow = () => ({ brain, dust, sky: sky.material, width, height, ratio: renderer.getPixelRatio() });

  function update(dt, sim) {
    if (stage) {
      stage.resize(width, height, renderer.getPixelRatio(), quality.level);
      bloom.strength = stage.bloom ?? 0.5;
      composer.render(dt);
      renders++;
      return;
    }
    const u = brain.uniforms;
    const snap = state.reduced;
    const rate = (r) => (snap ? 1000 : r);
    for (const s of SCENES) weights[s] = damp(weights[s], state.section === s ? 1 : 0, rate(2.6), dt);
    const sum = SCENES.reduce((a, s) => a + weights[s], 0);
    for (const s of SCENES) weights[s] /= sum;

    u.uTime.value = state.time;
    u.uCalm.value = state.reduced ? 0.12 : 1;
    u.uW.value.set(weights.synapse, weights.memory, weights.grow, weights.waves);
    const inAtlas = weights.atlas + weights.journey;
    u.uBrain.value = clamp((weights.brain + inAtlas + weights.end - 0.35) / 0.65, 0, 1);
    u.uAtlas.value = inAtlas;
    u.uPeel.value = damp(u.uPeel.value, weights.atlas > weights.journey ? atlasState.peel : 0.3, rate(4), dt);
    const pr = renderer.getPixelRatio();
    atlas.update(dt, weights.atlas, weights.journey, view.free && [view.free[0] * pr, view.free[1] * pr]);
    let wired = 0;
    for (let k = 0; k < atlasState.cables.length; k++) wired += atlasState.cables[k];
    // The ending: a wave wakes the whole brain, then most of its light leaves for the stars.
    u.uEnd.value = weights.end;
    if (state.section !== 'end') { if (weights.end < 0.05) wake = -1; } else wake = wake < 0 ? 0 : wake + dt;
    u.uWake.value = wake < 0 ? -1 : snap ? 30 : wake;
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
    const idle = performance.now() / 1000 - view.lastInput > 4 && !state.play;
    if (idle && view.focus < 0 && !state.reduced && !state.explore && weights.brain > 0.9 && u.uIntro.value >= 1) view.yaw += dt * 0.07 * state.tempo;

    // Blend the camera between the pose of each scene.
    const portrait = camera.aspect < 0.85;
    const fit = clamp(0.9 / camera.aspect, 1, 1.85);
    const lockedYaw = Math.PI * 2 * Math.round(view.yaw / (Math.PI * 2));
    const endYaw = lockedYaw - 0.55;
    // Each scene adds its own pose, weighted by how much it is in view (no tables are built per frame).
    goal.fill(0);
    const [tx, ty, tz] = view.target;
    // Being played or charged, the brain comes to the middle of the screen and fills more of it.
    const centre = state.play || state.kino;
    // In the cinema on a wide screen the brain stands smaller: its sentence runs below it.
    aim(weights.brain, view.yaw, view.pitch, view.dist * fit * (state.kino && !portrait ? 1.2 : centre ? 0.93 : 0.99), 0, 0, 0,
      centre || portrait ? 0 : 0.215, centre ? (portrait ? -0.06 : 0.02) : portrait ? -0.14 : 0);
    // The atlas sits between its two panels; on a phone above the lower one.
    // The path of sight reaches out to the eyes: between the two panels it needs more room.
    const eyes = !portrait && view.focus < 0 && atlasState.cablePick === SIGHT && atlasState.cables[SIGHT] === 1;
    const back = wired > 2 ? (portrait ? 1.15 : 1.34) : portrait && wired ? 1.25 : 1;
    aim(weights.atlas, view.yaw, view.pitch, view.dist * fit * (portrait ? 0.97 : 1.08) * (1 - 0.24 * u.uPeel.value) * (eyes ? Math.max(back, 1.4) : back),
      tx, ty, tz + (eyes ? 0.25 : 0), 0, portrait ? (view.focus >= 0 ? -0.22 : -0.13) : 0);
    const sway = state.reduced ? 0 : Math.sin(state.time * 0.12) * 0.16;
    const journeyYaw = lockedYaw + 1.42 + sway; // from the left
    // On a tall screen everything down to the hand has to fit above the heading.
    aim(weights.journey, journeyYaw, 0.08, portrait ? 12.5 : 6.6, 0, portrait ? -0.35 : -0.14, 0.12, portrait ? 0 : 0.17, portrait ? -0.275 : 0.02);
    // On a tall screen the messengers have only the band above their text: the whole gap, with the
    // receptors, has to fit into it.
    const above = portrait && view.chem;
    aim(weights.synapse, lockedYaw, 0.04, above ? 9.4 : lerp(10.5, 4.8, view.synapseProgress) * (portrait ? 1.35 : 1), 0, above ? 0.05 : 0, 0,
      portrait ? 0 : 0.18, above ? -0.27 : portrait ? -0.14 : 0);
    aim(weights.memory, lockedYaw, 0, 8, 0, 0, 0, 0, 0);
    aim(weights.grow, lockedYaw, 0.22, 7, 0, -0.6, 0, 0, 0);
    aim(weights.waves, lockedYaw, 0.3, 7.2 * (portrait ? 1.2 : 1), 0, -0.9, 0, 0, 0);
    // The ending: centred, in the upper part of the screen, so the words stay below the stem.
    aim(weights.end, lockedYaw - 0.55, 0.08, portrait ? 8 : 6.8, 0, -0.2, -0.1, 0, portrait ? -0.16 : -0.18);
    // In the cinema no panel stands beside the brain: it stays in the middle.
    // Higher up on a wide screen, so the sentence stands clear below the brain.
    if (state.kino) { goal[6] = 0; goal[7] = portrait ? 0 : -0.125 * weights.brain; }
    // Straight after the film the camera is already where it belongs.
    const hurry = settling;
    settling = false;
    for (let i = 0; i < POSE.length; i++) pose[POSE[i]] = damp(pose[POSE[i]], goal[i], hurry ? 1000 : rate(u.uIntro.value < 1 ? 1.3 : 3.2), hurry ? 1 : dt);
    const cp = Math.cos(pose.pitch);
    camera.position.set(pose.x + Math.sin(pose.yaw) * cp * pose.dist, pose.y + Math.sin(pose.pitch) * pose.dist, pose.z + Math.cos(pose.yaw) * cp * pose.dist);
    camera.lookAt(pose.x, pose.y, pose.z);
    camera.setViewOffset(width, height, -pose.shiftX * width, -pose.shiftY * height, width, height);
    camera.updateMatrixWorld();
    stale = true;

    // Keep the additive glow from burning out where points crowd together.
    tempest.update(dt, quality.level, weights.brain);
    bloom.strength = lerp(0.45, 0.35, weights.synapse) + u.uCharge.value * 0.1 + u.uRainbow.value * 0.08;
    dust.rotation.y = state.time * 0.008;
    synapse.update(sim, weights.synapse);
    // Behind the sections that do not show it, the picture is hidden and nothing is drawn.
    if (state.section !== 'off' || weights.off < 0.97) { composer.render(dt); renders++; }
  }
  let renders = 0;

  /** Screen position of a point in brain space, in CSS pixels. */
  function project(x, y, z, out = {}) {
    projected.set(x, y, z).project(camera);
    out.x = (projected.x + 1) / 2 * width;
    out.y = (1 - projected.y) / 2 * height;
    out.z = projected.z;
    return out;
  }

  /** Nearest neuron under the pointer, preferring the front of the brain. */
  function pick(px, py, radius = 18) {
    let best = -1, bestScore = Infinity;
    const points = neurons();
    for (let i = 0; i < points.length; i++) {
      const d = Math.hypot(points[i].x - px, points[i].y - py);
      if (d < radius && d + points[i].depth * 6 < bestScore) { bestScore = d + points[i].depth * 6; best = i; }
    }
    return best;
  }

  /** Screen positions of the neurons closest to a point, for the pointer threads. */
  const found = [], best = [], score = [];
  const nearest = (px, py, count) => {
    for (let i = 0; i < count; i++) { best[i] = null; score[i] = Infinity; }
    for (const p of neurons()) {
      const d = Math.hypot(p.x - px, p.y - py);
      if (d > 200) continue;
      const sector = Math.min(count - 1, Math.floor((Math.atan2(p.y - py, p.x - px) / (Math.PI * 2) + 0.5) * count));
      const off = Math.abs(d - 115); // one neuron per direction, at arm's length
      if (off < score[sector]) { score[sector] = off; best[sector] = p; }
    }
    found.length = 0;
    for (let i = 0; i < count; i++) if (best[i]) found.push(best[i]);
    return found;
  };

  /** The structure drawn closest to a point of the screen. Peeled away, only the deep ones answer. */
  const spot = {};
  function pickStructure(px, py, radius = 26) {
    let best = -1, bestScore = radius;
    for (let s = 0; s < STRUCTURES.length; s++) {
      const shown = atlasState.selected === s || (STRUCTURES[s].deep ? atlasState.peel > 0.3 : atlasState.peel < 0.7);
      if (!shown) continue;
      for (const [x, y, z] of atlas.samples[s]) {
        project(x, y, z, spot);
        // Of two areas on top of one another the smaller one wins.
        const score = Math.hypot(spot.x - px, spot.y - py) + (s < 3 ? 6 : 0);
        if (score < bestScore) { bestScore = score; best = s; }
      }
    }
    return best;
  }

  return { brain, atlas, tempest, setStage, settle, borrow, get geometries() { return renderer.info.memory.geometries; }, get stage() { return stage; }, update, pick, pickStructure, project, nearest, watchQuality, quality, camera, get renders() { return renders; } };
}
