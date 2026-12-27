// The inside of a cable: a tunnel of fibres, rushing sparks and membranes, neurons outside, and the
// real clouds of the structures the road passes through. Built for one ride, freed after it.
import * as THREE from 'three';
import { PALETTE } from './config.js';
import { COLORS, buildStructures } from './anatomy.js';
import { state } from './state.js';
import { rng, clamp } from './util.js';

const SCALE = 9;        // a unit of the brain is this long inside
const RADIUS = 0.62;    // of the tunnel
const SAMPLES = 900;

let clouds = null; // the structures, made on the first ride

const vertex = (point) => /* glsl */`
uniform float uTime, uPx, uCalm, uSpeed, uBend;
attribute vec3 aCol, aDir;
attribute float aU, aSeed, aKind, aSize;
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec3 p = position;
  float alpha = 1.0;
  if (aKind < 0.5) {                 // fibre: pulses run along it
    float head = fract(aU * 7.0 - uTime * (0.6 + aSeed) * uCalm + aSeed * 9.0);
    float pulse = pow(head, 9.0);
    alpha = 0.1 + pulse * 0.7 / (1.0 + 0.5 * uSpeed);
  } else if (aKind < 1.5) {          // spark: a streak rushing towards the rider
    float f = fract(uTime * (0.7 + aSeed * 1.4) * uCalm + aSeed * 17.0);
    p -= aDir * f * 2.6;
    alpha = sin(f * 3.14159) * 0.8 / (1.0 + 0.5 * uSpeed); // a longer streak, a paler one
    // The faster the ride, the longer the streaks: speed is shown by motion, not by light.
    ${point ? '' : 'if (aSize > 0.5) p += aDir * 0.45 * uSpeed;'}
  } else if (aKind < 2.5) {          // membrane ring, breathing
    p += aDir * 0.05 * sin(uTime * 2.0 * uCalm + aU * 90.0);
    alpha = 0.5;
  } else if (aKind < 3.5) {          // cells outside the cable
    alpha = 0.5 + 0.25 * sin(uTime * (0.6 + aSeed) * uCalm + aSeed * 60.0);
  } else {                           // the structures and the end of the road
    p += 0.03 * sin(uTime * 1.3 * uCalm + aSeed * 60.0 + vec3(0.0, 2.0, 4.0));
    alpha = 0.55;
  }
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float d = -mv.z;
  ${point ? 'gl_PointSize = clamp(uPx * aSize / max(d, 0.05), 1.0, 90.0);' : ''}
  vColor = aCol + (aKind < 0.5 ? pow(fract(aU * 7.0 - uTime * (0.6 + aSeed) * uCalm + aSeed * 9.0), 14.0) * 0.6 : 0.0);
  // Far things sink into the dark. The nearest ones are the largest and pass the quickest, so they
  // fade out early, earlier still at speed: nothing blinks by beside the eyes.
  vAlpha = alpha * (1.0 - 0.6 * uBend) * exp(-d * 0.085) * smoothstep(0.2, 1.3 + 0.4 * min(uSpeed, 2.5), d);
}
`;
const lineFragment = 'varying vec3 vColor; varying float vAlpha; void main() { gl_FragColor = vec4(vColor, vAlpha); }';
const pointFragment = `varying vec3 vColor; varying float vAlpha;
void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vColor, smoothstep(1.0, 0.1, d) * vAlpha); }`;

