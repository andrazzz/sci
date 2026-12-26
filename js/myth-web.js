// The threads behind the myths: a still mesh of neurons, with sparks running along it.
import { PALETTE } from './config.js';
import { canvas2d, drawGlow, rng } from './util.js';
import { state } from './state.js';

const SPARKS = 26;

export function initMythWeb(canvas) {
  const mesh = document.createElement('canvas');
  let w = 0, h = 0, links = 0, drawn = false;
  let ends = new Float32Array(0); // per link: x1, y1, cx, cy, x2, y2
  const on = new Uint16Array(SPARKS), u = new Float32Array(SPARKS), speed = new Float32Array(SPARKS);

  function build(width, height) {
    w = width; h = height; drawn = false;
    const random = rng(2191);
    // A jittered grid, so neurons cover the whole page without clumps.
    const cols = Math.max(3, Math.round(w / 190)), rows = Math.max(4, Math.round(h / 150));
    const nodes = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      nodes.push([(c + 0.15 + random() * 0.7) * w / cols, (r + 0.15 + random() * 0.7) * h / rows, Math.floor(random() * PALETTE.length)]);
    }
    const pairs = [];
    nodes.forEach((a, i) => {
      nodes.map((b, j) => [Math.hypot(a[0] - b[0], a[1] - b[1]), j])
        .filter(([, j]) => j > i).sort((x, y) => x[0] - y[0]).slice(0, 2).forEach(([, j]) => pairs.push([a, nodes[j]]));
    });
    links = pairs.length;
    ends = new Float32Array(links * 6);
    mesh.width = canvas.width; mesh.height = canvas.height;
    const g = mesh.getContext('2d');
    g.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
    g.globalCompositeOperation = 'lighter';
    g.lineWidth = 1;
    pairs.forEach(([a, b], i) => {
      const bend = (random() - 0.5) * 0.5;
      const cx = (a[0] + b[0]) / 2 + (b[1] - a[1]) * bend, cy = (a[1] + b[1]) / 2 - (b[0] - a[0]) * bend;
      ends.set([a[0], a[1], cx, cy, b[0], b[1]], i * 6);
      const paint = g.createLinearGradient(a[0], a[1], b[0], b[1]);
      paint.addColorStop(0, PALETTE[a[2]]); paint.addColorStop(1, PALETTE[b[2]]);
      g.strokeStyle = paint; g.globalAlpha = 0.26;
      g.beginPath(); g.moveTo(a[0], a[1]); g.quadraticCurveTo(cx, cy, b[0], b[1]); g.stroke();
    });
    g.globalAlpha = 0.6;
    for (const n of nodes) drawGlow(g, PALETTE[n[2]], n[0], n[1], 7 + random() * 9);
    for (let s = 0; s < SPARKS; s++) { on[s] = Math.floor(random() * links); u[s] = random(); speed[s] = 0.25 + random() * 0.55; }
  }

  const view = canvas2d(canvas, ({ ctx, w: width, h: height }, dt) => {
    if (width !== w || height !== h) build(width, height);
    if (state.reduced && drawn) return; // still picture
    drawn = true;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(mesh, 0, 0, w, h);
    if (state.reduced) return;
    ctx.globalCompositeOperation = 'lighter';
    for (let s = 0; s < SPARKS; s++) {
      u[s] += speed[s] * dt * state.tempo;
      if (u[s] >= 1) { u[s] = 0; on[s] = (on[s] + 7) % links; }
      const i = on[s] * 6, t = u[s], m = 1 - t;
      const x = m * m * ends[i] + 2 * m * t * ends[i + 2] + t * t * ends[i + 4];
      const y = m * m * ends[i + 1] + 2 * m * t * ends[i + 3] + t * t * ends[i + 5];
      drawGlow(ctx, PALETTE[s % PALETTE.length], x, y, 9);
    }
    ctx.globalCompositeOperation = 'source-over';
  });
  return view;
}
