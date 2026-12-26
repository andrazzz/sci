export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt));

// Deterministic random so the brain looks the same on every visit.
export function rng(seed = 7) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Smooth 3D value noise in [-1, 1].
export function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const s = (t) => t * t * (3 - 2 * t);
  const xf = s(x - xi), yf = s(y - yi), zf = s(z - zi);
  const h = (a, b, c) => {
    let n = Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(c, 1440662683);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 2147483648 - 1;
  };
  const x1 = lerp(h(xi, yi, zi), h(xi + 1, yi, zi), xf);
  const x2 = lerp(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), xf);
  const x3 = lerp(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), xf);
  const x4 = lerp(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), xf);
  return lerp(lerp(x1, x2, yf), lerp(x3, x4, yf), zf);
}

// Canvas helper: size a 2D canvas to its box and only animate while it is on screen.
export function canvas2d(canvas, draw) {
  const ctx = canvas.getContext('2d');
  // sizes counts the resizes: each one wipes the picture.
  const view = { ctx, w: 0, h: 0, sizes: 0, visible: false };
  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    view.w = canvas.clientWidth;
    view.h = canvas.clientHeight;
    view.sizes++;
    canvas.width = Math.max(1, Math.round(view.w * dpr));
    canvas.height = Math.max(1, Math.round(view.h * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([e]) => { view.visible = e.isIntersecting; }).observe(canvas);
  resize();
  view.frame = (dt) => { if (view.visible && view.w) draw(view, dt); };
  return view;
}

// Cached radial glow sprite, much cheaper than shadowBlur.
const sprites = new Map();
export function glow(color) {
  let s = sprites.get(color);
  if (!s) {
    s = document.createElement('canvas');
    s.width = s.height = 128;
    const g = s.getContext('2d');
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.12, color);
    grad.addColorStop(0.4, color + '44');
    grad.addColorStop(1, color + '00');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    sprites.set(color, s);
  }
  return s;
}
export const drawGlow = (ctx, color, x, y, r) => ctx.drawImage(glow(color), x - r, y - r, r * 2, r * 2);
