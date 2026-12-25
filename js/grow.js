// Plant neurons: branching dendrites grow, axons reach for neighbours, signals run along them.
import { GROW, PALETTE } from './config.js';
import { canvas2d, clamp, drawGlow } from './util.js';
import { state, emit } from './state.js';

export function initGrow(section) {
  const canvas = section.querySelector('#garden');
  const countEl = section.querySelector('#grow-count');
  const plantButton = section.querySelector('#plant');
  let neurons = [], axons = [], pulses = [], seeded = false, clock = 0;

  // A wandering branch as a polyline; splits into two thinner ones.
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

  function plant(x, y) {
    if (neurons.length >= GROW.maxNeurons) return false;
    const scale = view.w < 700 ? 0.65 : 1;
    const color = PALETTE[(neurons.length * 2 + 1) % PALETTE.length];
    const dendrites = [];
    const arms = 5 + Math.floor(Math.random() * 3);
    for (let i = 0; i < arms; i++) {
      branch(dendrites, x, y, i / arms * Math.PI * 2 + Math.random() * 0.5, (26 + Math.random() * 22) * scale, 2.6 * scale, 2, 0);
    }
    const neuron = { x, y, color, dendrites, age: state.reduced ? 10 : 0, flash: 1, links: [], rest: 0 };
    const index = neurons.length;
    neurons.push(neuron);
    neurons
      .map((o, i) => [Math.hypot(o.x - x, o.y - y), i])
      .filter(([d, i]) => i !== index && d < Math.max(GROW.reach * scale, view.w * 0.2))
      .sort((a, b) => a[0] - b[0])
      .slice(0, GROW.links)
      .forEach(([d, i]) => {
        const o = neurons[i];
        const bend = (Math.random() - 0.5) * d * 0.55;
        const cx = (x + o.x) / 2 - (o.y - y) / d * bend, cy = (y + o.y) / 2 + (o.x - x) / d * bend;
        const axon = { from: index, to: i, c: [x, y, cx, cy, o.x, o.y], grown: state.reduced ? 1 : 0, length: d };
        axons.push(axon);
        neuron.links.push(axon);
        o.links.push(axon);
      });
    updateCount();
    emit('plant', neurons.length);
    return true;
  }

  function fire(i, hops) {
    const n = neurons[i];
    n.flash = 1; n.rest = 0.9;
    if (hops <= 0 || pulses.length > 120) return;
    for (const axon of n.links) pulses.push({ axon, forward: axon.from === i, u: 0, hops: hops - 1 });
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

  const view = canvas2d(canvas, ({ ctx, w, h }, dt) => {
    if (!seeded) { seeded = true; for (let i = 0; i < GROW.seedNeurons; i++) plantSomewhere(); }
    const step = dt * state.tempo * (state.reduced ? 0.4 : 1);
    clock += step;
    if (clock > 1.1 && neurons.length) { clock = 0; fire(Math.floor(Math.random() * neurons.length), 3); }

    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const a of axons) {
      a.grown = Math.min(1, a.grown + dt * 0.9);
      const from = neurons[a.from], to = neurons[a.to];
      const grad = ctx.createLinearGradient(a.c[0], a.c[1], a.c[4], a.c[5]);
      grad.addColorStop(0, from.color);
      grad.addColorStop(1, to.color);
      ctx.strokeStyle = grad;
      ctx.beginPath();
      for (let s = 0; s <= 24; s++) ctx[s ? 'lineTo' : 'moveTo'](...at(a.c, s / 24 * a.grown));
      ctx.globalAlpha = 0.14; ctx.lineWidth = 6; ctx.stroke();
      ctx.globalAlpha = 0.75; ctx.lineWidth = 1.3; ctx.stroke();
    }

    for (const n of neurons) {
      n.age += dt;
      n.flash = Math.max(0, n.flash - dt * 2);
      n.rest = Math.max(0, n.rest - dt);
      ctx.strokeStyle = n.color;
      for (const b of n.dendrites) {
        const u = clamp((n.age - b.start) / b.span, 0, 1);
        if (u <= 0) continue;
        const last = Math.max(1, Math.round(u * (b.points.length - 1)));
        ctx.beginPath();
        ctx.moveTo(...b.points[0]);
        for (let i = 1; i <= last; i++) ctx.lineTo(...b.points[i]);
        ctx.globalAlpha = 0.1 + n.flash * 0.2; ctx.lineWidth = b.width * 4; ctx.stroke();
        ctx.globalAlpha = 0.7 + n.flash * 0.3; ctx.lineWidth = b.width; ctx.stroke();
        if (u >= 1 && b.width < 1.4) { ctx.globalAlpha = 0.8; drawGlow(ctx, n.color, ...b.points.at(-1), 4 + n.flash * 4); }
      }
      ctx.globalAlpha = 1;
      drawGlow(ctx, n.color, n.x, n.y, 20 + n.flash * 30);
    }

    pulses = pulses.filter((p) => {
      p.u += step * 260 / Math.max(60, p.axon.length);
      const target = p.forward ? p.axon.to : p.axon.from;
      if (p.u >= 1) {
        if (neurons[target].rest <= 0) fire(target, p.hops);
        return false;
      }
      for (let k = 0; k < 5; k++) {
        const u = p.u - k * 0.035;
        if (u < 0) break;
        ctx.globalAlpha = 1 - k * 0.2;
        drawGlow(ctx, neurons[target].color, ...at(p.axon.c, p.forward ? u : 1 - u), 11 - k * 1.6);
      }
      return true;
    });
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  });

  // A tap or click plants; a swipe scrolls the page.
  let down = null;
  canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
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
    updateCount();
  });
  updateCount();

  return {
    frame: view.frame,
    get neurons() { return neurons.length; },
    get connections() { return axons.length; },
  };
}