// The wall of the cable: twisting strands, ribs and packets of light on a see-through skin.
const wallVertex = /* glsl */`
varying vec2 vUv;
varying float vDepth;
void main() {
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;
const wallFragment = /* glsl */`
uniform float uTime, uCalm, uLength, uSpeed, uBend;
uniform vec3 uColor, uColorB;
varying vec2 vUv;
varying float vDepth;
void main() {
  float x = vUv.x * uLength, a = vUv.y * 6.28318;
  float strands = pow(abs(sin(a * 4.0 + x * 1.1)), 26.0) + 0.7 * pow(abs(sin(a * 7.0 - x * 0.8 + 1.7)), 40.0);
  // Ribs passing several times a second would strobe: they give way as the ride speeds up.
  float ribs = pow(abs(sin(x * 3.5)), 60.0) * 0.45 * (1.0 - smoothstep(0.3, 1.1, uSpeed));
  float packet = pow(fract(x * 0.16 - uTime * 0.9 * uCalm + sin(a * 3.0) * 0.21), 7.0);
  vec3 col = mix(uColor, uColorB, 0.5 + 0.5 * sin(x * 0.55 + a));
  float light = 0.022 + strands * (0.09 + packet * 0.55) + ribs * 0.22 + packet * 0.05;
  // The wall right beside the rider covers much of the screen: it stays dim, more so at speed.
  gl_FragColor = vec4(col + packet * strands * 0.5, light * (1.0 - 0.6 * uBend) * exp(-vDepth * 0.2) * smoothstep(0.15, 1.6 + min(uSpeed, 2.5) * 0.7, vDepth));
}
`;

/** Vertices with all the attributes of the shader, in growing lists. */
function pile() {
  const data = { position: [], aCol: [], aDir: [], aU: [], aSeed: [], aKind: [], aSize: [] };
  const sizes = { position: 3, aCol: 3, aDir: 3, aU: 1, aSeed: 1, aKind: 1, aSize: 1 };
  return {
    add(p, c, kind, { u = 0, seed = 0, dir, size = 0.03 } = {}) {
      data.position.push(p.x, p.y, p.z);
      data.aCol.push(c.r, c.g, c.b);
      data.aDir.push(dir?.x ?? 0, dir?.y ?? 0, dir?.z ?? 0);
      data.aU.push(u); data.aSeed.push(seed); data.aKind.push(kind); data.aSize.push(size);
    },
    geometry() {
      const g = new THREE.BufferGeometry();
      for (const [name, list] of Object.entries(data)) g.setAttribute(name, new THREE.Float32BufferAttribute(list, sizes[name]));
      return g;
    },
  };
}

export function buildRide(road) {
  const rand = rng(97);
  const small = state.phone;
  const curve = new THREE.CatmullRomCurve3(road.points.map((p) => new THREE.Vector3(...p).multiplyScalar(SCALE)));
  curve.arcLengthDivisions = 1200;
  const points = curve.getSpacedPoints(SAMPLES);
  const frames = curve.computeFrenetFrames(SAMPLES, false);
  const lines = pile(), dots = pile();
  const colours = [new THREE.Color(road.colour), ...PALETTE.map((c) => new THREE.Color(c))];
  const white = new THREE.Color('#ffffff');
  const off = new THREE.Vector3(), p = new THREE.Vector3(), q = new THREE.Vector3();
  const around = (i, angle, r, out) => out.copy(points[i]).addScaledVector(frames.normals[i], Math.cos(angle) * r).addScaledVector(frames.binormals[i], Math.sin(angle) * r);

  // Fibres winding round the tunnel.
  const strands = small ? 34 : 64, step = small ? 4 : 3;
  for (let f = 0; f < strands; f++) {
    const a = rand() * Math.PI * 2, twist = (rand() - 0.5) * 26, r = RADIUS * (0.85 + rand() * 0.75), seed = rand();
    const c = colours[f % 3 === 0 ? 0 : 1 + Math.floor(rand() * 5)];
    for (let i = 0; i + step <= SAMPLES; i += step) {
      for (const j of [i, i + step]) {
        const u = j / SAMPLES;
        lines.add(around(j, a + twist * u, r * (1 + 0.16 * Math.sin(u * 40 + f)), p), c, 0, { u, seed });
      }
    }
  }
  // Sparks streaking past.
  const sparks = small ? 1400 : 4200;
  for (let k = 0; k < sparks; k++) {
    const i = Math.floor(rand() * SAMPLES), seed = rand();
    around(i, rand() * Math.PI * 2, 0.12 + Math.sqrt(rand()) * RADIUS * 1.3, p);
    const dir = frames.tangents[i];
    const c = k % 4 ? colours[1 + (k % 5)] : white;
    const u = i / SAMPLES;
    q.copy(p).addScaledVector(dir, 0.1 + rand() * 0.45);
    lines.add(p, c, 1, { u, seed, dir });
    lines.add(q, c, 1, { u, seed, dir, size: 1 }); // the far end of the streak
    if (k % 3 === 0) dots.add(q, c, 1, { u, seed, dir, size: 0.035 });
  }
  // Membrane rings give the sense of speed.
  const length = curve.getLength();
  const rings = Math.floor(length / 0.9);
  for (let n = 0; n < rings; n++) {
    const i = Math.floor((n + 0.5) / rings * SAMPLES);
    const c = colours[1 + (n % 5)];
    for (let k = 0; k < 40; k++) {
      around(i, k / 40 * Math.PI * 2, RADIUS * 1.55, p);
      off.copy(p).sub(points[i]).normalize();
      dots.add(p, c, 2, { u: i / SAMPLES, seed: rand(), dir: off, size: 0.032 });
    }
  }
  // Neurons beyond the wall, with their branches.
  const cells = small ? 130 : 360;
  for (let n = 0; n < cells; n++) {
    const i = Math.floor(rand() * SAMPLES), seed = rand(), c = colours[1 + Math.floor(rand() * 5)];
    const centre = around(i, rand() * Math.PI * 2, 1.9 + rand() * 5, new THREE.Vector3());
    dots.add(centre, c, 3, { seed, size: 0.14 + rand() * 0.18 });
    for (let b = 0; b < 4; b++) {
      p.copy(centre);
      for (let s = 0; s < 3; s++) {
        q.set(p.x + (rand() - 0.5) * 0.8, p.y + (rand() - 0.5) * 0.8, p.z + (rand() - 0.5) * 0.8);
        lines.add(p, c, 3, { seed });
        lines.add(q, c, 3, { seed });
        p.copy(q);
      }
    }
  }
  // Each stop: the structure's own cloud around the road, and a gate to fly through.
  clouds ||= buildStructures(state.phone ? 0.6 : 1);
  const gates = road.stops.map((stop) => {
    const i = Math.round(stop.u * SAMPLES);
    const c = new THREE.Color(stop.struct >= 0 ? COLORS[stop.struct] : road.colour);
    if (stop.struct >= 0) {
      const cloud = clouds[stop.struct].points;
      // The half that lies where the road goes (structures in pairs have two).
      for (let k = 0; k < cloud.length; k += 3) {
        p.set(cloud[k], cloud[k + 1], cloud[k + 2]).multiplyScalar(SCALE);
        const d = p.distanceTo(points[i]);
        if (d > 6 || d < RADIUS * 1.7) continue;
        dots.add(p, c, 4, { seed: rand(), size: 0.075 });
      }
    }
    for (const [r, count, size] of [[RADIUS * 1.9, 150, 0.07], [RADIUS * 2.5, 90, 0.045]]) {
      for (let k = 0; k < count; k++) {
        around(i, k / count * Math.PI * 2, r, p);
        off.copy(p).sub(points[i]).normalize();
        dots.add(p, k % 9 ? c : white, 2, { u: stop.u, seed: rand(), dir: off, size });
      }
    }
    return points[i].clone();
  });
  // The end of the road: a well of light, soft, never a flash.
  const end = points[SAMPLES], last = new THREE.Color(road.colour);
  for (let k = 0; k < 1400; k++) {
    // A spiral of small lights far enough ahead to be seen as one shape.
    const arm = k % 5, far = rand(), a = arm * 1.2566 + far * 4.2 + (rand() - 0.5) * 0.35, r = 0.08 + far * 2.1, ahead = 3.2 + far * 0.9 + rand() * 0.2;
    p.copy(end).addScaledVector(frames.tangents[SAMPLES], ahead).addScaledVector(frames.normals[SAMPLES], Math.cos(a) * r).addScaledVector(frames.binormals[SAMPLES], Math.sin(a) * r);
    dots.add(p, k % 3 ? last : colours[1 + arm], 4, { seed: rand(), size: 0.035 + (1 - far) * 0.04 });
  }

  const uniforms = { uTime: { value: 0 }, uPx: { value: 800 }, uCalm: { value: 1 }, uSpeed: { value: 0 }, uBend: { value: 0 } };
  const material = (point) => new THREE.ShaderMaterial({
    uniforms, vertexShader: vertex(point), fragmentShader: point ? pointFragment : lineFragment,
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
  });
  const wallUniforms = { uTime: uniforms.uTime, uCalm: uniforms.uCalm, uSpeed: uniforms.uSpeed, uBend: uniforms.uBend, uLength: { value: length }, uColor: { value: colours[0] }, uColorB: { value: colours[4] } };
  const wall = new THREE.Mesh(new THREE.TubeGeometry(curve, small ? 420 : 800, RADIUS * 1.35, small ? 18 : 28, false), new THREE.ShaderMaterial({
    uniforms: wallUniforms, vertexShader: wallVertex, fragmentShader: wallFragment, side: THREE.DoubleSide,
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
  }));
  // The light the road leads into, always a little ahead.
  const halo = document.createElement('canvas');
  halo.width = halo.height = 128;
  const paint = halo.getContext('2d');
  const fade = paint.createRadialGradient(64, 64, 0, 64, 64, 64);
  fade.addColorStop(0, 'rgba(255,255,255,0.85)'); fade.addColorStop(0.2, `${road.colour}88`); fade.addColorStop(1, `${road.colour}00`);
  paint.fillStyle = fade;
  paint.fillRect(0, 0, 128, 128);
  const haloMap = new THREE.CanvasTexture(halo);
  const beacon = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloMap, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, opacity: 0.8 }));
  beacon.scale.setScalar(2.2);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0b0426');
  const meshes = [new THREE.LineSegments(lines.geometry(), material(false)), new THREE.Points(dots.geometry(), material(true))];
  for (const mesh of [wall, ...meshes, beacon]) { mesh.frustumCulled = false; scene.add(mesh); }

  const camera = new THREE.PerspectiveCamera(82, 1, 0.05, 90);
  const eye = new THREE.Vector3(), ahead = new THREE.Vector3();
  let fov = 82, pixels = 800;
  // Where the eyes and the head point. They turn over a stretch of road, not at once: the road of a
  // journey can turn straight back, and the whole picture must not change between two frames.
  const gaze = new THREE.Vector3(), head = new THREE.Vector3(), want = new THREE.Vector3();
  let was = -1;

  /** A point of the road at u (0..1), written into out. */
  function at(u, out) {
    const f = clamp(u, 0, 1) * SAMPLES, i = Math.min(SAMPLES - 1, Math.floor(f));
    return out.lerpVectors(points[i], points[i + 1], f - i);
  }

  // How sharply the road bends around each sample: the angle it turns over a unit and a half.
  const span = Math.max(1, Math.round(SAMPLES * 0.75 / length));
  const bend = Float32Array.from({ length: SAMPLES + 1 }, (_, i) => frames.tangents[Math.max(0, i - span)].angleTo(frames.tangents[Math.min(SAMPLES, i + span)]));

  const stage = {
    scene, camera, gates, length,
    /** The part of the speed to keep here: the ride brakes into tight bends, where all of the view swings. */
    brake(u) {
      const i = Math.round(clamp(u, 0, 1) * SAMPLES);
      let most = 0;
      for (let k = Math.max(0, i - span); k <= Math.min(SAMPLES, i + span); k++) most = Math.max(most, bend[k]);
      return 1 - 0.5 * clamp((most - 0.6) / 1.4, 0, 1);
    },
    /** Where the rider is: along the road, looking a little aside, at a speed. */
    place(u, yaw, pitch, speed) {
      at(u, eye);
      at(u + 0.9 / length, ahead);
      const i = Math.round(clamp(u, 0, 1) * SAMPLES);
      // Past the end of the road, look on along it.
      if (u + 0.9 / length > 1) ahead.addScaledVector(frames.tangents[SAMPLES], (u + 0.9 / length - 1) * length);
      const moved = Math.abs(u - was) * length;
      const jumped = was < 0 || moved > 3; // a step of the ride without flight
      was = u;
      const k = jumped ? 1 : 1 - Math.exp(-moved / 1.6);
      want.copy(ahead).sub(eye).normalize();
      // Straight back has no side to turn to: lean one way first.
      if (!jumped && gaze.dot(want) < -0.98) want.addScaledVector(frames.normals[i], 0.4).normalize();
      gaze.lerp(want, k).normalize();
      head.lerp(frames.normals[i], k).normalize();
      // Always the same way off, so it never swells across the screen where the road turns back.
      beacon.position.copy(gaze).multiplyScalar(7).add(eye);
      camera.position.copy(eye);
      camera.up.copy(head);
      camera.lookAt(ahead.copy(eye).add(gaze));
      camera.rotateY(yaw);
      camera.rotateX(pitch);
      const wide = state.reduced ? 78 : 76 + Math.min(speed, 2.5) * 9;
      uniforms.uSpeed.value = state.reduced ? 0 : speed;
      // Where the road bends hard the whole view swings: its lines are drawn paler there.
      const tight = clamp((bend[i] - 0.4) / 1.2, 0, 1);
      uniforms.uBend.value = jumped ? tight : uniforms.uBend.value + (tight - uniforms.uBend.value) * k;
      if (Math.abs(wide - fov) > 0.3) { fov = wide; camera.fov = fov; camera.updateProjectionMatrix(); }
      camera.updateMatrixWorld();
    },
    tick(time) {
      uniforms.uTime.value = time;
      uniforms.uCalm.value = state.reduced ? 0.06 : 1;
    },
    resize(width, height, ratio, level) {
      if (camera.aspect !== width / height) { camera.aspect = width / height; camera.updateProjectionMatrix(); }
      pixels = height * ratio / (2 * Math.tan(fov * Math.PI / 360));
      uniforms.uPx.value = pixels;
      // Slower devices draw a part of the sparks and cells.
      for (const mesh of meshes) {
        const total = mesh.geometry.attributes.position.count;
        mesh.geometry.setDrawRange(0, level < 3 ? total : Math.floor(total * 0.3) * 2);
      }
    },
    dispose() {
      for (const mesh of [wall, ...meshes]) { mesh.geometry.dispose(); mesh.material.dispose(); }
      haloMap.dispose(); beacon.material.dispose();
    },
  };
  return stage;
}
