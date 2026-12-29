// The opening film as one continuous flight: a night sea, the lighthouse, its window, Vida's face,
// her eye and, through the pupil, the brain that assembles. Everything is points and threads.
//
// The film is laid out in a frame of its own whose origin is where the page's camera stands when the
// film is over and whose -z looks at the brain, so that the flight ends exactly in the page's view.
import * as THREE from 'three';
import { CAMERA, PALETTE } from './config.js';
import { state } from './state.js';
import { clamp, lerp, rng } from './util.js';
import { homePose } from './scene.js';

export const LENGTH = 17;
const WINDOW_Z = 46.7;   // the front of the lighthouse
const SEA_Y = -9;
const EZ = 16;           // the plane of the eye that is flown into
const EYE = [0.78, 0.3]; // where that eye sits in the face
const LAMP = [0, 6, 44.5];
const BEAM_PERIOD = 4.5; // seconds for one turn of the light: far below two flashes a second

const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---- One material for everything: points and lines that fade, sway, follow the sea or open ----
const VERTEX = /* glsl */`
uniform float uTime, uPx, uAlpha, uBeam, uOpen, uSweep, uDpr;
attribute vec3 aCol;
attribute float aAlpha, aSize, aPhase;
#ifdef LID
attribute vec3 aOpen;
#endif
varying vec3 vColor;
varying float vAlpha;
float wave(vec2 p, float t) {
  return sin(p.x * 0.19 + t * 0.9) * 0.55 + sin(p.y * 0.27 - t * 1.15 + p.x * 0.07) * 0.6
    + sin(p.x * 0.63 + p.y * 0.51 + t * 1.7) * 0.18;
}
void main() {
  vec3 p = position;
  vec3 col = aCol;
  float alpha = aAlpha;
  float size = aSize;
#ifdef SKY
  p += cameraPosition;
  alpha *= 0.65 + 0.35 * sin(uTime * (0.6 + fract(aPhase * 7.3) * 1.6) + aPhase * 90.0);
#endif
#ifdef SEA
  float h = wave(p.xz, uTime);
  p.y += h;
  float crest = smoothstep(0.1, 1.2, h);
  col = mix(col, vec3(0.25, 0.9, 1.0), crest * 0.75);
  alpha *= 0.55 + crest * 0.9;
  // The light of the tower lies on the water where the beam points.
  vec2 from = p.xz - vec2(0.0, 44.5);
  float a = atan(from.y, from.x) - uBeam;
  float off = min(abs(atan(sin(a), cos(a))), abs(atan(sin(a + 3.14159), cos(a + 3.14159))));
  float lit = exp(-off * off * 38.0) * exp(-length(from) * 0.012);
  col = mix(col, vec3(1.0, 0.78, 0.42), min(1.0, lit * 1.2));
  alpha += lit * 0.4;
  size *= 1.0 + lit * 0.25;
  // A broken path of moonlight.
  float path = exp(-sq((p.x + 38.0 - p.z * 0.12) * 0.11)) * smoothstep(0.2, 1.0, fract(aPhase * 11.0 + sin(uTime * 2.0 + aPhase * 60.0) * 0.2));
  col += path * vec3(0.35, 0.4, 0.55);
  alpha += path * 0.25;
#endif
#ifdef HAIR
  p.x += sin(uTime * 0.7 + aPhase * 6.0 + p.y * 1.3) * 0.07 * min(1.0, aPhase);
  p.y += cos(uTime * 0.5 + aPhase * 4.0 + p.x) * 0.045 * min(1.0, aPhase);
  float run = fract(aPhase * 0.37 - uTime * 0.16);
  alpha *= 0.55 + 1.1 * exp(-sq((run - 0.5) * 9.0));
#endif
#ifdef LID
  p = mix(position, aOpen, uOpen);
  p.z += sin(uTime * 0.9 + p.x * 3.0) * 0.004;
#endif
#ifdef IRIS
  // The light of the tower still circles in there.
  float ang = atan(p.y - float(EYE_Y), p.x - float(EYE_X)) - uSweep;
  float near = exp(-sq(atan(sin(ang), cos(ang)) * 1.7));
  col += near * vec3(0.55, 0.42, 0.16);
  alpha *= 0.75 + near * 0.9;
#endif
#ifdef TUNNEL
  float flow = fract(aPhase + uTime * 0.55);
  alpha *= 0.3 + 1.4 * exp(-sq((flow - 0.5) * 6.0));
#endif
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float d = max(0.02, -mv.z);
  gl_PointSize = clamp(uPx * size / d, 1.0 * uDpr, 34.0 * uDpr);
  // Very close things step out of the way instead of filling the screen.
  vAlpha = alpha * uAlpha * smoothstep(0.03, 0.5, d);
  vColor = col;
}
`;
const HEAD = 'float sq(float x) { return x * x; }\n';
const DOT = /* glsl */`
varying vec3 vColor;
varying float vAlpha;
void main() {
#ifdef ROUND
  float d = length(gl_PointCoord - 0.5) * 2.0;
  gl_FragColor = vec4(vColor, smoothstep(1.0, 0.1, d) * vAlpha);
#else
  gl_FragColor = vec4(vColor, vAlpha);
#endif
}
`;

/** Collects the vertices of one set of points or line segments. */
function collector(withOpen) {
  const pos = [], col = [], alpha = [], size = [], phase = [], open = [];
  const colour = new THREE.Color();
  const add = (p, c, a, s = 0.05, ph = 0, o = p) => {
    colour.set(c);
    pos.push(p[0], p[1], p[2]); col.push(colour.r, colour.g, colour.b);
    alpha.push(a); size.push(s); phase.push(ph);
    if (withOpen) open.push(o[0], o[1], o[2]);
  };
  /** A polyline as separate segments. */
  const line = (points, c, a, ph = 0, opened) => {
    const fixed = typeof c === 'string';
    for (let i = 1; i < points.length; i++) {
      for (const k of [i - 1, i]) add(points[k], fixed ? c : c(k / (points.length - 1)), typeof a === 'number' ? a : a(k / (points.length - 1)), 0, ph, opened ? opened[k] : points[k]);
    }
  };
  const geometry = () => {
    const g = new THREE.BufferGeometry();
    const set = (name, array, n) => g.setAttribute(name, new THREE.BufferAttribute(Float32Array.from(array), n));
    set('position', pos, 3); set('aCol', col, 3); set('aAlpha', alpha, 1); set('aSize', size, 1); set('aPhase', phase, 1);
    if (withOpen) set('aOpen', open, 3);
    return g;
  };
  return { add, line, geometry, get count() { return alpha.length; } };
}

