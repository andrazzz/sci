// GLSL for the living network. Colour management is off: values are written as seen.
const COMMON = /* glsl */`
uniform float uTime, uIntro, uCalm, uActive, uActiveMix, uPx, uHover, uWake, uEnd, uPeel, uAtlas;
uniform float uCharge, uBurst, uRainbow, uStrike;   // the thought storm
uniform sampler2D tNodes;
uniform vec3 uPal[5];
uniform vec3 uRegionCol[5];

float sq(float x) { return x * x; }   // pow() is undefined for negative bases
// Every neuron in a colour of its own.
vec3 rainbow(float n) { return 0.55 + 0.45 * cos(6.2832 * (fract(n * 0.61803) + vec3(0.0, 0.67, 0.33))); }
mat2 turned(float a) { return mat2(cos(a), sin(a), -sin(a), cos(a)); }
// In the atlas the cloud steps back, and peeling the cortex all but removes it.
float behindAtlas() { return mix(1.0, mix(0.4, 0.08, uPeel), uAtlas); }
float h1(float n) { return fract(sin(n * 127.1 + 311.7) * 43758.5453); }

// The waking wave: a bright shell that leaves the brain stem and crosses the whole brain.
float wakeFront(vec3 p) {
  if (uWake < 0.0) return 0.0;
  float d = length(p - vec3(0.0, -0.75, -0.3)) - (uWake - 0.6) * 1.35;
  return (exp(-sq(d * 3.2)) + 0.3 * step(d, 0.0) * exp(d * 1.4)) * uEnd;
}

float nodeGlow(float node, float time) {
  vec4 s = texelFetch(tNodes, ivec2(int(node), 0), 0);
  float g = 0.0;
  for (int k = 0; k < 2; k++) {
    float a = time - (k == 0 ? s.r : s.g);
    if (a > 0.0) g = max(g, exp(-a * 2.3) * smoothstep(0.0, 0.08, a));
  }
  return g;
}

// Each region moves in its own character.
vec3 character(vec3 p, int r, float seed, float t) {
  if (r == 0) return p * 0.035 * sin(t * 1.3 + seed * 1.5);                          // memory: slow breathing
  if (r == 1) return 0.075 * vec3(sin(t * 0.7 + p.y * 7.0), sin(t * 0.9 + p.z * 6.0), cos(t * 0.6 + p.x * 8.0)); // dreams: drifting swirl
  if (r == 2) return 0.022 * vec3(sin(t * 31.0 + seed * 40.0), sin(t * 37.0 + seed * 70.0), sin(t * 29.0 + seed * 90.0)); // fear: tremor
  if (r == 3) return normalize(p) * 0.07 * pow(max(0.0, sin(t * 6.0 - p.z * 9.0)), 6.0); // language: syllables
  return vec3(0.0, 0.055 * sin(t * 3.4 - p.x * 5.0), 0.04 * cos(t * 3.4 - p.x * 5.0));   // movement: sweep
}
`;

