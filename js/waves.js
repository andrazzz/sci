// Brain-wave states: they recolour and re-time the whole page, and draw the waves
// that leave a small brain and roll into the landscape.
import { WAVES } from './data/waves.js';
import { el, cites, tag } from './cite.js';
import { buildGraph } from './brain-data.js';
import { canvas2d, drawGlow } from './util.js';
import { state, emit, on } from './state.js';

const LINES = 26;
const STEPS = 90;

export function setMode(mode) {
  state.mode = mode;
  state.tempo = WAVES[mode].tempo;
  const root = document.documentElement.style;
  root.setProperty('--wave-a', WAVES[mode].colors[0]);
  root.setProperty('--wave-b', WAVES[mode].colors[1]);
  root.setProperty('--ground', WAVES[mode].ground);
  document.documentElement.dataset.mode = mode;
  emit('mode', mode);
}

// A small brain seen from the side (front to the left), in units of its radius.
function sideBrain() {
  const graph = buildGraph(300);
  const nodes = graph.nodes.map((n) => ({ x: -n.z / 1.45, y: -(n.y + 0.1) / 1.45, color: n.color }));
  // Its outline: the neuron farthest from the middle in each direction.
  const outline = [];
  for (let k = 0; k < LINES; k++) {
    // Only the lower half and the sides send lines down into the landscape.
    const a = -0.35 + (k / (LINES - 1)) * (Math.PI + 0.7);
    let best = 0, bestReach = -Infinity;
    nodes.forEach((n, i) => {
      const off = Math.abs(Math.atan2(Math.sin(Math.atan2(n.y, n.x) - a), Math.cos(Math.atan2(n.y, n.x) - a)));
      const reach = Math.hypot(n.x, n.y) - off * 2.2;
      if (reach > bestReach) { bestReach = reach; best = i; }
    });
    outline.push({ ...nodes[best], angle: a });
  }
  return { nodes, edges: graph.edges.filter((e) => e.len < 0.5), outline: outline.reverse() }; // left to right
}