export function createFilm(kit) {
  const phone = state.phone;
  const rand = rng(2191);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, 0.01, 900);
  const world = new THREE.Group();
  scene.add(world);
  const owned = []; // everything to be released afterwards

  const shared = {
    uTime: { value: 0 }, uPx: { value: 800 }, uDpr: { value: 1 }, uBeam: { value: 0 }, uOpen: { value: 0 }, uSweep: { value: 0 },
  };
  function material(alpha, defines, round) {
    const m = new THREE.ShaderMaterial({
      uniforms: { ...shared, uAlpha: alpha }, defines: { ...defines, ...(round ? { ROUND: '' } : {}) },
      vertexShader: HEAD + VERTEX, fragmentShader: DOT,
      transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    });
    owned.push(m);
    return m;
  }
  function draw(bag, alpha, defines = {}, asLines = false) {
    if (!bag.count) return;
    const g = bag.geometry();
    owned.push(g);
    const object = asLines ? new THREE.LineSegments(g, material(alpha, defines, false)) : new THREE.Points(g, material(alpha, defines, true));
    if (defines.IRIS !== undefined || defines.TUNNEL !== undefined) object.renderOrder = 2;
    object.frustumCulled = false;
    world.add(object);
    return object;
  }
  const A = () => ({ value: 1 });
  const alphas = { sky: A(), sea: A(), tower: A(), window: A(), face: { value: 0 }, iris: { value: 0 }, tunnel: { value: 0 } };
  const blend = (a, b, t) => `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;

  // ---- Stars, the threads of constellations and the moon ----
  {
    const stars = collector(), threads = collector();
    const n = phone ? 900 : 2200;
    const placed = [];
    for (let i = 0; i < n; i++) {
      const az = rand() * Math.PI * 2, el = Math.asin(0.02 + Math.pow(rand(), 1.3) * 0.96);
      const p = [Math.sin(az) * Math.cos(el) * 500, Math.sin(el) * 500, Math.cos(az) * Math.cos(el) * 500];
      const big = rand() > 0.965;
      stars.add(p, big ? PALETTE[i % 5] : '#dfe6ff', big ? 1 : 0.3 + rand() * 0.5, big ? 3.4 + rand() * 2 : 0.7 + rand() * 1.1, rand());
      if (p[2] < -150 && p[1] > 40) placed.push(p);
    }
    for (let i = 0; i < placed.length; i += 3) {
      const a = placed[i];
      let best = null, d = 68;
      for (const b of placed) {
        const k = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
        if (k > 4 && k < d) { d = k; best = b; }
      }
      if (best) threads.line([a, best], '#8f7bff', 0.2, rand());
    }
    const moon = [-205, 92, -262];
    for (let r = 0; r < 22; r++) {
      const radius = 0.6 + r * 0.62, m = Math.floor(10 + r * 7);
      for (let k = 0; k < m; k++) {
        const a = k / m * Math.PI * 2 + r;
        stars.add([moon[0] + Math.cos(a) * radius, moon[1] + Math.sin(a) * radius, moon[2]], blend('#fff1cf', '#b69cff', r / 24), 0.5 + rand() * 0.3, 2.3, rand() * 0.02);
      }
    }
    for (let k = 0; k < 90; k++) {
      const a = rand() * Math.PI * 2, r = 16 + rand() * 24;
      stars.add([moon[0] + Math.cos(a) * r, moon[1] + Math.sin(a) * r, moon[2]], '#9c84ff', 0.12, 16, 0);
    }
    draw(stars, alphas.sky, { SKY: '' });
    draw(threads, alphas.sky, { SKY: '' }, true);
  }

  // ---- The sea: points, and threads running along the swell ----
  {
    const dots = collector(), threads = collector();
    const across = phone ? 110 : 230, deep = phone ? 90 : 170;
    const at = (i, j) => {
      const u = i / (across - 1) * 2 - 1, v = j / (deep - 1);
      return [Math.sign(u) * Math.pow(Math.abs(u), 1.5) * 190, SEA_Y, 175 - Math.pow(v, 1.25) * 330];
    };
    for (let j = 0; j < deep; j++) {
      for (let i = 0; i < across; i++) {
        const p = at(i, j);
        p[0] += (rand() - 0.5) * 1.3; p[2] += (rand() - 0.5) * 1.3;
        dots.add(p, blend('#3b2aa8', '#1f6fc4', rand()), 0.55 + rand() * 0.4, 0.2 + rand() * 0.14, rand());
      }
      if (j % 3) continue;
      const row = [];
      for (let i = 0; i < across; i++) row.push(at(i, j));
      threads.line(row, blend('#4b33c9', '#2aa6d8', (j % 9) / 9), 0.2, j / deep);
    }
    draw(dots, alphas.sea, { SEA: '' });
    draw(threads, alphas.sea, { SEA: '' }, true);
  }

  // ---- The cape and the lighthouse ----
  const beams = new THREE.Group();
  let lampGlow, windowGlow;
  {
    const dots = collector(), threads = collector();
    const radius = (y) => 3.15 - (y - SEA_Y) * 0.085;
    const at = (a, y, grow = 0) => [Math.sin(a) * (radius(y) + grow), y, 44.5 + Math.cos(a) * (radius(y) + grow)];
    const inWindow = (p) => p[2] > 45 && Math.abs(p[0]) < 1.02 && p[1] > -1.45 && p[1] < 1.6;
    const tint = (y) => (Math.floor((y - SEA_Y) / 2.6) % 2 ? '#ff6f61' : '#cfc3ff');
    for (let y = SEA_Y + 0.5; y < 4.4; y += 0.26) {
      const n = phone ? 70 : 150;
      const ring = [];
      for (let k = 0; k <= n; k++) {
        const a = k / n * Math.PI * 2, p = at(a, y);
        const front = 0.35 + 0.65 * Math.max(0, Math.cos(a - 0.35));
        if (!inWindow(p)) dots.add(p, tint(y), front * (0.55 + rand() * 0.45), 0.1, rand());
        ring.push(p);
      }
      if (Math.round((y - SEA_Y) / 0.26) % 5 === 0) for (let k = 1; k <= n; k++) if (!inWindow(ring[k]) && !inWindow(ring[k - 1])) threads.line([ring[k - 1], ring[k]], tint(y), 0.55);
    }
    for (let k = 0; k < 18; k++) {
      const a = k / 18 * Math.PI * 2;
      const rib = [];
      for (let y = SEA_Y + 0.5; y <= 4.4; y += 0.4) rib.push(at(a, y));
      for (let i = 1; i < rib.length; i++) if (!inWindow(rib[i]) && !inWindow(rib[i - 1])) threads.line([rib[i - 1], rib[i]], '#b7a4ff', 0.35 + 0.45 * Math.max(0, Math.cos(a)));
    }
    // The stair winding up inside shows through the walls.
    const stair = [];
    for (let i = 0; i <= 420; i++) {
      const y = SEA_Y + 0.6 + i / 420 * 12.6, a = i * 0.14;
      stair.push(at(a, y, -0.55));
    }
    for (let i = 1; i < stair.length; i++) if (!inWindow(stair[i])) threads.line([stair[i - 1], stair[i]], '#3ee6ff', 0.3);
    // Gallery, lantern room and dome.
    const circle = (y, r, c, a, n = 72) => {
      const ring = [];
      for (let k = 0; k <= n; k++) ring.push([Math.sin(k / n * Math.PI * 2) * r, y, 44.5 + Math.cos(k / n * Math.PI * 2) * r]);
      threads.line(ring, c, a);
      for (const p of ring) dots.add(p, c, a, 0.1, rand());
    };
    circle(4.5, 3.05, '#ffd84d', 0.8); circle(5.15, 3.0, '#cfc3ff', 0.55); circle(4.5, 2.2, '#cfc3ff', 0.5);
    circle(7.1, 1.75, '#ffd84d', 0.8); circle(7.7, 1.3, '#ff6f61', 0.7); circle(8.2, 0.7, '#ff6f61', 0.7);
    for (let k = 0; k < 24; k++) {
      const a = k / 24 * Math.PI * 2, s = Math.sin(a), c = Math.cos(a);
      threads.line([[s * 3, 4.5, 44.5 + c * 3], [s * 3, 5.15, 44.5 + c * 3]], '#cfc3ff', 0.5);
      if (k % 2) continue;
      threads.line([[s * 1.75, 4.5, 44.5 + c * 1.75], [s * 1.75, 7.1, 44.5 + c * 1.75], [s * 0.7, 8.2, 44.5 + c * 0.7], [0, 9, 44.5]], '#ffd84d', 0.45);
    }
    // Rocks: heaps of points and the sharp edges between them.
    const rocks = [];
    for (let i = 0; i < (phone ? 260 : 700); i++) {
      const a = rand() * Math.PI * 2, r = Math.pow(rand(), 0.6);
      const p = [Math.sin(a) * r * (13 + rand() * 4), SEA_Y - 0.6 + Math.pow(1 - r, 0.7) * 3.6 * (0.5 + rand() * 0.8), 44 + Math.cos(a) * r * 8];
      rocks.push(p);
      dots.add(p, blend('#6a4ad0', '#ff6f9a', rand() * 0.6), 0.55, 0.14 + rand() * 0.16, rand());
    }
    for (let i = 0; i < rocks.length; i++) {
      let joined = 0;
      for (let j = i + 1; j < rocks.length && joined < 3; j++) {
        if (Math.hypot(rocks[i][0] - rocks[j][0], rocks[i][1] - rocks[j][1], rocks[i][2] - rocks[j][2]) < 2.6) { threads.line([rocks[i], rocks[j]], '#7d5ee8', 0.22); joined++; }
      }
    }
    draw(dots, alphas.tower, {});
    draw(threads, alphas.tower, {}, true);

    // The window: an arch of warm light.
    const frameDots = collector(), frameLines = collector();
    for (const [grow, a] of [[0, 1], [0.09, 0.75], [0.2, 0.4]]) {
      const w = 0.9 + grow, frame = [[-w, -1.35 - grow, WINDOW_Z], [-w, 0.55, WINDOW_Z]];
      for (let k = 0; k <= 24; k++) frame.push([-Math.cos(k / 24 * Math.PI) * w, 0.55 + Math.sin(k / 24 * Math.PI) * w, WINDOW_Z]);
      frame.push([w, -1.35 - grow, WINDOW_Z], [-w, -1.35 - grow, WINDOW_Z]);
      frameLines.line(frame, '#ffd84d', a);
      for (let i = 1; i < frame.length; i++) {
        const [p, q] = [frame[i - 1], frame[i]];
        const steps = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.07);
        for (let s = 0; s < steps; s++) frameDots.add([lerp(p[0], q[0], s / steps), lerp(p[1], q[1], s / steps), WINDOW_Z], '#ffd84d', a * 0.7, 0.05, rand());
      }
    }
    draw(frameDots, alphas.window, {});
    draw(frameLines, alphas.window, {}, true);

    const soft = collector();
    soft.add(LAMP, '#ffd84d', 0.85, 2.6); soft.add(LAMP, '#fff3c4', 0.8, 1); soft.add(LAMP, '#ff9d42', 0.2, 6);
    lampGlow = draw(soft, alphas.tower);
    const warm = collector();
    warm.add([0, 0, WINDOW_Z - 0.3], '#ff9d42', 0.22, 2.6); warm.add([0, -0.2, WINDOW_Z - 0.3], '#ffd84d', 0.12, 1.3);
    windowGlow = draw(warm, { value: 1 });
    for (const o of [lampGlow, windowGlow]) o.material.vertexShader = o.material.vertexShader.replace('34.0 * uDpr', '420.0 * uDpr');

    // Two beams of light, turning.
    const beamMaterial = new THREE.ShaderMaterial({
      uniforms: { uAlpha: alphas.tower, uTime: shared.uTime },
      vertexShader: 'varying vec2 vUv; varying vec3 vN, vV; void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
      fragmentShader: `uniform float uAlpha, uTime; varying vec2 vUv; varying vec3 vN, vV;
        void main() {
          float side = abs(dot(normalize(vN), normalize(vV)));
          float along = vUv.y;
          float dust = 0.85 + 0.15 * sin(vUv.x * 62.0 + uTime * 1.6) * sin(along * 40.0 - uTime * 3.0);
          float a = pow(side, 1.6) * pow(along, 1.7) * 0.34 * dust * smoothstep(1.0, 8.0, length(vV));
          gl_FragColor = vec4(mix(vec3(1.0, 0.66, 0.3), vec3(1.0, 0.92, 0.66), along), a * uAlpha);
        }`,
      transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    const cone = new THREE.ConeGeometry(6.5, 75, 40, 1, true);
    cone.translate(0, -37.5, 0);      // the tip at the lamp
    cone.rotateZ(Math.PI / 2);        // pointing along +x
    owned.push(cone, beamMaterial);
    for (const turn of [0, Math.PI]) {
      const m = new THREE.Mesh(cone, beamMaterial);
      m.rotation.y = turn;
      m.frustumCulled = false;
      beams.add(m);
    }
    beams.position.set(...LAMP);
    world.add(beams);
  }

  // ---- Vida: a face drawn as a scan in contour lines, hair spread around it, one eye that opens ----
  const eyeAt = [0, 0, EZ];
  {
    const g = (x, y, cx, cy, sx, sy) => Math.exp(-(((x - cx) / sx) ** 2) - (((y - cy) / sy) ** 2));
    const halfWidth = (y) => (y > 0.3 ? 1.92 * Math.sqrt(Math.max(0, 1 - ((y - 0.3) / 2.25) ** 2))
      : 1.92 * Math.pow(Math.max(0, 1 - ((0.3 - y) / 2.72) ** 2.5), 0.6));
    const depth = (x, y) => {
      const w = halfWidth(y) + 0.001;
      let z = 1.15 * Math.sqrt(Math.max(0, 1 - (x / (w * 1.04)) ** 2));
      z += 0.5 * g(x, y, 0, -0.42, 0.2, 0.26) + 0.28 * Math.exp(-((x / 0.14) ** 2)) * smooth(-0.6, -0.2, y) * (1 - smooth(0.4, 0.9, y));
      z += 0.16 * (g(x, y, -0.8, 0.72, 0.55, 0.16) + g(x, y, 0.8, 0.72, 0.55, 0.16));
      z -= 0.3 * (g(x, y, -EYE[0], 0.3, 0.45, 0.3) + g(x, y, EYE[0], 0.3, 0.45, 0.3));
      z += 0.14 * (g(x, y, -1.05, -0.35, 0.45, 0.4) + g(x, y, 1.05, -0.35, 0.45, 0.4));
      z += 0.17 * g(x, y, 0, -1.17, 0.42, 0.11) + 0.15 * g(x, y, 0, -1.45, 0.34, 0.11) - 0.09 * g(x, y, 0, -1.31, 0.45, 0.045);
      z += 0.2 * g(x, y, 0, -2.0, 0.45, 0.3);
      return z - 0.95; // the eyes lie on the plane z = 0 of the face
    };
    // Face coordinates to the film: the opening eye on the axis.
    const place = (x, y, lift = 0) => [x - EYE[0], y - EYE[1], EZ + depth(x, y) + lift - depth(EYE[0], EYE[1])];
    const flat = (x, y, z = 0) => [x - EYE[0], y - EYE[1], EZ + z];
    eyeAt[0] = 0; eyeAt[1] = 0;

    const skin = collector(), lines = collector(), hair = collector(), hairDots = collector();
    const inEye = (x, y) => [-1, 1].some((s) => ((x - s * EYE[0]) / 0.55) ** 2 + ((y - EYE[1]) / 0.3) ** 2 < 1);
    const rows = phone ? 56 : 84, steps = phone ? 90 : 150;
    for (let j = 0; j <= rows; j++) {
      const y = -2.38 + j / rows * 4.92, w = halfWidth(y);
      if (w <= 0.02) continue;
      let last = null;
      for (let i = 0; i <= steps; i++) {
        const x = -w + i / steps * 2 * w, hole = inEye(x, y);
        const p = place(x, y);
        const light = clamp(0.25 + 0.75 * Math.max(0, (depth(x - 0.06, y + 0.06) - depth(x + 0.06, y - 0.06)) * 3 + 0.3), 0, 1);
        const edge = Math.pow(Math.abs(x) / w, 5);
        const colour = blend('#3ee6ff', '#a86bff', clamp(Math.abs(x) / 1.7 + (y < -1 ? 0.25 : 0), 0, 1));
        if (!hole && last) lines.line([last, p], colour, 0.1 + light * 0.2 + edge * 0.45);
        last = hole ? null : p;
        if (!hole && i % 3 === j % 3) skin.add(p, colour, 0.14 + light * 0.38 + edge * 0.4, 0.028 + rand() * 0.016, rand());
      }
    }
    // Curves that make it a face, drawn bright and as strings of light.
    const curve = (fn, colour, alpha, n = 60, size = 0.05, lift = 0.05) => {
      const points = [];
      for (let k = 0; k <= n; k++) {
        const [x, y] = fn(k / n);
        points.push(place(x, y, lift));
      }
      lines.line(points, colour, alpha);
      for (const p of points) skin.add(p, colour, alpha * 0.85, size, rand());
    };
    for (const s of [-1, 1]) {
      for (let k = 0; k < 4; k++) curve((t) => [s * (0.25 + t * 1.15), 0.72 + Math.sin(t * Math.PI * 0.85) * 0.22 - t * t * 0.06 + k * 0.022], '#ffc2f0', 0.55 - k * 0.08, 50, 0.04);
      curve((t) => [s * (0.14 + 0.06 * Math.sin(t * Math.PI)), 0.55 - t * 0.95], '#8fd8ff', 0.45, 40, 0.032);
      curve((t) => [s * (0.1 + 0.2 * Math.sin(t * Math.PI)), -0.5 - 0.13 * t], '#8fd8ff', 0.6, 24, 0.036);
    }
    curve((t) => [-0.2 + t * 0.4, -0.68 - Math.sin(t * Math.PI) * 0.04], '#8fd8ff', 0.65, 30);
    // Lips.
    const bow = (x) => -1.17 + 0.13 * (1 - (x / 0.6) ** 2) - 0.06 * Math.exp(-((x / 0.1) ** 2));
    curve((t) => { const x = -0.6 + t * 1.2; return [x, Math.max(-1.31, bow(x))]; }, '#ff4fd8', 0.7, 70, 0.04);
    curve((t) => { const x = -0.6 + t * 1.2; return [x, -1.31 + 0.012 * Math.cos(x * 9)]; }, '#ff8fb3', 0.6, 70, 0.036);
    curve((t) => { const x = -0.6 + t * 1.2; return [x, -1.31 - 0.24 * Math.pow(Math.max(0, 1 - (x / 0.6) ** 2), 0.8)]; }, '#ff4fd8', 0.65, 70, 0.04);
    for (let k = 1; k < 4; k++) curve((t) => { const x = -0.48 + t * 0.96; return [x, -1.31 - 0.065 * k * (1 - (x / 0.6) ** 2)]; }, '#ff6fc0', 0.3, 40, 0.028);
    // The outline of the face, soft.
    for (const s of [-1, 1]) curve((t) => { const y = -2.38 + t * 4.9; return [s * halfWidth(y), y]; }, '#7fb4ff', 0.6, 130, 0.045, 0);

    // Hair: long threads from the crown, falling and spreading as on water.
    const strands = phone ? 170 : 420;
    for (let i = 0; i < strands; i++) {
      const side = i % 2 ? 1 : -1, r = rand();
      const start = Math.PI / 2 - side * Math.pow(rand(), 0.8) * 1.45; // along the upper rim
      const sx = Math.cos(start) * 1.92 * (0.96 + rand() * 0.08), sy = 0.3 + Math.sin(start) * 2.25 * (0.93 + rand() * 0.08);
      const out = 0.35 + rand() * 1.9, fall = 1.2 + rand() * 3.6, curl = rand() * 6.3, back = -0.2 - rand() * 1.4;
      const points = [];
      const phaseOf = rand();
      for (let k = 0; k <= 34; k++) {
        const t = k / 34;
        const x = sx * (1 - t * 0.1) + side * Math.sin(t * Math.PI * 0.62) * out + Math.sin(t * 7 + curl) * 0.16 * t;
        const y = sy + Math.sin(t * Math.PI) * 0.35 * (1 - t) - Math.pow(t, 1.5) * fall + Math.cos(t * 5 + curl) * 0.1 * t;
        points.push(flat(x, y, -0.55 + back * t));
      }
      const colour = r < 0.5 ? '#a86bff' : r < 0.82 ? '#ff4fd8' : '#3ee6ff';
      hair.line(points, colour, (t) => (0.34 - t * 0.2) * (0.6 + r * 0.6), phaseOf + 0.001);
      for (let k = 3; k < points.length; k += 7) hairDots.add(points[k], colour, 0.4 * (1 - k / 40), 0.03, phaseOf + 0.001);
    }
    // Parting: strands over the forehead.
    for (let i = 0; i < (phone ? 50 : 110); i++) {
      const side = i % 2 ? 1 : -1, rise = 2.54 - rand() * 0.22, wide = 1.7 + rand() * 0.45, low = 0.1 - rand() * 1.8, ph = rand();
      const points = [];
      for (let k = 0; k <= 30; k++) {
        const t = k / 30;
        const x = side * Math.sin(t * Math.PI / 2) * wide + 0.12 * (1 - t);
        const y = lerp(rise, low, t * t) + Math.sin(t * 9 + i) * 0.035;
        points.push(flat(x, y, 0.15 - t * 0.6));
      }
      hair.line(points, ph < 0.55 ? '#a86bff' : '#ff4fd8', 0.3, ph + 0.001);
    }
    draw(skin, alphas.face);
    draw(lines, alphas.face, {}, true);
    draw(hair, alphas.face, { HAIR: '' }, true);
    draw(hairDots, alphas.face, { HAIR: '' });

    // Eyes. The closed one rests; the other opens its lids.
    const lids = collector(true), lidDots = collector(true);
    for (const s of [-1, 1]) {
      const cx = s * EYE[0], opens = s > 0;
      const upper = (t, open) => EYE[1] + (open ? 0.27 : -0.075) * Math.sin(t * Math.PI) + (open ? 0 : -0.01);
      const lower = (t, open) => EYE[1] - (open ? 0.23 : 0.09) * Math.sin(t * Math.PI);
      const curveAt = (fn) => {
        const shut = [], wide = [];
        for (let k = 0; k <= 48; k++) {
          const t = k / 48, x = cx - 0.52 + t * 1.04;
          shut.push(flat(x, fn(t, false), 0.05 + 0.06 * Math.sin(t * Math.PI)));
          wide.push(flat(x, fn(t, opens), 0.05 + 0.02 * Math.sin(t * Math.PI)));
        }
        return [shut, wide];
      };
      const string = (fn, colour, alpha, size = 0.026) => {
        const [shut, wide] = curveAt(fn);
        lids.line(shut, colour, alpha, 0, wide);
        if (size) shut.forEach((p, k) => lidDots.add(p, colour, alpha * 0.75, size * 0.62, rand(), wide[k]));
      };
      string(upper, '#f4efff', 0.95); string(lower, '#c9bfff', 0.7);
      // The crease and the folds of the upper lid.
      for (let k = 1; k <= 5; k++) string((t, o) => upper(t, o) + k * (o ? 0.028 : 0.04) * Math.sin(t * Math.PI), '#8f7bff', 0.42 - k * 0.055, 0);
      for (let k = 0; k <= 26; k++) {
        const t = 0.08 + k / 26 * 0.86, x = cx - 0.52 + t * 1.04, long = 0.1 + Math.sin(t * Math.PI) * 0.1 + rand() * 0.04;
        const lean = s * (t - 0.5) * 0.25 * s;
        lids.line([flat(x, upper(t, false), 0.1), flat(x + lean * 0.5, upper(t, false) - long * 0.7, 0.16), flat(x + lean, upper(t, false) - long, 0.2)],
          '#f4efff', (u) => 0.7 - u * 0.45, 0, [flat(x, upper(t, opens), 0.1), flat(x + lean * 0.5, upper(t, opens) + (opens ? long * 0.45 : -long * 0.7), 0.18), flat(x + lean, upper(t, opens) + (opens ? long * 0.62 : -long), 0.24)]);
      }
    }
    draw(lids, alphas.face, { LID: '' }, true);
    draw(lidDots, alphas.face, { LID: '' });

    // The iris: a web of fibres around the pupil.
    const fibres = collector(), beads = collector();
    const R0 = 0.082, R1 = 0.232, m = phone ? 420 : 900;
    const at = (a, r, z = 0) => [Math.cos(a) * r, Math.sin(a) * r, EZ + z + (r - R0) * 0.08];
    const irisColour = (t) => (t < 0.28 ? blend('#ffd84d', '#ff9d42', t / 0.28) : t < 0.55 ? blend('#ff9d42', '#ff4fd8', (t - 0.28) / 0.27) : blend('#a86bff', '#3ee6ff', (t - 0.55) / 0.45));
    let previous = null, firstPoints = null;
    for (let i = 0; i < m; i++) {
      const a = i / m * Math.PI * 2 + rand() * 0.008, ph = rand() * 6.3, amp = 0.012 + rand() * 0.035, reach = R1 * (0.86 + rand() * 0.14);
      const points = [];
      for (let k = 0; k <= 9; k++) {
        const t = k / 9, r = lerp(R0, reach, t);
        points.push(at(a + Math.sin(t * 8 + ph) * amp + Math.sin(t * 19 + ph * 3) * amp * 0.35, r, (rand() - 0.5) * 0.012));
      }
      fibres.line(points, irisColour, (t) => 0.5 - t * 0.12 + rand() * 0.2);
      for (let k = 0; k < (phone ? 3 : 5); k++) {
        const j = Math.floor(rand() * 10);
        beads.add(points[j], irisColour(j / 9), 0.45 + rand() * 0.45, 0.0035 + rand() * 0.005, rand());
      }
      // Threads across, from fibre to neighbour.
      if (previous) for (let k = 0; k < 2; k++) { const j = 1 + Math.floor(rand() * 8); fibres.line([previous[j], points[Math.min(9, j + 1)]], irisColour(j / 9), 0.3); }
      previous = points; firstPoints ||= points;
    }
    const ring = (r, colour, alpha, ragged = 0, n = 220) => {
      const points = [];
      for (let k = 0; k <= n; k++) {
        const a = k / n * Math.PI * 2;
        points.push(at(a, r * (1 + Math.sin(a * 23) * ragged + Math.sin(a * 11 + 2) * ragged * 0.7)));
      }
      fibres.line(points, colour, alpha);
      for (let k = 0; k < points.length; k += 2) beads.add(points[k], colour, alpha, 0.0055, rand());
    };
    ring(R0, '#ffd84d', 0.95, 0.012); ring(R0 * 1.55, '#ffc46a', 0.8, 0.075); ring(R1 * 0.99, '#3ee6ff', 0.75, 0.006); ring(R1 * 1.06, '#5a4fd0', 0.55, 0.004);
    // The white of the eye: a few faint veins of light.
    for (let i = 0; i < 260; i++) {
      const a = rand() * Math.PI * 2, r = lerp(R1 * 1.1, 0.5, Math.pow(rand(), 0.8));
      const x = Math.cos(a) * r, y = Math.sin(a) * r;
      if ((x / 0.5) ** 2 + (y / 0.22) ** 2 < 1) beads.add([x, y, EZ - 0.01], '#b9a8ff', 0.3, 0.006, rand());
    }
    // A catch of light.
    beads.add([0.075, 0.08, EZ + 0.03], '#ffffff', 0.8, 0.024, 0);
    beads.add([-0.07, -0.09, EZ + 0.03], '#bfe9ff', 0.5, 0.012, 0);
    const hole = new THREE.CircleGeometry(R0 * 0.98, 48);
    const dark = new THREE.ShaderMaterial({
      uniforms: { uAlpha: alphas.iris },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float uAlpha; varying vec2 vUv; void main() { float d = length(vUv - 0.5) * 2.0; gl_FragColor = vec4(0.015, 0.006, 0.05, smoothstep(1.0, 0.82, d) * min(1.0, uAlpha * 2.0)); }',
      transparent: true, depthWrite: false, depthTest: false,
    });
    const pupil = new THREE.Mesh(hole, dark);
    pupil.position.set(0, 0, EZ - 0.004);
    pupil.renderOrder = 1;
    pupil.frustumCulled = false;
    owned.push(hole, dark);
    world.add(pupil);
    const defines = { IRIS: '', EYE_X: '0.0', EYE_Y: '0.0' };
    draw(fibres, alphas.iris, defines, true);
    draw(beads, alphas.iris, defines);
  }

  // ---- Through the pupil: threads that widen into the dark behind ----
  {
    const threads = collector(), dots = collector();
    const n = phone ? 90 : 170;
    for (let i = 0; i < n; i++) {
      const a0 = rand() * Math.PI * 2, turn = 1.4 + rand() * 1.5, ph = rand(), wide = 0.75 + rand() * 1.1;
      const points = [];
      for (let k = 0; k <= 48; k++) {
        const t = k / 48, r = 0.08 + Math.pow(t, 1.6) * wide * 2.3, a = a0 + t * turn * 2.2;
        points.push([Math.cos(a) * r, Math.sin(a) * r, EZ - 0.06 - t * 13]);
      }
      const colour = PALETTE[i % 5];
      threads.line(points, colour, (t) => 0.55 * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.85), ph);
      for (let k = 2; k < points.length; k += 4) dots.add(points[k], colour, 0.75, 0.02 + rand() * 0.03, ph + k / 48);
    }
    draw(threads, alphas.tunnel, { TUNNEL: '' }, true);
    draw(dots, alphas.tunnel, { TUNNEL: '' });
  }

  // ---- The sky: the page's own behind, a night laid over it, and the glow of the passing beam ----
  const quad = new THREE.PlaneGeometry(2, 2);
  owned.push(quad);
  const under = new THREE.Mesh(quad, kit.sky);
  under.renderOrder = -3; under.frustumCulled = false;
  const nightMaterial = new THREE.ShaderMaterial({
    uniforms: { uAlpha: { value: 1 }, uHorizon: { value: 0.5 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }',
    fragmentShader: `uniform float uAlpha, uHorizon; varying vec2 vUv;
      void main() {
        float up = vUv.y - uHorizon;
        vec3 sky = mix(vec3(0.19, 0.07, 0.36), vec3(0.025, 0.02, 0.11), smoothstep(0.0, 0.62, up));
        sky += vec3(0.5, 0.12, 0.42) * exp(-abs(up) * 15.0) * 0.55 + vec3(0.1, 0.45, 0.6) * exp(-abs(up) * 55.0) * 0.4;
        vec3 sea = mix(vec3(0.06, 0.035, 0.19), vec3(0.012, 0.01, 0.06), smoothstep(0.0, 0.5, -up));
        gl_FragColor = vec4(up > 0.0 ? sky : sea + (sky - sea) * exp(up * 60.0), uAlpha);
      }`,
    transparent: true, depthWrite: false, depthTest: false,
  });
  const night = new THREE.Mesh(quad, nightMaterial);
  night.renderOrder = -2; night.frustumCulled = false;
  const flareMaterial = new THREE.ShaderMaterial({
    uniforms: { uAt: { value: new THREE.Vector2() }, uPower: { value: 0 }, uAspect: { value: 1 } },
    vertexShader: nightMaterial.vertexShader,
    fragmentShader: `uniform vec2 uAt; uniform float uPower, uAspect; varying vec2 vUv;
      void main() {
        vec2 p = (vUv - uAt) * vec2(uAspect, 1.0);
        float d = length(p);
        float a = (exp(-d * 2.6) * 0.5 + exp(-abs(p.y) * 38.0) * exp(-abs(p.x) * 1.5) * 0.55) * uPower;
        gl_FragColor = vec4(1.0, 0.82, 0.5, a);
      }`,
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
  });
  const flare = new THREE.Mesh(quad, flareMaterial);
  flare.renderOrder = 5; flare.frustumCulled = false;
  owned.push(nightMaterial, flareMaterial);
  scene.add(under, night, flare);
  // The dust and the brain of the page itself are borrowed for the last stretch.
  const dust = new THREE.Points(kit.dust.geometry, kit.dust.material);
  dust.frustumCulled = false;
  scene.add(dust);
  const brainHome = kit.brain.group.parent;

  const api = { bloom: 0.6 };
  // ---- The flight ----
  // t, camera x y z, look at x y z (all in the film's own frame)
  let keys = [];
  let home = null;
  function plan(aspect) {
    home = homePose(aspect);
    const D = home.dist;
    const portrait = aspect < 0.85;
    keys = [
      [0, -5, -5.6, 152, -17, -3.4, 44],
      [3, 1, -4.6, 116, -11, -1.6, 44],
      [6, 7, 0.6, 80, -3.2, 0.6, 44],
      [8.2, 1.2, 0.1, 57, -0.4, 0, 20],
      [9.7, 0, 0, 45, -0.7, -0.3, EZ],
      [11.4, -0.5, -0.2, EZ + (portrait ? 10.5 : 8.6), -0.75, -0.3, EZ],
      [13.3, -0.02, 0, EZ + 1.15, 0, 0, EZ - 1],
      [14.4, 0, 0, EZ + 0.3, 0, 0, 0],
      [15.3, 0, 0, EZ - 2, 0, 0, -D],
      [LENGTH, 0, 0, 0, 0, 0, -D],
    ];
    const cp = Math.cos(home.pitch);
    world.position.set(Math.sin(home.yaw) * cp * D, Math.sin(home.pitch) * D, Math.cos(home.yaw) * cp * D);
    world.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(world.position, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)));
    world.updateMatrixWorld(true);
  }

  // Smooth through the keys without ever overshooting (monotone cubic).
  const slope = (j, k) => (keys[j + 1][k] - keys[j][k]) / (keys[j + 1][0] - keys[j][0]);
  function tangent(j, k, near) {
    if (j <= 0 || j >= keys.length - 1) return 0;
    const a = slope(j - 1, k), b = slope(j, k);
    if (a * b <= 0) return 0;
    const m = 2 / (1 / a + 1 / b);
    return Math.abs(m) > 3 * Math.abs(near) ? 3 * near : m;
  }
  function track(t, k) {
    let i = 0;
    while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
    const d = slope(i, k);
    const h = keys[i + 1][0] - keys[i][0], u = clamp((t - keys[i][0]) / h, 0, 1), u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * keys[i][k] + (u3 - 2 * u2 + u) * h * tangent(i, k, d)
      + (3 * u2 - 2 * u3) * keys[i + 1][k] + (u3 - u2) * h * tangent(i + 1, k, d);
  }

  const local = new THREE.Vector3(), look = new THREE.Vector3(), probe = new THREE.Vector3();
  let width = 1, height = 1, ratio = 1, aspect = 0, borrowed = false, intro = 0, last = 0;

  /** The picture at second t of the film. `still` freezes the water and the air. */
  function place(t, still = false) {
    last = t;
    const clock = still ? 2.3 : t;
    local.set(track(t, 1), track(t, 2), track(t, 3));
    look.set(track(t, 4), track(t, 5), track(t, 6));
    const z = local.z;
    // A breath of the hand that holds the camera, gone by the end.
    const breathe = still ? 0 : (1 - smooth(9, 14, t)) * 0.35;
    local.x += Math.sin(t * 0.9) * breathe * 0.4;
    local.y += Math.sin(t * 1.3 + 1) * breathe * 0.25;

    camera.position.copy(local).applyMatrix4(world.matrixWorld);
    look.applyMatrix4(world.matrixWorld);
    camera.lookAt(look);
    const portrait = width / height < 0.85;
    const arriving = smooth(14.6, LENGTH, t);
    camera.fov = lerp(portrait ? 62 : 46, CAMERA.fov, arriving);
    camera.updateProjectionMatrix();
    camera.setViewOffset(width, height, -home.shiftX * width * arriving, -home.shiftY * height * arriving, width, height);
    camera.updateMatrixWorld();
    shared.uPx.value = height * ratio / (2 * Math.tan(camera.fov * Math.PI / 360));
    shared.uDpr.value = ratio;
    shared.uTime.value = clock;

    // The light turns; it looks straight into the camera about a second and a half in.
    const beam = Math.PI / 2 + (clock - 1.7) / BEAM_PERIOD * Math.PI * 2;
    shared.uBeam.value = beam;
    beams.rotation.y = -beam;
    // Its glow sweeps over the whole screen as it passes; never more than a soft wash.
    probe.set(...LAMP).applyMatrix4(world.matrixWorld).project(camera);
    flareMaterial.uniforms.uAt.value.set((probe.x + 1) / 2, (probe.y + 1) / 2);
    flareMaterial.uniforms.uAspect.value = width / height;
    const towards = Math.atan2(local.z - LAMP[2], local.x - LAMP[0]) - beam;
    const facing = Math.max(Math.exp(-(Math.atan2(Math.sin(towards), Math.cos(towards)) ** 2) * 9),
      Math.exp(-(Math.atan2(Math.sin(towards + Math.PI), Math.cos(towards + Math.PI)) ** 2) * 9));
    flareMaterial.uniforms.uPower.value = (still ? 0.3 : facing) * 0.34 * smooth(46, 62, z) * (probe.z < 1 ? 1 : 0);
    // Where the sea meets the sky on screen.
    probe.set(local.x, local.y - 2, local.z - 600).applyMatrix4(world.matrixWorld).project(camera);
    nightMaterial.uniforms.uHorizon.value = clamp((probe.y + 1) / 2, -0.2, 1.2);
    const outside = smooth(38, 50, z);
    nightMaterial.uniforms.uAlpha.value = outside;
    alphas.sky.value = outside;
    alphas.sea.value = outside;
    alphas.tower.value = smooth(WINDOW_Z - 0.5, WINDOW_Z + 13, z);
    alphas.window.value = smooth(WINDOW_Z - 1.4, WINDOW_Z + 1.5, z);
    windowGlow.material.uniforms.uAlpha.value = smooth(WINDOW_Z - 0.5, WINDOW_Z + 9, z);
    alphas.face.value = (1 - smooth(47, 60, z)) * smooth(EZ - 0.2, EZ + 1.4, z);
    alphas.iris.value = (1 - smooth(44, 56, z)) * smooth(EZ - 0.5, EZ + 0.25, z) * (0.3 + 0.5 * (1 - smooth(EZ + 1, EZ + 7, z)));
    api.bloom = lerp(0.3, 0.6, smooth(EZ + 1, EZ + 12, z)) + 0.12 * smooth(14.6, 15.4, t) * (1 - smooth(16, LENGTH, t)) - 0.15 * smooth(16, LENGTH, t) * (z < EZ ? 1 : 0);
    shared.uOpen.value = smooth(10.9, 12.5, t);
    shared.uSweep.value = -clock * 1.9;
    alphas.tunnel.value = (1 - smooth(EZ + 0.35, EZ + 1.6, z)) * smooth(0.5, 9, z);

    // The brain: behind the pupil it gathers out of its own dust.
    intro = clamp((t - 13.2) / 3.7, 0, 1);
    const show = z < EZ - 0.15;
    if (show !== borrowed) {
      borrowed = show;
      (show ? scene : brainHome).add(kit.brain.group);
    }
    dust.visible = z < EZ;
    const u = kit.brain.uniforms;
    u.uTime.value = state.time;
    u.uIntro.value = intro;
    u.uBrain.value = 1;
    u.uW.value.set(0, 0, 0, 0); // whole, not morphed into another scene's shape
    u.uAtlas.value = u.uPeel.value = u.uEnd.value = u.uCharge.value = u.uBurst.value = u.uActiveMix.value = 0;
    u.uWake.value = u.uActive.value = u.uHover.value = -1;
    u.uCalm.value = state.reduced ? 0.12 : 1;
    kit.sky.uniforms.uTime.value = state.reduced ? 0 : state.time;
  }

  function resize(w, h, pr) {
    ratio = pr;
    if (w === width && h === height) return;
    width = w; height = h;
    camera.aspect = w / h;
    kit.sky.uniforms.uAspect.value = w / h;
    if (Math.abs(camera.aspect - aspect) > 0.001) { aspect = camera.aspect; plan(aspect); }
    place(last);
  }

  resize(kit.width, kit.height, kit.ratio);

  Object.assign(api, {
    scene, camera, place, resize,
    /** Give back what was borrowed and release the rest. */
    dispose() {
      brainHome.add(kit.brain.group);
      borrowed = false;
      for (const thing of owned) thing.dispose();
      scene.clear();
    },
  });
  Object.defineProperties(api, {
    intro: { get: () => intro }, at: { get: () => ({ x: local.x, y: local.y, z: local.z }) }, borrowed: { get: () => borrowed },
  });
  return api;
}
