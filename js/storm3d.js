// The thought storm in 3D: sparks drawn into the charging brain, then branching lightning over the
// real graph of neurons and the burst into a many-coloured nebula.
import * as THREE from 'three';
import { graph } from './brain.js';
import { dotFragment } from './shaders.js';
import { state, storm } from './state.js';
import { rng, damp } from './util.js';

const SPARKS = 1600;
const PIECES = 6;            // a bolt between two neurons is this many jagged pieces
const LASTS = 4.6;           // seconds from the release until the brain is whole again
const ramp = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function createStormVisuals(uniforms) {
  const group = new THREE.Group();
  const glowing = { transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending };
  const attribute = (geometry, name, array, size) => geometry.setAttribute(name, new THREE.BufferAttribute(array, size));
  const rand = rng(71);

  // Sparks falling in from all around while the storm charges.
  const count = state.phone ? SPARKS / 2 : SPARKS;
  const home = new Float32Array(count * 3), seed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const u = rand() * 2 - 1, a = rand() * Math.PI * 2, s = Math.sqrt(1 - u * u);
    home.set([s * Math.cos(a), u, s * Math.sin(a)], i * 3);
    seed[i] = rand();
  }
  const sparkGeo = new THREE.BufferGeometry();
  attribute(sparkGeo, 'position', home, 3);
  attribute(sparkGeo, 'aSeed', seed, 1);
  const sparkUniforms = { uPx: uniforms.uPx, uTime: uniforms.uTime, uCharge: uniforms.uCharge };
  const sparks = new THREE.Points(sparkGeo, new THREE.ShaderMaterial({
    uniforms: sparkUniforms, fragmentShader: dotFragment, ...glowing,
    vertexShader: `uniform float uPx, uTime, uCharge; attribute float aSeed; varying vec3 vColor; varying float vAlpha;
      void main() {
        float f = fract(aSeed * 13.0 + uTime * (0.35 + aSeed * 0.5));
        float r = 0.5 + (1.0 - f * f) * 3.4;
        float a = f * 2.6 * (0.3 + uCharge);
        vec3 p = position * r;
        p.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.xz;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = max(1.0, uPx * (0.012 + 0.036 * f * uCharge) / -mv.z);
        vColor = 0.6 + 0.4 * cos(6.2832 * (aSeed + vec3(0.0, 0.67, 0.33)));
        vAlpha = smoothstep(0.0, 0.25, f) * smoothstep(1.0, 0.85, f) * uCharge * (0.35 + 0.65 * step(aSeed, 0.25 + uCharge * 0.75));
      }`,
  }));

  // Lightning: ribbons with a white-hot core inside a coloured halo, filled when the storm breaks.
  // Each segment is a quad that faces the screen; its ends are round, so joints leave no gaps.
  const most = graph.nodes.length * (PIECES + 3) + 900;
  const from = new Float32Array(most * 12), to = new Float32Array(most * 12), colour = new Float32Array(most * 12);
  const corner = new Float32Array(most * 8), born = new Float32Array(most * 4), wide = new Float32Array(most * 4);
  const index = new Uint32Array(most * 6);
  for (let k = 0; k < most; k++) {
    corner.set([0, -1, 0, 1, 1, -1, 1, 1], k * 8);
    index.set([0, 1, 2, 2, 1, 3].map((i) => i + k * 4), k * 6);
  }
  const boltGeo = new THREE.BufferGeometry();
  attribute(boltGeo, 'position', from, 3);
  attribute(boltGeo, 'aTo', to, 3);
  attribute(boltGeo, 'aCol', colour, 3);
  attribute(boltGeo, 'aCorner', corner, 2);
  attribute(boltGeo, 'aBorn', born, 1);
  attribute(boltGeo, 'aWide', wide, 1);
  boltGeo.setIndex(new THREE.BufferAttribute(index, 1));
  const boltUniforms = { uPx: uniforms.uPx, uSince: { value: -1 }, uShow: { value: 0 } };
  const lines = new THREE.Mesh(boltGeo, new THREE.ShaderMaterial({
    uniforms: boltUniforms, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide,
    // The brightest wins: crossing bolts never add up to a white patch.
    blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    vertexShader: `uniform float uPx, uSince, uShow; attribute vec3 aTo, aCol; attribute vec2 aCorner; attribute float aBorn, aWide;
      varying vec3 vColor; varying float vAlpha, vLength, vHalf; varying vec2 vAt;
      void main() {
        vec4 va = modelViewMatrix * vec4(position, 1.0), vb = modelViewMatrix * vec4(aTo, 1.0);
        vec4 a = projectionMatrix * va, b = projectionMatrix * vb;
        float tall = uPx * 2.0 / projectionMatrix[1][1];
        vec2 screen = vec2(tall * projectionMatrix[1][1] / projectionMatrix[0][0], tall);
        vec2 pa = a.xy / a.w * screen * 0.5, pb = b.xy / b.w * screen * 0.5;
        float len = length(pb - pa);
        vec2 dir = len > 0.01 ? (pb - pa) / len : vec2(1.0, 0.0);
        float age = uSince - aBorn;
        float hot = exp(-max(age, 0.0) * 2.0);
        // The strike, then the ember: it leaves the root a moment later and travels on along the bolts.
        float strike = step(0.0, age) * smoothstep(0.0, 0.12, age) * exp(-age * 1.0);
        float late = uSince - 0.7 - aBorn * 2.6;
        float ember = 0.85 * exp(-late * late * 18.0) * (1.0 - smoothstep(2.6, 3.4, uSince));
        float light = max(strike, ember);
        // A dying bolt grows thin: a broad faint one would lie over the points as a grey smear.
        float half_ = max(1.5, uPx * aWide * (0.2 + 0.8 * smoothstep(0.1, 0.8, light)) * (1.0 + hot * 0.25 + ember * 0.35) / -(aCorner.x < 0.5 ? va.z : vb.z));
        vec2 p = mix(pa, pb, aCorner.x) + dir * half_ * (aCorner.x * 2.0 - 1.0) + vec2(-dir.y, dir.x) * half_ * aCorner.y;
        float w = mix(a.w, b.w, aCorner.x);
        gl_Position = vec4(p / screen * 2.0 * w, mix(a.z, b.z, aCorner.x), w);
        vAt = vec2(aCorner.x < 0.5 ? -half_ : len + half_, aCorner.y * half_);
        vLength = len; vHalf = half_;
        vColor = mix(aCol, vec3(1.0), hot * 0.35);
        vAlpha = smoothstep(0.08, 0.55, light) * uShow;
      }`,
    fragmentShader: `varying vec3 vColor; varying float vAlpha, vLength, vHalf; varying vec2 vAt;
      void main() {
        float d = length(vec2(vAt.x - clamp(vAt.x, 0.0, vLength), vAt.y)) / vHalf;
        float core = 1.0 - smoothstep(0.12, 0.3, d);
        float halo = 0.7 * pow(max(0.0, 1.0 - d), 1.6);
        vec3 c = mix(vColor, vec3(0.97, 0.96, 1.0), core * 0.9);
        gl_FragColor = vec4(c * min(1.0, core + halo) * vAlpha, 1.0);
      }`,
  }));
  group.add(sparks, lines);
  group.traverse((o) => { o.frustumCulled = false; });
  group.visible = false;

  const tint = new THREE.Color();
  let segments = 0;
  function segment(a, b, when, later, width, c) {
    if (segments >= most) return;
    for (let v = 0; v < 4; v++) {
      const at = segments * 4 + v;
      from.set(a, at * 3);
      to.set(b, at * 3);
      colour.set([c.r, c.g, c.b], at * 3);
      born[at] = v < 2 ? when : later;
      wide[at] = width;
    }
    segments++;
  }
  /** A jagged line from a to b; returns the points it went through. */
  function jagged(a, b, pieces, wild, when, takes, width, c) {
    const path = [a];
    const reach = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * wild;
    for (let s = 1; s <= pieces; s++) {
      const u = s / pieces, off = s === pieces ? 0 : reach * (s % 2 ? 1 : 0.55);
      const next = [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * u + (rand() - 0.5) * off);
      segment(path.at(-1), next, when + takes * (s - 1) / pieces, when + takes * u, width, c);
      path.push(next);
    }
    return path;
  }
  /** A short side spark that goes nowhere, as lightning has them. */
  function twig(at, when, width, c) {
    let here = at;
    const way = [rand() - 0.5, rand() - 0.5, rand() - 0.5];
    for (let k = 0; k < 3; k++) {
      const next = [0, 1, 2].map((i) => here[i] + way[i] * 0.11 + (rand() - 0.5) * 0.09);
      segment(here, next, when + k * 0.03, when + (k + 1) * 0.03, width * (1 - k * 0.25), c);
      here = next;
    }
  }
  const spot = (i) => [graph.nodes[i].x, graph.nodes[i].y, graph.nodes[i].z];
  /**
   * The main strike runs along real connections from one neuron to the farthest it can reach; the
   * branches follow the neighbours of the neurons on the way. Stronger storms strike more often and
   * branch further.
   */
  function strike(strength, start) {
    segments = 0;
    const count = graph.nodes.length;
    const seen = new Uint8Array(count);
    // Even a short press gets two strikes with branches of their own.
    const strikes = 2 + Math.round(strength);
    const spread = 2 + Math.round(strength);
    const reach = Math.round(5 + strength * 7);
    for (let r = 0; r < strikes; r++) {
      const root = (start + Math.floor(r * count / strikes)) % count;
      // Which way every neuron is reached from the root.
      const before = new Int32Array(count).fill(-1), queue = [[root, 0]];
      before[root] = root;
      let far = root, best = 0;
      for (let head = 0; head < queue.length; head++) {
        const [i, depth] = queue[head];
        const d = Math.hypot(...spot(i).map((v, k) => v - spot(root)[k]));
        if (d > best) { best = d; far = i; }
        if (depth >= reach) continue;
        for (const j of graph.nodes[i].out) if (before[j] < 0) { before[j] = i; queue.push([j, depth + 1]); }
      }
      const trunk = [far];
      while (trunk[0] !== root) trunk.unshift(before[trunk[0]]);
      const scale = r ? 0.7 : 1, wait = r * 0.09;
      tint.setHSL(r ? (0.78 + r * 0.13) % 1 : 0.55, 1, 0.62);
      trunk.forEach((i) => { seen[i] = 1; });
      trunk.slice(1).forEach((j, step) => {
        const path = jagged(spot(trunk[step]), spot(j), PIECES + 2, 0.3, wait + step * 0.05, 0.05, 0.085 * scale, tint);
        if (rand() < 0.75) twig(path[2 + Math.floor(rand() * (PIECES - 2))], wait + step * 0.05 + 0.04, 0.03 * scale, tint);
      });
      // Branches: out from the trunk, neighbour by neighbour, thinner the further they go.
      const branches = trunk.map((i, step) => [i, 0, step * 0.05]);
      for (let head = 0; head < branches.length; head++) {
        const [i, depth, when] = branches[head];
        if (depth >= spread) continue;
        let taken = 0;
        for (const j of graph.nodes[i].out) {
          if (seen[j] || taken >= (depth ? 2 : 3)) continue;
          seen[j] = 1; taken++;
          tint.setHSL((0.5 + ((j * 0.618) % 1) * 0.42) % 1, 1, 0.6);
          const later = when + 0.06 + rand() * 0.04;
          const path = jagged(spot(i), spot(j), PIECES, 0.24, wait + when, later - when, [0.046, 0.03, 0.022][Math.min(depth, 2)] * scale, tint);
          if (rand() < 0.3) twig(path[3], wait + when + 0.04, 0.018 * scale, tint);
          branches.push([j, depth + 1, later]);
        }
      }
      // A knot of light where the strike begins and where it lands.
      tint.setHSL(0.55, 1, 0.7);
      segment(spot(root), spot(root), wait, wait, 0.2 * scale, tint);
      segment(spot(far), spot(far), wait + trunk.length * 0.05, wait + trunk.length * 0.05, 0.17 * scale, tint);
    }
    boltGeo.setDrawRange(0, segments * 6);
    for (const key in boltGeo.attributes) boltGeo.attributes[key].needsUpdate = true;
  }

  let struck = 0;
  return {
    group,
    get bolts() { return segments; },
    /** How strongly the lightning is drawn right now. */
    get shown() { return lines.visible && group.visible ? boltUniforms.uShow.value : 0; },
    /** `home`: how much of the picture the brain of the first page is (0..1). */
    update(dt, level, home) {
      if (storm.since >= 0 && struck !== storm.flashes) { struck = storm.flashes; strike(storm.strength, storm.start); }
      const since = storm.since;
      const calm = state.reduced;
      const running = since >= 0 && since < LASTS;
      const s = storm.strength;
      // Elsewhere the storm would lie over pictures that show what is really known: it fades out.
      const here = ramp(0.6, 0.97, home);
      uniforms.uCharge.value = damp(uniforms.uCharge.value, calm ? 0 : storm.charge * here, storm.charge > 0 ? 7 : 12, dt);
      // While the strike stands, the points around it step back.
      uniforms.uStrike.value = running && !calm ? ramp(0, 0.45, since) * (1 - ramp(1.1, 2.6, since)) * here : 0;
      // Thrown apart fast, held for a breath, drawn home slowly.
      uniforms.uBurst.value = running && !calm ? (0.25 + 0.75 * s) * ramp(0.75, 1.6, since) * (1 - ramp(2.1, LASTS - 0.1, since)) * here : 0;
      // With reduced motion only a soft glow of colour rises and fades.
      const colourful = running ? ramp(0, calm ? 1 : 0.35, since) * (1 - ramp(calm ? 1.6 : 2.4, LASTS, since)) * (0.45 + 0.55 * s) : 0;
      uniforms.uRainbow.value = Math.max(colourful * (calm ? 0.7 : 1), storm.charge * 0.3);
      boltUniforms.uSince.value = running && !calm ? since : -1;
      boltUniforms.uShow.value = here;
      sparks.visible = uniforms.uCharge.value > 0.005;
      sparks.geometry.setDrawRange(0, level < 3 ? count : count >> 1);
      lines.visible = running && !calm && here > 0.01;
      group.visible = sparks.visible || lines.visible;
      if (since >= LASTS) storm.since = -1;
    },
  };
}
