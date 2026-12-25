// Force-directed web of named memories. Drag to pull it apart, pick one to see what it wakes.
import { MEMORIES, LINKS } from './content.js';
import { PALETTE } from './config.js';
import { canvas2d, clamp, drawGlow, rng } from './util.js';
import { state, emit } from './state.js';

export function initMemory(section) {
  const canvas = section.querySelector('#web');
  const rand = rng(77);
  const nodes = MEMORIES.map(([id, title, color, text], i) => ({
    id, title, text, color: PALETTE[color], x: Math.cos(i * 2.4) * (0.2 + rand() * 0.8), y: Math.sin(i * 2.4) * (0.2 + rand() * 0.8),
    vx: 0, vy: 0, links: [], pulse: 0,
  }));
  const byId = Object.fromEntries(nodes.map((n, i) => [n.id, i]));
  const links = LINKS.map(([a, b, why]) => ({ a: byId[a], b: byId[b], why, bend: (rand() - 0.5) * 0.35, seed: rand() }));
  links.forEach((l, i) => { nodes[l.a].links.push(i); nodes[l.b].links.push(i); });

  let selected = -1, hover = -1, drag = null, chain = [], chainTime = 0, shown = 0, t = 0;
  const trail = section.querySelector('#trail');
  const list = section.querySelector('#memory-list');

  const items = nodes.map((n, i) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = n.title;
    b.style.setProperty('--c', n.color);
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => choose(i));
    li.append(b);
    list.append(li);
    return b;
  });

  const paragraph = (title, text, why) => {
    const p = document.createElement('p');
    if (why) {
      const em = document.createElement('em');
      em.textContent = `${why}…`;
      p.append(em);
    }
    const strong = document.createElement('strong');
    strong.textContent = title;
    p.append(strong, document.createTextNode(text));
    return p;
  };

  // Follow links from the chosen memory, never back to one already visited.
  function wake(start) {
    const path = [];
    const seen = new Set([start]);
    let at = start;
    for (let k = 0; k < 3; k++) {
      const options = nodes[at].links.filter((li) => !seen.has(links[li].a === at ? links[li].b : links[li].a));
      if (!options.length) break;
      const forward = options.filter((li) => links[li].a === at);
      const pool = forward.length ? forward : options;
      const li = pool[Math.floor(Math.random() * pool.length)];
      const to = links[li].a === at ? links[li].b : links[li].a;
      path.push({ from: at, to, link: li });
      seen.add(to);
      at = to;
    }
    return path;
  }

  function choose(i) {
    selected = i;
    items.forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
    chain = i < 0 ? [] : wake(i);
    chainTime = 0; shown = 0;
    trail.replaceChildren();
    section.querySelector('#memory-clear').hidden = i < 0;
    if (i < 0) return;
    nodes[i].pulse = 1;
    trail.append(paragraph(nodes[i].title, nodes[i].text));
    emit('memory', i);
  }
  section.querySelector('#memory-clear').addEventListener('click', () => choose(-1));
  section.querySelector('#memory-scatter').addEventListener('click', () => {
    for (const n of nodes) { n.vx += (Math.random() - 0.5) * 7; n.vy += (Math.random() - 0.5) * 7; }
  });

  const step = (dt) => {
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      for (let j = i + 1; j < nodes.length; j++) {
        const b = nodes[j];
        const dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy + 0.006;
        const f = 0.042 / d2 * dt;
        a.vx += dx * f; a.vy += dy * f; b.vx -= dx * f; b.vy -= dy * f;
      }
      a.vx -= a.x * 0.85 * dt; a.vy -= a.y * 0.85 * dt;
      if (!state.reduced) { a.vx += Math.sin(t * 0.7 + i) * 0.02 * dt; a.vy += Math.cos(t * 0.6 + i * 2) * 0.02 * dt; }
    }
    for (const l of links) {
      const a = nodes[l.a], b = nodes[l.b];
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.001;
      const f = (d - 0.38) * 1.6 * dt / d;
      a.vx += dx * f; a.vy += dy * f; b.vx -= dx * f; b.vy -= dy * f;
    }
    const friction = Math.exp(-3.2 * dt);
    nodes.forEach((n, i) => {
      if (drag?.node === i) return;
      n.vx *= friction; n.vy *= friction;
      n.x = clamp(n.x + n.vx * dt, -1.6, 1.6); n.y = clamp(n.y + n.vy * dt, -1.6, 1.6);
    });
  };
  for (let i = 0; i < 400; i++) step(1 / 30);

  let box = { cx: 0, cy: 0, sx: 1, sy: 1 };
  const fit = (w, h) => {
    const wide = w > 860;
    const left = wide ? Math.min(460, w * 0.36) : 16;
    const right = wide ? 60 : 16;
    const top = wide ? 80 : 20;
    const xs = nodes.map((n) => Math.abs(n.x)), ys = nodes.map((n) => Math.abs(n.y));
    const mx = drag ? box.mx : Math.max(1, ...xs), my = drag ? box.my : Math.max(1, ...ys);
    box = { cx: (left + w - right) / 2, cy: (top + h - 20) / 2, sx: (w - left - right) / 2 / mx, sy: (h - top - 20) / 2 / my, mx, my };
  };
  const sx = (n) => box.cx + n.x * box.sx;
  const sy = (n) => box.cy + n.y * box.sy;
  const control = (l) => {
    const ax = sx(nodes[l.a]), ay = sy(nodes[l.a]), bx = sx(nodes[l.b]), by = sy(nodes[l.b]);
    return [ax, ay, (ax + bx) / 2 - (by - ay) * l.bend, (ay + by) / 2 + (bx - ax) * l.bend, bx, by];
  };
  const along = (c, u) => {
    const v = 1 - u;
    return [v * v * c[0] + 2 * v * u * c[2] + u * u * c[4], v * v * c[1] + 2 * v * u * c[3] + u * u * c[5]];
  };

  const view = canvas2d(canvas, ({ ctx, w, h }, dt) => {
    t += dt * state.tempo;
    step(Math.min(dt, 1 / 30));
    fit(w, h);
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';
    const near = new Set();
    const focus = selected >= 0 ? selected : hover;
    if (focus >= 0) for (const li of nodes[focus].links) { near.add(links[li].a); near.add(links[li].b); }

    for (const l of links) {
      const c = control(l);
      const hot = l.a === focus || l.b === focus;
      const grad = ctx.createLinearGradient(c[0], c[1], c[4], c[5]);
      grad.addColorStop(0, nodes[l.a].color);
      grad.addColorStop(1, nodes[l.b].color);
      ctx.strokeStyle = grad;
      ctx.beginPath();
      ctx.moveTo(c[0], c[1]);
      ctx.quadraticCurveTo(c[2], c[3], c[4], c[5]);
      ctx.globalAlpha = hot ? 0.22 : 0.06; ctx.lineWidth = hot ? 7 : 5; ctx.stroke();
      ctx.globalAlpha = focus < 0 ? 0.5 : hot ? 0.95 : 0.18; ctx.lineWidth = hot ? 1.8 : 1; ctx.stroke();
      const [px, py] = along(c, (t * (0.12 + l.seed * 0.1) + l.seed) % 1);
      ctx.globalAlpha = hot || focus < 0 ? 0.9 : 0.25;
      drawGlow(ctx, nodes[l.a].color, px, py, hot ? 8 : 5);
    }

    // The evoking path, drawn hop by hop.
    if (chain.length) {
      chainTime += dt * (state.reduced ? 100 : 0.8);
      chain.forEach((hop, k) => {
        const u = clamp(chainTime - k, 0, 1);
        if (u <= 0) return;
        const l = links[hop.link];
        const c = control(l);
        const dir = l.a === hop.from ? (s) => s : (s) => 1 - s;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.globalAlpha = 0.9;
        ctx.beginPath();
        for (let s = 0; s <= 30; s++) ctx[s ? 'lineTo' : 'moveTo'](...along(c, dir(s / 30 * u)));
        ctx.stroke();
        const head = along(c, dir(u < 1 ? u : (t * 0.6 + k * 0.3) % 1));
        ctx.globalAlpha = 1;
        drawGlow(ctx, nodes[hop.to].color, head[0], head[1], u < 1 ? 28 : 13);
        if (u >= 1 && shown <= k) {
          shown = k + 1;
          nodes[hop.to].pulse = 1;
          trail.append(paragraph(nodes[hop.to].title, nodes[hop.to].text, l.why));
        }
      });
    }

    const inChain = new Set(chain.flatMap((hop) => [hop.from, hop.to]));
    nodes.forEach((n, i) => {
      const x = sx(n), y = sy(n);
      const important = i === focus || inChain.has(i);
      n.pulse = Math.max(0, n.pulse - dt * 0.9);
      ctx.globalAlpha = focus < 0 || important || near.has(i) ? 1 : 0.35;
      drawGlow(ctx, n.color, x, y, 13 + n.links.length * 3 + (important ? 10 : 0) + n.pulse * 26 + Math.sin(t * 2 + i) * 1.5);
      if (n.pulse > 0) {
        ctx.strokeStyle = n.color;
        ctx.lineWidth = 1.5;
        ctx.globalAlpha = n.pulse;
        ctx.beginPath(); ctx.arc(x, y, (1 - n.pulse) * 60 + 8, 0, Math.PI * 2); ctx.stroke();
      }
    });

    ctx.globalCompositeOperation = 'source-over';
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    nodes.forEach((n, i) => {
      const important = i === focus || inChain.has(i);
      const label = important || near.has(i) || (focus < 0 && (w > 860 || n.links.length > 2));
      if (!label) return;
      ctx.globalAlpha = 1;
      ctx.font = `${important ? 600 : 400} ${important ? 15 : 13}px Figtree, sans-serif`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(18, 8, 46, 0.85)';
      ctx.fillStyle = important ? '#ffffff' : '#d9d0f5';
      const half = ctx.measureText(n.title).width / 2 + 4;
      const x = clamp(sx(n), half, w - half), y = sy(n) + (important ? 27 : 22);
      ctx.strokeText(n.title, x, y);
      ctx.fillText(n.title, x, y);
    });
  });

  const hit = (e) => {
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    let best = -1, bestD = e.pointerType === 'touch' ? 30 : 22;
    nodes.forEach((n, i) => {
      const d = Math.hypot(sx(n) - x, sy(n) - y);
      if (d < bestD) { bestD = d; best = i; }
    });
    return { best, x, y };
  };
  canvas.addEventListener('pointerdown', (e) => {
    const { best, x, y } = hit(e);
    if (best < 0) return;
    drag = { node: best, x, y, moved: false };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    const { best, x, y } = hit(e);
    if (!drag) { hover = best; canvas.style.cursor = best < 0 ? '' : 'grab'; return; }
    if (Math.hypot(x - drag.x, y - drag.y) > 6) drag.moved = true;
    if (!drag.moved) return;
    const n = nodes[drag.node];
    n.x = (x - box.cx) / box.sx; n.y = (y - box.cy) / box.sy; n.vx = n.vy = 0;
  });
  canvas.addEventListener('pointerup', () => { if (drag && !drag.moved) choose(drag.node); drag = null; });
  canvas.addEventListener('pointercancel', () => { drag = null; });
  canvas.addEventListener('pointerleave', () => { hover = -1; });
  // Touch: hold the page still only when a finger starts on a memory.
  canvas.addEventListener('touchstart', (e) => {
    const touch = e.touches[0];
    if (hit({ clientX: touch.clientX, clientY: touch.clientY, pointerType: 'touch' }).best >= 0) e.preventDefault();
  }, { passive: false });

  return {
    frame: view.frame,
    choose,
    get selected() { return selected; },
    positions: () => nodes.map((n) => ({ x: sx(n), y: sy(n) })),
  };
}