export const cloudVertex = /* glsl */`
${COMMON}
attribute vec3 aSyn, aNeb, aField, aWave;
attribute float aNode, aRegion, aShade, aSeed, aSide, aColor;
uniform vec4 uW;            // synapse, nebula, field, wave
uniform float uWaveHz, uFire, uSpike;
uniform vec3 uWaveA, uWaveB;
varying vec3 vColor;
varying float vAlpha;

void main() {
  float brainW = clamp(1.0 - dot(uW, vec4(1.0)), 0.0, 1.0);
  int r = int(aRegion + 0.5);
  bool inRegion = aRegion > -0.5;
  vec3 brain = position;
  float lit = (inRegion && abs(aRegion - uActive) < 0.5) ? uActiveMix : 0.0;
  if (lit > 0.0) brain += character(position, r, aSeed, uTime) * lit * uCalm;
  brain += 0.006 * uCalm * sin(uTime * 0.9 + aSeed * 40.0 + vec3(0.0, 2.0, 4.0));

  vec3 syn = aSyn + 0.012 * uCalm * sin(uTime * 1.4 + aSeed * 50.0 + vec3(0.0, 2.0, 4.0));
  float na = uTime * 0.025 * uCalm;
  vec3 neb = vec3(aNeb.x * cos(na) - aNeb.y * sin(na), aNeb.x * sin(na) + aNeb.y * cos(na), aNeb.z);
  vec3 field = aField; field.y += 0.12 * uCalm * sin(uTime * 0.6 + aField.x * 1.1 + aField.z);
  vec3 wav = aWave;
  float f = 0.5 + uWaveHz * 0.11;
  float env = exp(-sq((aWave.z + 1.0) * 0.28));
  wav.y += (sin(aWave.x * f - uTime * 2.2 + aWave.z * 0.9) * 0.55 + sin(aWave.x * f * 2.3 + uTime * 1.3 - aWave.z * 1.7) * 0.22) * env * (0.4 + uCalm * 0.6);

  vec3 p = brain * brainW + syn * uW.x + neb * uW.y + field * uW.z + wav * uW.w;
  // Between two scenes the cloud streams through a vortex.
  float settled = max(brainW, max(max(uW.x, uW.y), max(uW.z, uW.w)));
  float morph = clamp((1.0 - settled) * 2.0, 0.0, 1.0) * uCalm;
  p += morph * (0.35 + aSeed * 0.5) * vec3(sin(p.y * 2.1 + uTime + aSeed * 6.3), cos(p.z * 2.3 + uTime * 1.3 + aSeed * 4.0), sin(p.x * 2.0 + uTime * 0.8));
  // Assembly: each point flies home from far away, on its own schedule.
  float k = clamp((uIntro - aSeed * 0.45) / 0.55, 0.0, 1.0);
  k = 1.0 - pow(1.0 - k, 3.0);
  vec3 far = vec3(sin(aSeed * 91.0), cos(aSeed * 57.0), sin(aSeed * 23.0)) * (5.0 + aSeed * 5.0);
  p = mix(far, p, k);
  // A charging storm draws the points in and sets them turning; then it throws them apart.
  if (uCharge > 0.0) {
    p *= 1.0 - 0.24 * uCharge * brainW * (0.4 + aSeed * 0.6);
    p.xz = turned(uCharge * uCharge * 0.16 * sin(uTime * 3.0 + aSeed * 6.3 + p.y * 3.0)) * p.xz;
  }
  if (uBurst > 0.0) {
    vec3 out_ = normalize(position + 0.55 * vec3(sin(aSeed * 91.0), cos(aSeed * 57.0), sin(aSeed * 23.0)));
    p += out_ * uBurst * (0.25 + sq(fract(aSeed * 7.3)) * 2.3) * brainW;
    p.xz = turned(uBurst * (0.5 + fract(aSeed * 3.1)) * 1.1) * p.xz;
  }
  // After the wave, most points let go and become stars around the brain.
  float front = wakeFront(position);
  float gone = 0.0;
  if (uWake >= 0.0 && aSeed > 0.3) gone = smoothstep(2.4, 5.6, uWake - fract(aSeed * 17.0) * 1.1) * uEnd;

  vec3 base = uPal[int(aColor + 0.5)];
  float flash = nodeGlow(aNode, uTime);
  float alpha = aShade * 0.62;
  float size = 1.0 + step(0.975, aSeed) * 1.8 + step(1.5, aShade) * 0.4 * brainW;
  if (uActiveMix > 0.0 && uActive > -0.5) {
    base = mix(base, uRegionCol[int(uActive + 0.5)], lit);
    alpha *= mix(1.0, lit > 0.0 ? 1.75 : 0.16, uActiveMix * brainW);
    size *= 1.0 + lit * 0.45;
  }
  float hov = abs(aNode - uHover) < 0.5 ? 1.0 : 0.0;
  vec3 col = base * (1.0 + flash * 0.9) + vec3(flash * 0.55 + hov * 0.6);
  alpha = alpha + flash * 0.9 + hov * 0.6;

  col = mix(col, rainbow(aNode) * (1.0 + flash * 0.5), uRainbow);
  alpha = mix(alpha, max(alpha, 0.34), uRainbow) * (1.0 + uCharge * 0.15);
  size *= 1.0 - uCharge * 0.12 + uBurst * 0.6;

  // Colours and brightness of the other scenes.
  vec3 synCol = aSide > 2.5 ? mix(uPal[4], uPal[3], fract(aSeed * 7.0)) : mix(uPal[1], uPal[3], fract(aSeed * 7.0) * 0.6);
  // The action potential runs down the sending axon and, if it fires, on down the receiver.
  float arriving = uSpike < 0.8 ? exp(-sq((aSyn.y - 0.6 - uSpike * 6.0) * 2.2)) * step(2.5, aSide) : 0.0;
  float leaving = uFire > 0.0 ? exp(-sq((-aSyn.y - 0.6 - (1.0 - uFire) * 5.0) * 1.8)) * step(aSide, 2.0) * min(1.0, uFire * 3.0) : 0.0;
  float charge = max(arriving, leaving);
  synCol += charge * vec3(1.0, 0.85, 0.45) + uFire * step(aSide, 2.0) * vec3(0.35, 0.3, 0.1);
  vec3 wavCol = mix(uWaveA, uWaveB, 0.5 + 0.5 * sin(aWave.x * 0.6 + aWave.z));
  col = mix(col, synCol, uW.x);
  col = mix(col, wavCol, uW.w);
  alpha = mix(alpha, 0.55 + charge * 0.45, uW.x);
  size *= 1.0 + charge * uW.x * 1.4;
  alpha = mix(alpha, 0.22 + flash * 0.3, uW.y);
  alpha = mix(alpha, 0.2 + flash * 0.3, uW.z);
  alpha = mix(alpha, 0.5 * env + 0.06, uW.w);

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = max(1.0, size * uPx * mix(0.014, 0.0105, brainW) / -mv.z);
  float depthFade = mix(1.0, clamp(1.0 - (-mv.z - length(cameraPosition)) * 0.55, 0.2, 1.2), brainW);
  // Light the cloud like a surface: a key light, a bright rim and a faint far side.
  vec3 nrm = normalize(mat3(modelViewMatrix) * normalize((position - vec3(0.0, 0.05, -0.05)) * vec3(1.0, 1.1, 0.62)));
  float facing = nrm.z;
  float key = max(0.0, dot(nrm, normalize(vec3(-0.35, 0.75, 0.55))));
  float form = mix(0.1, 0.4 + 0.9 * key, smoothstep(-0.25, 0.45, facing)) + 0.75 * sq(1.0 - abs(facing));
  depthFade *= mix(1.0, form, brainW);
  col += front * (1.0 - gone) * vec3(0.55, 0.5, 0.45);
  alpha += front * (1.0 - gone) * 0.8;
  if (gone > 0.0) {
    float bright = step(0.985, fract(aSeed * 43.0));
    float twinkle = 0.65 + 0.35 * sin(uTime * (1.0 + aSeed * 2.0) * uCalm + aSeed * 90.0);
    col = mix(col, mix(base, vec3(1.0), 0.45), gone);
    alpha = mix(alpha, (0.24 + bright * 0.7) * twinkle, gone);
    depthFade = mix(depthFade, 1.0, gone);
    // Each star has its own place on the screen, so the sky fills any screen; they spiral on the way out.
    vec2 sky = vec2(h1(aSeed * 1.0), h1(aSeed * 2.0 + 0.37)) * 2.1 - 1.05;
    vec2 from = gl_Position.xy / gl_Position.w;
    float turn = (1.0 - gone) * 1.6 * uCalm;
    vec2 to = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * sky;
    gl_Position.xy = mix(from, to, gone) * gl_Position.w;
    gl_PointSize = mix(gl_PointSize, max(1.0, (0.011 + bright * 0.035) * uPx / -mv.z), gone);
  }
  vColor = col;
  vAlpha = alpha * depthFade * (0.15 + 0.85 * k) * behindAtlas() * (1.0 - 0.72 * uStrike);
}
`;

