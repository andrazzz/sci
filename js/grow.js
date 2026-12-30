// Plant neurons: branching dendrites grow, axons reach for neighbours, signals run along them.
// Grown neurons and axons are painted once onto a spare canvas; each frame only draws what moves.
import { GROW, PALETTE } from './config.js';
import { canvas2d, clamp, drawGlow } from './util.js';
import { state, emit } from './state.js';

const MATURE = 1.2; // seconds until every branch of a neuron has grown

export function initGrow(section) {
  const canvas = section.querySelector('#garden');
  const countEl = section.querySelector('#grow-count');
  const plantButton = section.querySelector('#plant');
  let neurons = [], axons = [], pulses = [], seeded = false, clock = 0;
  const layer = document.createElement('canvas');
  const paint = layer.getContext('2d');
  let width = 0, height = 0; // the size neurons and the layer are laid out for

  const scale = () => (view.w < 700 ? 0.65 : 1);

  // A wandering branch as a polyline around its neuron; splits into two thinner ones.
  function branch(out, x, y, angle, length, width, depth, start) {
    const points = [[x, y]];
    const steps = 6;
    for (let i = 0; i < steps; i++) {
      angle += (Math.random() - 0.5) * 0.55;
      x += Math.cos(angle) * length / steps;
      y += Math.sin(angle) * length / steps;
      points.push([x, y]);
    }
    out.push({ points, width, start, span: 0.45 });
    if (depth > 0) {
      for (const turn of [-0.55, 0.55]) {
        if (Math.random() < 0.85) branch(out, x, y, angle + turn + (Math.random() - 0.5) * 0.4, length * 0.72, width * 0.62, depth - 1, start + 0.35);
      }
    }
  }

  function updateCount() {
    const n = neurons.length, c = axons.length;
    countEl.textContent = `Nevronov: ${n}, povezav: ${c}`;
    plantButton.disabled = n >= GROW.maxNeurons;
    section.querySelector('#grow-full').hidden = n < GROW.maxNeurons;
    section.querySelector('#grow-empty').hidden = n > 0;
  }

  // Positions are kept as fractions of the garden, so they survive a resize or a turned phone.
  function place(n) {
    n.x = n.fx * view.w;
    n.y = n.fy * view.h;
  }
  function shape(a) {
    const from = neurons[a.from], to = neurons[a.to];
    const dx = to.x - from.x, dy = to.y - from.y;
    a.c = [from.x, from.y, (from.x + to.x) / 2 + dy * a.bend, (from.y + to.y) / 2 - dx * a.bend, to.x, to.y];
    a.length = Math.hypot(dx, dy);
  }

  function plant(x, y) {
    if (neurons.length >= GROW.maxNeurons) return false;
    const color = PALETTE[(neurons.length * 2 + 1) % PALETTE.length];
    const dendrites = [];
    const arms = 5 + Math.floor(Math.random() * 3);
    for (let i = 0; i < arms; i++) {
      branch(dendrites, 0, 0, i / arms * Math.PI * 2 + Math.random() * 0.5, 26 + Math.random() * 22, 2.6, 2, 0);
    }
    const neuron = { fx: x / view.w, fy: y / view.h, x, y, color, dendrites, age: state.reduced ? 10 : 0, flash: 1, out: [], rest: 0, painted: false };
    const index = neurons.length;
    neurons.push(neuron);
    neurons
      .map((o, i) => [Math.hypot(o.x - x, o.y - y), i])
      .filter(([d, i]) => i !== index && d < Math.max(GROW.reach * scale(), view.w * 0.2))
      .sort((a, b) => a[0] - b[0])
      .slice(0, GROW.links)
      .forEach(([, i], k) => {
        // One-way connections: the new neuron sends to one neighbour and listens to the next.
        const [from, to] = k % 2 ? [i, index] : [index, i];
        const axon = { from, to, bend: (Math.random() - 0.5) * 0.55, grown: state.reduced ? 1 : 0, painted: false };
        shape(axon);
        axons.push(axon);
        neurons[from].out.push(axon);
      });
    updateCount();
    emit('plant', neurons.length);
    return true;
  }

  function fire(i, hops) {
    const n = neurons[i];
    n.flash = 1; n.rest = 0.9;
    if (hops <= 0 || pulses.length > 120) return;
    for (const axon of n.out) pulses.push({ axon, u: 0, hops: hops - 1 });
  }

  const at = (c, u) => {
    const v = 1 - u;
    return [v * v * c[0] + 2 * v * u * c[2] + u * u * c[4], v * v * c[1] + 2 * v * u * c[3] + u * u * c[5]];
  };

  function plantSomewhere() {
    // Pick the emptiest of a few random spots, clear of the text.
    const wide = view.w > 860;
    let best = null, bestD = -1;
    const text = section.querySelector('.column');
    const top = wide ? view.h * 0.14 : Math.min(view.h * 0.6, text.offsetTop + text.offsetHeight + 30);
    for (let k = 0; k < 14; k++) {
      const x = view.w * (wide ? 0.4 + Math.random() * 0.52 : 0.1 + Math.random() * 0.8);
      const y = top + Math.random() * (view.h * (wide ? 0.86 : 0.94) - top);
      const d = Math.min(1e9, ...neurons.map((n) => Math.hypot(n.x - x, n.y - y)));
      if (d > bestD) { bestD = d; best = [x, y]; }
    }
    return plant(...best);
  }

  function drawAxon(ctx, a) {
    const grad = ctx.createLinearGradient(a.c[0], a.c[1], a.c[4], a.c[5]);
    grad.addColorStop(0, neurons[a.from].color);
    grad.addColorStop(1, neurons[a.to].color);
    ctx.strokeStyle = grad;
    ctx.beginPath();
    for (let s = 0; s <= 24; s++) ctx[s ? 'lineTo' : 'moveTo'](...at(a.c, s / 24 * a.grown));
    ctx.globalAlpha = 0.14; ctx.lineWidth = 6; ctx.stroke();
    ctx.globalAlpha = 0.75; ctx.lineWidth = 1.3; ctx.stroke();
    if (a.grown >= 1) {
      // A terminal bouton just before the receiving neuron shows which way the connection runs.
      ctx.globalAlpha = 0.9;
      drawGlow(ctx, neurons[a.to].color, ...at(a.c, 1 - Math.min(0.3, 22 * scale() / Math.max(1, a.length))), 7 * scale());
    }
  }

  // Branches by thickness, so a whole neuron takes three strokes.
  function paths(n) {
    if (n.paths) return n.paths;
    const byWidth = new Map();
    for (const b of n.dendrites) {
      if (!byWidth.has(b.width)) byWidth.set(b.width, new Path2D());
      const path = byWidth.get(b.width);
      path.moveTo(...b.points[0]);
      for (const p of b.points) path.lineTo(...p);
    }
    return (n.paths = byWidth);
  }

  function strokeGrown(ctx, n, glowAlpha, coreAlpha) {
    ctx.save();
    ctx.translate(n.x, n.y);
    ctx.scale(scale(), scale());
    ctx.strokeStyle = n.color;
    for (const [width, path] of paths(n)) {
      ctx.globalAlpha = glowAlpha; ctx.lineWidth = width * 4; ctx.stroke(path);
      ctx.globalAlpha = coreAlpha; ctx.lineWidth = width; ctx.stroke(path);
    }
    ctx.restore();
  }

  function drawGrowing(ctx, n) {
    const k = scale();
    ctx.strokeStyle = n.color;
    for (const b of n.dendrites) {
      const u = clamp((n.age - b.start) / b.span, 0, 1);
      if (u <= 0) continue;
      const last = Math.max(1, Math.round(u * (b.points.length - 1)));
      ctx.beginPath();
      ctx.moveTo(n.x + b.points[0][0] * k, n.y + b.points[0][1] * k);
      for (let i = 1; i <= last; i++) ctx.lineTo(n.x + b.points[i][0] * k, n.y + b.points[i][1] * k);
      ctx.globalAlpha = 0.1 + n.flash * 0.2; ctx.lineWidth = b.width * 4 * k; ctx.stroke();
      ctx.globalAlpha = 0.7 + n.flash * 0.3; ctx.lineWidth = b.width * k; ctx.stroke();
    }
  }

  function drawTips(ctx, n) {
    const k = scale();
    ctx.globalAlpha = 0.8;
    for (const b of n.dendrites) {
      if (b.width >= 1.4) continue;
      const [x, y] = b.points.at(-1);
      drawGlow(ctx, n.color, n.x + x * k, n.y + y * k, 4 * k);
    }
  }

  // Lay everything out again and repaint the spare canvas from scratch.
  function relayout() {
    width = view.w; height = view.h;
    layer.width = canvas.width;
    layer.height = canvas.height;
    const dpr = canvas.width / view.w;
    paint.setTransform(dpr, 0, 0, dpr, 0, 0);
    paint.globalCompositeOperation = 'lighter';
    paint.lineCap = 'round';
    paint.lineJoin = 'round';
    neurons.forEach((n) => { place(n); n.painted = false; });
    axons.forEach((a) => { shape(a); a.painted = false; });
  }

  const view = canvas2d(canvas, ({ ctx, w, h }, dt) => {
    if (w !== width || h !== height || layer.width !== canvas.width) relayout();
    if (!seeded) { seeded = true; for (let i = 0; i < GROW.seedNeurons; i++) plantSomewhere(); }
    const step = dt * state.tempo * (state.reduced ? 0.4 : 1);
    clock += step;
    if (clock > 1.1 && neurons.length) {
      clock = 0;
      const senders = neurons.map((_, i) => i).filter((i) => neurons[i].out.length);
      const pool = senders.length ? senders : neurons.map((_, i) => i);
      fire(pool[Math.floor(Math.random() * pool.length)], 4);
    }

    for (const a of axons) {
      a.grown = Math.min(1, a.grown + dt * 0.9);
      if (a.grown >= 1 && !a.painted) { drawAxon(paint, a); a.painted = true; }
    }
    for (const n of neurons) {
      n.age += dt;
      n.flash = Math.max(0, n.flash - dt * 2);
      n.rest = Math.max(0, n.rest - dt);
      if (n.age >= MATURE && !n.painted) {
        strokeGrown(paint, n, 0.1, 0.7);
        drawTips(paint, n);
        paint.globalAlpha = 1;
        drawGlow(paint, n.color, n.x, n.y, 20 * scale());
        n.painted = true;
      }
    }

    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalAlpha = 1;
    ctx.drawImage(layer, 0, 0, w, h);
    for (const a of axons) if (!a.painted) drawAxon(ctx, a);
    for (const n of neurons) {
      if (!n.painted) {
        drawGrowing(ctx, n);
        ctx.globalAlpha = 1;
        drawGlow(ctx, n.color, n.x, n.y, 20 * scale() + n.flash * 30);
      } else if (n.flash > 0.02) {
        strokeGrown(ctx, n, n.flash * 0.2, n.flash * 0.3);
        ctx.globalAlpha = n.flash;
        drawGlow(ctx, n.color, n.x, n.y, 20 * scale() + n.flash * 30);
      }
    }

    pulses = pulses.filter((p) => {
      p.u += step * 260 / Math.max(60, p.axon.length);
      const target = neurons[p.axon.to];
      if (p.u >= 1) {
        if (target.rest <= 0) fire(p.axon.to, p.hops);
        return false;
      }
      for (let k = 0; k < 5; k++) {
        const u = p.u - k * 0.035;
        if (u < 0) break;
        ctx.globalAlpha = 1 - k * 0.2;
        drawGlow(ctx, target.color, ...at(p.axon.c, u), 11 - k * 1.6);
      }
      return true;
    });
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  });

  // A tap or click plants; a swipe scrolls the page.
  let down = null;
  canvas.addEventListener('pointerdown', (e) => { down = e.button === 0 ? [e.clientX, e.clientY] : null; });
  canvas.addEventListener('pointerup', (e) => {
    if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 10) {
      const r = canvas.getBoundingClientRect();
      plant(e.clientX - r.left, e.clientY - r.top);
    }
    down = null;
  });
  plantButton.addEventListener('click', plantSomewhere);
  section.querySelector('#grow-clear').addEventListener('click', () => {
    neurons = []; axons = []; pulses = []; seeded = true;
    width = 0; // wipes the spare canvas on the next frame
    updateCount();
  });
  updateCount();

  return {
    frame: view.frame,
    fire,
    /** A seed at a share of the garden's width and height. */
    plantAt(x, y) { if (view.w) plant(x * view.w, y * view.h); },
    clear() { neurons = []; axons = []; pulses = []; seeded = true; width = 0; updateCount(); },
    /** The visitor's garden as it is, and how to bring it back (the cinema borrows it). */
    snapshot: () => ({ neurons, axons, pulses, seeded, clock }),
    restore(saved) { ({ neurons, axons, pulses, seeded, clock } = saved); width = 0; updateCount(); },
    get neurons() { return neurons.length; },
    get connections() { return axons.length; },
    get signals() { return pulses.map((p) => [p.axon.from, p.axon.to]); },
    get links() { return axons.map((a) => [a.from, a.to]); },
    positions: () => neurons.map((n) => ({ x: n.x, y: n.y })),
    quiet() { pulses = []; clock = -1e9; },
  };
}
