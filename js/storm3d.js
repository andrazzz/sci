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

  // Lightning: room for one bolt into every neuron, filled when the storm breaks.
  const most = graph.nodes.length * (PIECES + 3) * 2;
  const position = new Float32Array(most * 3), born = new Float32Array(most), colour = new Float32Array(most * 3);
  const boltGeo = new THREE.BufferGeometry();
  attribute(boltGeo, 'position', position, 3);
  attribute(boltGeo, 'aBorn', born, 1);
  attribute(boltGeo, 'aCol', colour, 3);
  const boltUniforms = { uPx: uniforms.uPx, uSince: { value: -1 }, uPoint: { value: 0 }, uAll: { value: 1 } };
  const bolt = (point) => new THREE.ShaderMaterial({
    uniforms: { ...boltUniforms, uPoint: { value: point } }, ...glowing,
    vertexShader: `uniform float uPx, uSince, uPoint; attribute float aBorn; attribute vec3 aCol; varying vec3 vColor; varying float vAlpha;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        float a = uSince - aBorn;
        float hot = exp(-max(a, 0.0) * 5.0);
        gl_PointSize = max(1.0, uPx * (0.026 + hot * 0.06) / -mv.z);
        vColor = mix(aCol, vec3(1.0), hot * 0.75);
        vAlpha = step(0.0, a) * smoothstep(0.0, 0.05, a) * exp(-a * 1.25) * (uPoint > 0.5 ? 0.5 : 1.0);
      }`,
    fragmentShader: point ? dotFragment : 'varying vec3 vColor; varying float vAlpha; uniform float uAll; void main() { gl_FragColor = vec4(vColor, vAlpha); }',
  });
  const lines = new THREE.LineSegments(boltGeo, bolt(0));
  const beads = new THREE.Points(boltGeo, bolt(1));
  // A line is one pixel wide: two more, a hair apart, give a bolt its body.
  const thick = [1.006, 0.994].map((k) => {
    const copy = new THREE.LineSegments(boltGeo, lines.material);
    copy.scale.setScalar(k);
    return copy;
  });
  group.add(sparks, lines, beads, ...thick);
  group.traverse((o) => { o.frustumCulled = false; });
  group.visible = false;

  const tint = new THREE.Color();
  let vertices = 0;
  function segment(a, b, when, c) {
    if (vertices + 2 > most) return;
    for (const p of [a, b]) {
      position.set(p, vertices * 3);
      colour.set([c.r, c.g, c.b], vertices * 3);
      born[vertices] = when;
      vertices++;
    }
  }
  /** Branch out from a few neurons along their real connections; stronger storms reach further. */
  function strike(strength, start) {
    vertices = 0;
    const roots = 1 + Math.round(strength * 4);
    const reach = Math.round(3 + strength * 12);
    const seen = new Uint8Array(graph.nodes.length);
    let queue = [];
    for (let r = 0; r < roots; r++) {
      const i = (start + Math.floor(r * graph.nodes.length / roots)) % graph.nodes.length;
      seen[i] = 1;
      queue.push([i, 0]);
    }
    for (let head = 0; head < queue.length; head++) {
      const [i, depth] = queue[head];
      if (depth >= reach) continue;
      const from = graph.nodes[i];
      for (const j of from.out) {
        if (seen[j]) continue;
        seen[j] = 1;
        queue.push([j, depth + 1]);
        const to = graph.nodes[j];
        const when = depth * 0.075 + rand() * 0.06;
        const length = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
        tint.setHSL((j * 0.618) % 1 * 0.45 + 0.48, 1, 0.66);
        let last = [from.x, from.y, from.z];
        for (let s = 1; s <= PIECES; s++) {
          const u = s / PIECES, wild = s === PIECES ? 0 : length * 0.22;
          const next = [from.x + (to.x - from.x) * u + (rand() - 0.5) * wild, from.y + (to.y - from.y) * u + (rand() - 0.5) * wild, from.z + (to.z - from.z) * u + (rand() - 0.5) * wild];
          segment(last, next, when + u * 0.07, tint);
          // A twig that goes nowhere, as lightning does.
          if (s === 3 && rand() < 0.55) {
            let at = next;
            for (let k = 0; k < 3; k++) {
              const to2 = [at[0] * 1.05 + (rand() - 0.5) * 0.16, at[1] + (rand() - 0.5) * 0.16, at[2] * 1.05 + (rand() - 0.5) * 0.16];
              segment(at, to2, when + 0.05 + k * 0.03, tint);
              at = to2;
            }
          }
          last = next;
        }
      }
    }
    boltGeo.setDrawRange(0, vertices);
    for (const key in boltGeo.attributes) boltGeo.attributes[key].needsUpdate = true;
  }

  let struck = 0;
  return {
    group,
    get bolts() { return vertices / 2; },
    /** How strongly the lightning is drawn right now. */
    get shown() { return lines.visible && group.visible ? 1 : 0; },
    update(dt, level) {
      if (storm.since >= 0 && struck !== storm.flashes) { struck = storm.flashes; strike(storm.strength, storm.start); }
      const since = storm.since;
      const calm = state.reduced;
      const running = since >= 0 && since < LASTS;
      const s = storm.strength;
      uniforms.uCharge.value = damp(uniforms.uCharge.value, calm ? 0 : storm.charge, storm.charge > 0 ? 7 : 12, dt);
      // Thrown apart fast, held for a breath, drawn home slowly.
      uniforms.uBurst.value = running && !calm ? (0.25 + 0.75 * s) * ramp(0.45, 1.3, since) * (1 - ramp(1.9, LASTS - 0.1, since)) : 0;
      // With reduced motion only a soft glow of colour rises and fades.
      const colourful = running ? ramp(0, calm ? 1 : 0.35, since) * (1 - ramp(calm ? 1.6 : 2.4, LASTS, since)) * (0.45 + 0.55 * s) : 0;
      uniforms.uRainbow.value = Math.max(colourful * (calm ? 0.7 : 1), storm.charge * 0.3);
      boltUniforms.uSince.value = running && !calm ? since : -1;
      sparks.visible = uniforms.uCharge.value > 0.005;
      sparks.geometry.setDrawRange(0, level < 3 ? count : count >> 1);
      lines.visible = beads.visible = thick[0].visible = thick[1].visible = running && !calm;
      group.visible = sparks.visible || lines.visible;
      if (since >= LASTS) storm.since = -1;
    },
  };
}