export const dotFragment = /* glsl */`
varying vec3 vColor;
varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = smoothstep(1.0, 0.15, d);
  gl_FragColor = vec4(vColor, a * vAlpha);
}
`;

export const fibreVertex = /* glsl */`
${COMMON}
attribute float aA, aB, aT, aColA, aColB, aRegA, aRegB, aSeed;
uniform float uBrain;
varying vec3 vColor;
varying float vAlpha;

void main() {
  vec3 p = position;
  float act = 0.0;
  if (uActive > -0.5) {
    act = mix(abs(aRegA - uActive) < 0.5 ? 1.0 : 0.0, abs(aRegB - uActive) < 0.5 ? 1.0 : 0.0, aT) * uActiveMix;
    if (act > 0.0) p += character(p, int(uActive + 0.5), aSeed, uTime) * act * uCalm;
  }
  vec3 col = mix(uPal[int(aColA + 0.5)], uPal[int(aColB + 0.5)], aT);

  // Ambient pulses run along every fibre.
  float head = fract(uTime * (0.14 + aSeed * 0.2) + aSeed * 13.0) * 2.2 - 0.4;
  float ambient = exp(-sq((aT - head) * 11.0)) * step(0.45, fract(aSeed * 31.0));

  // Signal waves: like a real synapse, only from the sending neuron (A) to the receiving one (B).
  float wave = 0.0;
  vec4 A = texelFetch(tNodes, ivec2(int(aA), 0), 0);
  vec4 B = texelFetch(tNodes, ivec2(int(aB), 0), 0);
  for (int k = 0; k < 2; k++) {
    float ta = k == 0 ? A.r : A.g;
    float tb = k == 0 ? B.r : B.g;
    if (ta < 0.0 || tb < 0.0) continue;
    float travel = tb > ta ? clamp(tb - ta, 0.14, 0.7) : 0.35;
    float h = (uTime - ta) / travel;
    if (h > -0.2 && h < 2.6) wave = max(wave, exp(-sq((aT - h) * 4.5)) + 0.35 * step(aT, h) * exp(-(h - aT) * 1.8));
  }

  float alpha = 0.13 + ambient * 0.7;
  if (uActive > -0.5) {
    col = mix(col, uRegionCol[int(uActive + 0.5)], act);
    alpha *= mix(1.0, act > 0.0 ? 2.6 : 0.2, uActiveMix);
  }
  wave = max(wave, wakeFront(position));
  col = mix(col, rainbow(aA), uRainbow);
  alpha *= (1.0 + uCharge * 0.45) * (1.0 - min(0.92, uBurst * 1.4));
  col = col + vec3(wave * 0.95 + ambient * 0.25);
  alpha += wave * 1.7;
  alpha *= 1.0 - 0.45 * uEnd * smoothstep(3.0, 6.0, uWake);
  float grow = smoothstep(0.0, 0.08, uIntro * 1.9 - 0.75 - aSeed * 0.7 - aT * 0.2);

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float depthFade = clamp(1.0 - (-mv.z - length(cameraPosition)) * 0.45, 0.25, 1.3);
  vColor = col;
  vAlpha = alpha * depthFade * grow * uBrain * behindAtlas() * (1.0 - 0.8 * uStrike);
}
`;

