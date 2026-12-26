// Vesicles, neurotransmitters and receptors drawn inside the gap.
import * as THREE from 'three';
import { PALETTE } from './config.js';
import { sim } from './synapse.js';
import { spriteVertex, dotFragment } from './shaders.js';

const RING = 34;   // points that make up one vesicle shell
const CUP = 22;    // points that make up one receptor

export function createSynapseVisuals(uPx) {
  const total = sim.vesicles.length * (RING + 1) + sim.molecules.length + sim.receptors.length * (CUP + 1) + 60;
  const pos = new Float32Array(total * 3), col = new Float32Array(total * 3), size = new Float32Array(total), alpha = new Float32Array(total);
  const geo = new THREE.BufferGeometry();
  for (const [k, a, s] of [['position', pos, 3], ['aCol', col, 3], ['aSize', size, 1], ['aAlpha', alpha, 1]]) {
    geo.setAttribute(k, new THREE.BufferAttribute(a, s).setUsage(THREE.DynamicDrawUsage));
  }
  const uAll = { value: 0 };
  const points = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms: { uPx, uAll }, vertexShader: spriteVertex, fragmentShader: dotFragment,
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
  }));
  points.frustumCulled = false;
  const [coral, cyan, yellow, violet, magenta] = PALETTE.map((c) => new THREE.Color(c));

  let i = 0;
  const put = (x, y, z, c, s, a) => {
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    size[i] = s; alpha[i] = a; i++;
  };

  const messenger = new THREE.Color();
  function update(s, weight) {
    points.visible = weight > 0.02;
    if (!points.visible) return;
    uAll.value = weight * weight;
    i = 0;
    messenger.set(s.chem.color);
    const grain = 0.05 * s.chem.size;
    for (const v of s.vesicles) {
      const [x, y, z] = v.pos;
      for (let k = 0; k < RING; k++) {
        const a = k / RING * Math.PI * 2;
        put(x + Math.cos(a) * 0.105, y + Math.sin(a) * 0.105, z, v.busy ? messenger : magenta, 0.03, 1);
      }
      put(x, y, z, messenger, v.busy ? 0.36 : 0.18, v.busy ? 0.8 : 0.45);
    }
    for (const m of s.molecules) put(m.p[0], m.p[1], m.p[2], messenger, m.on ? grain : 0, m.on ? 1 : 0);
    for (const r of s.receptors) {
      const [x, y, z] = r.pos;
      for (let k = 0; k < CUP; k++) {
        const a = Math.PI + k / (CUP - 1) * Math.PI; // open towards the gap
        put(x + Math.cos(a) * 0.11, y + 0.06 + Math.sin(a) * 0.14, z, r.lit > 0.1 ? messenger : cyan, 0.034 + r.lit * 0.026, 1);
      }
      put(x, y, z, r.lit > 0.1 ? (s.chem.sign < 0 ? cyan : coral) : violet, 0.17 + r.lit * 0.2, 0.2 + r.lit * 0.35);
    }
    // The spike leaving the receiving neuron after it fires.
    for (let k = 0; k < 60; k++) {
      const down = (1 - s.flash) * 3.2 - k * 0.025;
      const on = s.flash > 0 && down > 0;
      put(Math.sin(k) * 0.12, -1.3 - down, Math.cos(k * 1.7) * 0.12, yellow, on ? 0.16 - k * 0.002 : 0, on ? s.flash : 0);
    }
    for (const a of Object.values(geo.attributes)) a.needsUpdate = true;
  }

  return { group: points, update };
}