export function initWaves(section) {
  const text = section.querySelector('#wave-text');
  const modes = section.querySelector('.modes');
  const radios = Object.entries(WAVES).map(([id, band]) => {
    const input = el('input', null);
    input.type = 'radio'; input.name = 'mode'; input.value = id;
    // Its own little trace: as many cycles as one second holds, within reason.
    const cycles = Math.min(band.hz, 30);
    let d = 'M0 12';
    for (let x = 1; x <= 96; x++) d += ` L${x} ${(12 - Math.sin(x / 96 * cycles * Math.PI * 2) * 9 * Math.min(1, band.amp)).toFixed(1)}`;
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    line.setAttribute('viewBox', '0 0 96 24');
    line.setAttribute('aria-hidden', 'true');
    line.innerHTML = `<path d="${d}" fill="none" stroke="currentColor" stroke-width="1.3"/>`;
    const label = el('label', null, input, el('span', 'band', el('b', null, band.name), el('small', null, `${band.range} Hz`), line));
    label.style.setProperty('--a', band.colors[0]);
    modes.append(label);
    input.addEventListener('change', () => setMode(id));
    return input;
  });
  const describe = () => {
    const band = WAVES[state.mode];
    for (const r of radios) r.checked = r.value === state.mode;
    text.replaceChildren(
      el('div', 'real', tag('real'), el('p', null, el('b', null, `${band.name}, ${band.range} valov na sekundo: ${band.when}. `), band.t, ' ', cites(band.s))),
      ...(band.vida ? [el('div', 'fiction', tag('fiction'), el('p', null, band.vida))] : []),
    );
  };
  on('mode', describe);
  describe();

  const brain = sideBrain();
  let t = 0, hz = WAVES.alfa.hz, layout = null;
  const view = canvas2d(section.querySelector('#eeg'), ({ ctx, w, h }, dt) => {
    const mode = WAVES[state.mode];
    hz += (mode.hz - hz) * Math.min(1, dt * 3);
    t += dt * mode.tempo * (state.reduced ? 0.15 : 1);
    const wide = w > 860;
    const cx = w * (wide ? 0.66 : 0.5), cy = h * (wide ? 0.34 : 0.2);
    const r = wide ? Math.min(w * 0.16, h * 0.26) : Math.min(w * 0.34, h * 0.17);
    const cycles = 2 + hz * 0.2;
    const amp = mode.amp;
    const fast = mode.hz > 15;
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // Each line leaves the outline, swells as it comes nearer and fades into the landscape.
    const end = [];
    brain.outline.forEach((n, l) => {
      const f = l / (LINES - 1);
      const x0 = cx + n.x * r, y0 = cy + n.y * r;
      const x1 = x0 + Math.cos(n.angle) * r * 0.9, y1 = y0 + Math.sin(n.angle) * r * 0.7 + r * 0.25;
      const x3 = w * 0.5 + (f - 0.5) * w * 1.7, y3 = h * (0.9 + 0.1 * Math.sin(f * Math.PI));
      const x2 = x0 + (x3 - x0) * 0.45, y2 = cy + (y3 - cy) * 0.55;
      const curve = (u) => {
        const v = 1 - u;
        const x = v * v * v * x0 + 3 * v * v * u * x1 + 3 * v * u * u * x2 + u * u * u * x3;
        const y = v * v * v * y0 + 3 * v * v * u * y1 + 3 * v * u * u * y2 + u * u * u * y3;
        return [x, y];
      };
      // The wave runs outwards, across its line, and grows with the distance from the brain.
      const point = (u) => {
        const [x, y] = curve(u);
        const [ax, ay] = curve(Math.min(1, u + 0.02)), [bx, by] = curve(Math.max(0, u - 0.02));
        const length = Math.hypot(ax - bx, ay - by) || 1;
        const swell = Math.pow(u, 1.5) * Math.min(h * 0.035, w * 0.035) * amp;
        const wave = Math.sin(u * cycles * 6.283 - t * 5 + l * 0.42)
          + 0.4 * Math.sin(u * cycles * 13.1 - t * 8 + l * 1.3)
          + (fast ? 0.45 * Math.sin(u * cycles * 29 - t * 13 + l * 3) : 0);
        return [x - (ay - by) / length * wave * swell, y + (ax - bx) / length * wave * swell];
      };
      const color = mode.colors[l % 2];
      const fade = ctx.createLinearGradient(x0, y0, x3, y3);
      fade.addColorStop(0, color);
      fade.addColorStop(0.6, color + 'aa');
      fade.addColorStop(1, color + '00');
      ctx.strokeStyle = fade;
      ctx.beginPath();
      for (let s = 0; s <= STEPS; s++) ctx[s ? 'lineTo' : 'moveTo'](...point(s / STEPS));
      ctx.globalAlpha = 0.13; ctx.lineWidth = 7; ctx.stroke();
      ctx.globalAlpha = 0.85; ctx.lineWidth = 1.3; ctx.stroke();
      const u = (t * 0.16 + l * 0.137) % 1;
      ctx.globalAlpha = 1 - u * 0.7;
      drawGlow(ctx, color, ...point(u), 7 + u * 14);
      end.push(point(0.999));
    });
    layout = { centre: [cx, cy], radius: r, starts: brain.outline.map((n) => [cx + n.x * r, cy + n.y * r]), ends: end };

    // The brain the lines come from, breathing with the same rhythm.
    ctx.strokeStyle = mode.colors[0];
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.22;
    ctx.beginPath();
    for (const e of brain.edges) {
      const a = brain.nodes[e.a], b = brain.nodes[e.b];
      ctx.moveTo(cx + a.x * r, cy + a.y * r);
      ctx.lineTo(cx + b.x * r, cy + b.y * r);
    }
    ctx.stroke();
    brain.nodes.forEach((n, i) => {
      const pulse = Math.max(0, Math.sin(Math.hypot(n.x, n.y) * 7 - t * 5)) ** 3;
      ctx.globalAlpha = 0.35 + pulse * 0.65;
      drawGlow(ctx, mode.colors[i % 2], cx + n.x * r, cy + n.y * r, 3.5 + pulse * 7);
    });
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  });
  return { frame: view.frame, get layout() { return layout; } };
}