export const fibreFragment = /* glsl */`
varying vec3 vColor;
varying float vAlpha;
void main() { gl_FragColor = vec4(vColor, vAlpha); }
`;

export const somaVertex = /* glsl */`
${COMMON}
attribute float aNode, aColor, aRegion;
uniform float uBrain;
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec3 p = position;
  float act = (uActive > -0.5 && abs(aRegion - uActive) < 0.5) ? uActiveMix : 0.0;
  if (act > 0.0) p += character(p, int(uActive + 0.5), aNode * 0.013, uTime) * act * uCalm;
  float flash = max(nodeGlow(aNode, uTime), wakeFront(position));
  float hov = abs(aNode - uHover) < 0.5 ? 1.0 : 0.0;
  vec3 col = mix(uPal[int(aColor + 0.5)], rainbow(aNode), uRainbow);
  if (uCharge > 0.0) p *= 1.0 - 0.1 * uCharge;
  if (uBurst > 0.0) p *= 1.0 + uBurst * fract(aNode * 0.37) * 1.2;
  float dim = 1.0;
  if (uActive > -0.5) { col = mix(col, uRegionCol[int(uActive + 0.5)], act); dim = mix(1.0, act > 0.0 ? 1.3 : 0.22, uActiveMix); }
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uPx * (0.055 + uCharge * 0.008 + flash * 0.11 + hov * 0.16 + act * 0.02) / -mv.z;
  float depthFade = clamp(1.0 - (-mv.z - length(cameraPosition)) * 0.42, 0.3, 1.2);
  vColor = col + vec3(flash * 0.7 + hov * 0.4);
  vAlpha = (0.6 * dim + flash + hov) * depthFade * uBrain * smoothstep(0.5, 1.0, uIntro) * behindAtlas() * (1.0 - 0.55 * uStrike);
}
`;

export const somaFragment = /* glsl */`
varying vec3 vColor;
varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float core = smoothstep(0.34, 0.18, d);
  float halo = pow(max(0.0, 1.0 - d), 2.2) * 0.55;
  gl_FragColor = vec4(mix(vColor, vec3(1.0), core * 0.55), (core + halo) * vAlpha);
}
`;

export const skyVertex = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }
`;

// Deep violet ground with slow drifting nebula.
export const skyFragment = /* glsl */`
uniform float uTime, uAspect;
uniform vec3 uGround, uTintA, uTintB;
varying vec2 vUv;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.0), f.x), f.y);
}
float fbm(vec2 p) { return n(p) * 0.55 + n(p * 2.1) * 0.3 + n(p * 4.3) * 0.15; }
void main() {
  vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
  float a = fbm(p * 2.2 + vec2(uTime * 0.012, 0.0));
  float b = fbm(p * 3.1 - vec2(0.0, uTime * 0.016) + 7.0);
  vec3 col = uGround * (1.15 - length(p) * 0.55);
  col += uTintA * pow(a, 3.0) * 0.22;
  col += uTintB * pow(b, 3.5) * 0.2;
  col += (h(vUv * 913.0) - 0.5) / 180.0;
  gl_FragColor = vec4(col, 1.0);
}
`;

export const spriteVertex = /* glsl */`
attribute float aSize, aAlpha;
attribute vec3 aCol;
uniform float uPx, uAll;
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uPx * aSize / -mv.z;
  vColor = aCol;
  vAlpha = aAlpha * uAll;
}
`;

// Soft shoulder before the screen: overlapping glow keeps its hue and never clips to white.
export const toneShader = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`,
  fragmentShader: /* glsl */`
uniform sampler2D tDiffuse;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tDiffuse, vUv).rgb;
  float m = max(c.r, max(c.g, c.b));
  float knee = 0.6;
  if (m > knee) c *= (knee + (0.97 - knee) * (1.0 - exp(-(m - knee) / (0.97 - knee)))) / m;
  gl_FragColor = vec4(c, 1.0);
}
`,
};
