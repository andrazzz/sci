// The hidden ending: the seven fragments come together and become the lost night, one screen at a
// time. A field of light reshapes itself for every line. It is built when opened and released after.
import { state, emit } from './state.js';
import { ENDING, ENDING_LAST, ENDING_UI, ENDING_REAL, FRAGMENTS } from './data/story.js';
import { el, tag, cites } from './cite.js';
import { clamp, glow, rng } from './util.js';

const STEPS = ENDING.length + 1;
const COLOURS = [...FRAGMENTS.map((f) => f.color), '#ff9d42', '#4a3a9e'];
const C = { violet: 0, coral: 1, magenta: 2, white: 3, yellow: 4, cyan: 5, green: 6, amber: 7, deep: 8 };
const ASSEMBLY = 3.2; // seconds the shards take to meet

export function initEnding() {
  let dialog = null, canvas, ctx, words, nextButton, row;
  let step = 0, t = 0, since = 0, back = null, w = 0, h = 0, cx = 0, cy = 0, R = 0;
  let n = 0, x, y, tx, ty, colour, size, seed, kind, fresh = true;

  // ---- The shapes: a target, a colour, a size and a kind of motion for every mote ----
  const rand = rng(64);
  function put(i, px, py, c, s = 2.2, k = 0) { tx[i] = px; ty[i] = py; colour[i] = c; size[i] = s; kind[i] = k; }
  /** A point on a polyline, at share u of its length. */
  function along(points, u, out) {
    let length = 0;
    for (let i = 1; i < points.length; i++) length += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
    let left = u * length;
    for (let i = 1; i < points.length; i++) {
      const d = Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
      if (left <= d || i === points.length - 1) {
        const k = d ? left / d : 0;
        out[0] = points[i - 1][0] + (points[i][0] - points[i - 1][0]) * k;
        out[1] = points[i - 1][1] + (points[i][1] - points[i - 1][1]) * k;
        return out;
      }
      left -= d;
    }
    return out;
  }
  const p = [0, 0];
  // All shapes are drawn in units of R around (0, 0), y downwards.
  const SHAPES = [
    // 1: the storm over the sea, the tower and a small boat of light
    () => {
      for (let i = 0; i < n; i++) {
        const u = i / n;
        if (u < 0.64) {
          const line = Math.floor(rand() * 11);
          put(i, (rand() - 0.5) * 3.6, 0.2 + line * 0.082 + (rand() - 0.5) * 0.02, line % 3 ? C.cyan : C.violet, 1.3 + line * 0.14, 1);
        } else if (u < 0.78) {
          const v = rand();
          put(i, 0.66 + (rand() - 0.5) * (0.13 + v * 0.14), -0.72 + v * 1.0, v % 0.3 < 0.15 ? C.coral : C.white, 1.8);
        } else if (u < 0.82) put(i, 0.66 + (rand() - 0.5) * 0.14, -0.79 + (rand() - 0.5) * 0.1, C.yellow, 4.5, 2);
        else if (u < 0.91) {
          along([[-1.35, -1.05], [-0.95, -0.62], [-1.12, -0.55], [-0.72, -0.2], [-0.88, -0.14], [-0.6, 0.2]], rand(), p);
          put(i, p[0] + (rand() - 0.5) * 0.025, p[1], C.violet, 2);
        } else if (u < 0.94) {
          along([[-0.42, 0.34], [-0.3, 0.44], [-0.02, 0.44], [0.08, 0.34], [-0.42, 0.34], [-0.17, 0.34], [-0.17, 0.08], [-0.03, 0.3]], rand(), p);
          put(i, p[0], p[1], C.magenta, 2.2, 1);
        } else put(i, (rand() - 0.5) * 3.4, -1.15 + rand() * 0.55, C.deep, 3 + rand() * 6, 3);
      }
    },
    // 2: the stairs of the tower, with the lamp being carried up
    () => {
      for (let i = 0; i < n; i++) {
        const u = i / n, a = u * Math.PI * 9, tread = rand();
        if (u < 0.9) {
          const v = (i / n) / 0.9, r = 0.62 - v * 0.2 - tread * 0.22;
          put(i, Math.cos(v * Math.PI * 9) * r, 1.0 - v * 1.95 + Math.sin(v * Math.PI * 9) * r * 0.3, tread < 0.15 ? C.white : Math.floor(v * 30) % 2 ? C.violet : C.cyan, 1.5 + (Math.sin(a) > 0 ? 1.1 : 0));
        } else if (u < 0.95) put(i, (rand() - 0.5) * 0.04, 1.02 - rand() * 2.05, C.deep, 3);
        else put(i, (rand() - 0.5) * 0.15, (rand() - 0.5) * 0.15, C.yellow, 3.5 + rand() * 3, 4);
      }
    },
    // 3: the pebble, and three breaths around it
    () => {
      for (let i = 0; i < n; i++) {
        const a = rand() * Math.PI * 2;
        if (i < n * 0.6) {
          const r = Math.sqrt(rand());
          const rim = i < n * 0.2, far = rim ? 1 : r;
          put(i, Math.cos(a) * far * 0.5 * (1 + 0.07 * Math.sin(a * 3)), Math.sin(a) * far * 0.34, rim ? C.white : i % 3 ? C.violet : C.white, rim ? 1.9 : 1 + (Math.sin(a) < -0.2 ? 0.9 : 0));
        } else {
          const ring = i % 3, r = 0.68 + ring * 0.2;
          put(i, Math.cos(a) * r, Math.sin(a) * r * 0.74, ring === 0 ? C.cyan : ring === 1 ? C.violet : C.magenta, 1.6, 5 + ring * 0.1);
        }
      }
    },
    // 4: dark, and three counts
    () => {
      for (let i = 0; i < n; i++) {
        if (i < n * 0.14) {
          const k = i % 3, a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * 0.09;
          put(i, (k - 1) * 0.55 + Math.cos(a) * r, Math.sin(a) * r, C.white, 2.2, 6 + k * 0.1);
        } else put(i, (rand() - 0.5) * 4, (rand() - 0.5) * 2.6, C.deep, 1.5 + rand() * 2.5, 3);
      }
    },
    // 5: an almond that trembles: what was written down as fear
    () => {
      for (let i = 0; i < n; i++) {
        const a = rand() * Math.PI * 2;
        if (i < n * 0.72) {
          const r = i < n * 0.3 ? 1 - rand() * 0.04 : Math.sqrt(rand());
          const tip = Math.cos(a);
          put(i, tip * r * 0.82 + Math.sin(a) * r * 0.2, Math.sin(a) * r * 0.5 * (1 - 0.25 * tip), r > 0.93 ? C.amber : r > 0.5 ? C.coral : C.magenta, 1.5 + rand() * 2, 7);
        } else {
          const r = 0.9 + rand() * 0.75;
          put(i, Math.cos(a) * r, Math.sin(a) * r * 0.66, C.deep, 2 + rand() * 2, 3);
        }
      }
    },
    // 6: the first cry: rings of a voice, spreading
    () => {
      for (let i = 0; i < n; i++) {
        const a = (i % 360) / 360 * Math.PI * 2 + rand() * 0.02, ring = Math.floor(i / 360) % 6;
        if (i < n * 0.86) {
          const r = 0.16 + ring * 0.19 + Math.sin(a * (9 + ring * 2)) * 0.035 * (1 + Math.sin(a * 3 + ring));
          put(i, Math.cos(a) * r, Math.sin(a) * r, ring < 1 ? C.white : ring < 3 ? C.cyan : ring < 5 ? C.violet : C.magenta, 2.4 - ring * 0.22, 8 + ring * 0.01);
        } else {
          const r = Math.sqrt(rand()) * 0.1;
          put(i, Math.cos(a * 7) * r, Math.sin(a * 7) * r, C.yellow, 3 + rand() * 3, 2);
        }
      }
    },
    // 7: the night is in the whole body: hands, ears, legs, voice
    () => {
      const bones = [
        [[-0.06, -0.55], [-0.3, -0.45], [-0.36, -0.1], [-0.14, 0.05], [0.02, -0.04]], // arm
        [[0.06, -0.55], [0.3, -0.45], [0.38, -0.12], [0.16, -0.02], [-0.02, -0.04]],  // arm
        [[-0.2, -0.45], [-0.14, 0.2], [0.14, 0.2], [0.2, -0.45]],                     // body
        [[-0.11, 0.2], [-0.16, 0.62], [-0.14, 1.05], [-0.27, 1.08]],                 // leg
        [[0.11, 0.2], [0.17, 0.62], [0.15, 1.05], [0.28, 1.08]],                      // leg
        [[0, -0.62], [0, -0.52], [-0.2, -0.45]], [[0, -0.52], [0.2, -0.45]],
      ];
      const lights = [[-0.02, -0.05, C.yellow], [0.03, -0.05, C.white], [-0.17, -0.82, C.cyan], [0.17, -0.82, C.cyan], [-0.15, 0.95, C.magenta], [0.16, 0.95, C.magenta], [0, -0.73, C.coral]];
      for (let i = 0; i < n; i++) {
        if (i < n * 0.42) {
          along(bones[i % bones.length], rand(), p);
          put(i, p[0] + (rand() - 0.5) * 0.05, p[1] + (rand() - 0.5) * 0.04, C.violet, 1.7);
        } else if (i < n * 0.55) {
          const a = rand() * Math.PI * 2, r = 0.17 + (rand() - 0.5) * 0.02;
          put(i, Math.cos(a) * r * 0.9, -0.82 + Math.sin(a) * r * 1.1, C.violet, 1.7);
        } else if (i < n * 0.8) {
          const k = i % lights.length, a = rand() * Math.PI * 2, r = rand() * rand() * 0.14;
          put(i, lights[k][0] + Math.cos(a) * r, lights[k][1] + Math.sin(a) * r, lights[k][2], 2.4 + (1 - r * 7) * 1.5, 9 + k * 0.01);
        } else {
          const a = rand() * Math.PI * 2, r = 1.15 + rand() * 0.5;
          put(i, Math.cos(a) * r * 1.3, Math.sin(a) * r, i % 3 ? C.deep : C.green, 2 + rand() * 2, 3);
          continue;
        }
        // A little higher and smaller, clear of the words.
        tx[i] *= 0.86; ty[i] = ty[i] * 0.86 - 0.1;
      }
    },
    // 8: someone hums beside the scanner
    () => {
      for (let i = 0; i < n; i++) {
        const k = i % 5, u = rand() * 2 - 1;
        put(i, u * 1.9, (k - 2) * 0.09 + Math.sin(u * 4.2 + k * 0.7) * 0.32 * (1 - u * u * 0.6), [C.cyan, C.violet, C.magenta, C.yellow, C.white][k], 1.5 + (1 - u * u) * 1.4, 10 + k * 0.01);
      }
    },
    // 9: one breath of light, alone
    () => {
      for (let i = 0; i < n; i++) {
        const a = rand() * Math.PI * 2;
        if (i < n * 0.3) put(i, Math.cos(a) * (0.98 + (rand() - 0.5) * 0.02), Math.sin(a) * (0.98 + (rand() - 0.5) * 0.02), i % 2 ? C.violet : C.cyan, 1.5, 11);
        else if (i < n * 0.36) { const r = rand() * rand() * 0.16; put(i, Math.cos(a) * r, -0.62 + Math.sin(a) * r, C.yellow, 3 + rand() * 4, 2); }
        else { const r = 1.1 + rand() * 1.4; put(i, Math.cos(a) * r, Math.sin(a) * r * 0.8, i % 4 ? C.deep : C.violet, 1 + rand() * 2.4, 3); }
      }
    },
  ];

  /** The seven shards where the night starts from. */
  function scatter() {
    for (let i = 0; i < n; i++) {
      const k = i % 7, a = k / 7 * Math.PI * 2 - Math.PI / 2;
      const u = rand(), edge = rand() * Math.PI * 2;
      x[i] = Math.cos(a) * 1.35 + Math.cos(edge) * 0.13 * u;
      y[i] = Math.sin(a) * 0.95 + Math.sin(edge) * 0.19 * u;
      colour[i] = k;
    }
  }

  function layout() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    w = window.innerWidth; h = window.innerHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx = w / 2; cy = h * (w < h ? 0.34 : 0.39);
    R = Math.min(w * 0.46, h * 0.29);
    fresh = true;
  }

  // Where a mote wants to be now: its place plus the motion of its kind.
  const spot = { x: 0, y: 0, a: 1 };
  function aim(i, time) {
    let px = tx[i], py = ty[i], a = 1;
    if (!state.reduced) {
      const k = Math.floor(kind[i]), part = kind[i] - k, s = seed[i];
      if (k === 1) py += Math.sin(px * 4.2 + time * 1.5 + ty[i] * 9) * 0.035;
      else if (k === 2) a = 0.75 + 0.25 * Math.sin(time * 1.6 + s * 6);
      else if (k === 3) { px += Math.sin(time * 0.2 + s * 40) * 0.05; py += Math.cos(time * 0.17 + s * 30) * 0.05; a = 0.55; }
      else if (k === 4) { const v = (time * 0.07) % 1; px += Math.cos(v * Math.PI * 9) * 0.3; py += 0.95 - v * 1.8; }
      else if (k === 5) { const breath = 1 + 0.06 * Math.sin(time * 1.6 - part * 20); px *= breath; py *= breath; }
      else if (k === 6) { const beat = (time * 0.75) % 4 - part * 10; a = beat > 0 ? Math.min(1, beat * 3) * 0.6 + 0.4 * Math.exp(-beat * 2) : 0.08; }
      else if (k === 7) { px += Math.sin(time * 23 + s * 60) * 0.011; py += Math.cos(time * 29 + s * 80) * 0.011; a = 0.75 + 0.25 * Math.sin(time * 2.4); }
      else if (k === 8) { const ring = 1 + 0.05 * Math.sin(time * 3 - part * 300); px *= ring; py *= ring; a = 0.45 + 0.55 * Math.max(0, Math.sin(time * 2.4 - part * 200)); }
      else if (k === 9) a = 0.55 + 0.45 * Math.sin(time * 1.8 - part * 500);
      else if (k === 10) py += Math.sin(px * 5 - time * 1.8 + part * 300) * 0.07;
      else if (k === 11) { const turn = Math.atan2(py, px) - time * 0.8; a = 0.2 + 0.8 * Math.max(0, Math.cos(turn)) ** 6; }
    }
    spot.x = px; spot.y = py; spot.a = a;
  }

  function frame(dt) {
    if (!dialog) return;
    t += dt; since += dt;
    if (window.innerWidth !== w || window.innerHeight !== h) layout();
    const still = state.reduced;
    if (still && !fresh) return;
    ctx.globalCompositeOperation = 'source-over';
    // Trails: the last picture is only half wiped.
    ctx.globalAlpha = 1;
    ctx.fillStyle = fresh || still ? '#0c0526' : 'rgba(12, 5, 38, 0.42)';
    ctx.fillRect(0, 0, w, h);
    fresh = false;
    ctx.globalCompositeOperation = 'lighter';
    const meeting = !still && step === 0 && since < ASSEMBLY;
    const ease = still ? 1 : 1 - Math.exp(-dt * (meeting ? 0.9 : 2.6));
    for (let i = 0; i < n; i++) {
      aim(i, t);
      let gx = spot.x, gy = spot.y;
      if (meeting) {
        // Seven shards circle each other and become one.
        const k = i % 7, turn = k / 7 * Math.PI * 2 - Math.PI / 2 + since * since * 0.25, far = 1.35 * Math.max(0, 1 - since / ASSEMBLY);
        const edge = seed[i] * Math.PI * 2 * 7 + since * 2, r = 0.05 + seed[i] * 0.14;
        gx = Math.cos(turn) * far + Math.cos(edge) * r * 0.7; gy = Math.sin(turn) * far * 0.7 + Math.sin(edge) * r;
      }
      x[i] += (gx - x[i]) * ease;
      y[i] += (gy - y[i]) * ease;
    }
    // While they meet, the seven are seen as the shards they are, tied to one another.
    if (meeting) {
      const left = 1 - since / ASSEMBLY, far = 1.35 * left * R;
      ctx.lineWidth = 1.4;
      for (let k = 0; k < 7; k++) {
        const turn = k / 7 * Math.PI * 2 - Math.PI / 2 + since * since * 0.25;
        const sx = cx + Math.cos(turn) * far, sy = cy + Math.sin(turn) * far * 0.7, s = R * (0.19 + 0.05 * left);
        ctx.strokeStyle = COLOURS[k];
        ctx.globalAlpha = 0.9 * clamp(since * 2, 0, 1) * clamp(left * 2.5, 0, 1);
        ctx.beginPath();
        for (let c = 0; c <= 6; c++) {
          const a = c / 6 * Math.PI * 2 + since * (k % 2 ? 1 : -1), r = s * (c % 3 ? 0.66 : 1);
          ctx[c ? 'lineTo' : 'moveTo'](sx + Math.cos(a) * r, sy + Math.sin(a) * r);
        }
        ctx.stroke();
        for (let j = k + 1; j < 7; j += 2) {
          const other = j / 7 * Math.PI * 2 - Math.PI / 2 + since * since * 0.25;
          ctx.globalAlpha *= 0.55;
          ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(cx + Math.cos(other) * far, cy + Math.sin(other) * far * 0.7); ctx.stroke();
          ctx.globalAlpha /= 0.55;
        }
      }
    }
    // Threads between neighbours: the web the light is made of.
    ctx.lineWidth = 1;
    for (let c = 0; c < COLOURS.length; c++) {
      ctx.beginPath();
      for (let i = c; i < n - 9; i += 3) {
        if (colour[i] !== c) continue;
        const j = i + (i % 2 ? 7 : 9);
        const dx = x[j] - x[i], dy = y[j] - y[i];
        if (dx * dx + dy * dy > 0.035) continue;
        ctx.moveTo(cx + x[i] * R, cy + y[i] * R);
        ctx.lineTo(cx + x[j] * R, cy + y[j] * R);
      }
      ctx.strokeStyle = COLOURS[c];
      ctx.globalAlpha = meeting ? 0.3 : 0.17;
      ctx.stroke();
    }
    const scale = clamp(R / 250, 0.7, 1.4);
    for (let i = 0; i < n; i++) {
      aim(i, t);
      const c = meeting ? i % 7 : colour[i];
      const d = size[i] * scale * (meeting ? 1.3 : 1) * 2.4;
      ctx.globalAlpha = spot.a * (c === C.deep ? 0.4 : c === C.white || c === C.yellow ? 0.34 : 0.55);
      ctx.drawImage(glow(COLOURS[c]), cx + x[i] * R - d, cy + y[i] * R - d, d * 2, d * 2);
    }
    ctx.globalAlpha = 1;
    words.style.opacity = meeting ? clamp((since - ASSEMBLY + 1) / 1, 0, 1) : clamp(since / 0.6, 0, 1);
  }

  // ---- The words ----
  function show(k) {
    step = k;
    since = 0;
    SHAPES[k]();
    fresh = true;
    const last = k === STEPS - 1;
    const nodes = [tag('fiction')];
    if (last) nodes.push(el('p', 'ending-quote', ENDING_LAST[0]), el('p', 'ending-answer', ENDING_LAST[1]));
    else nodes.push(el('p', null, ENDING[k]));
    if (k === ENDING_REAL.at) nodes.push(el('div', 'real ending-real', tag('real'), el('p', null, ENDING_REAL.text, ' ', cites(ENDING_REAL.s))));
    words.replaceChildren(...nodes);
    words.classList.toggle('last', last);
    words.style.opacity = state.reduced ? 1 : 0;
    dialog.dataset.step = k + 1;
    const make = (className, text, onClick) => {
      const b = el('button', className, text);
      b.type = 'button';
      b.addEventListener('click', onClick);
      return b;
    };
    if (last) row.replaceChildren(make('primary', ENDING_UI.again, () => { scatter(); show(0); }), make('ghost', ENDING_UI.back, close));
    else if (!row.contains(nextButton)) row.replaceChildren(nextButton);
    (last ? row.firstChild : nextButton).focus({ preventScroll: true });
    emit('ending-step', k);
  }

  function open(trigger) {
    if (dialog) return;
    back = trigger;
    canvas = el('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    words = el('div', 'ending-words');
    words.setAttribute('aria-live', 'polite');
    nextButton = el('button', 'primary', ENDING_UI.next);
    nextButton.type = 'button';
    nextButton.id = 'ending-next';
    nextButton.addEventListener('click', () => show(step + 1));
    row = el('div', 'ending-row');
    const shut = el('button', 'close', '×');
    shut.type = 'button';
    shut.setAttribute('aria-label', ENDING_UI.back);
    shut.addEventListener('click', close);
    dialog = el('dialog', 'ending', canvas, el('div', 'ending-text', words, row), shut);
    dialog.id = 'ending';
    dialog.setAttribute('aria-label', ENDING_UI.label);
    dialog.addEventListener('close', close);
    document.body.append(dialog);
    dialog.showModal();
    ctx = canvas.getContext('2d');
    n = state.phone ? 1100 : 2400;
    x = new Float32Array(n); y = new Float32Array(n); tx = new Float32Array(n); ty = new Float32Array(n);
    colour = new Uint8Array(n); size = new Float32Array(n); seed = new Float32Array(n); kind = new Float32Array(n);
    for (let i = 0; i < n; i++) seed[i] = rand();
    t = 0;
    layout();
    scatter();
    emit('ending', true);
    show(0);
  }

  function close() {
    if (!dialog) return;
    const node = dialog;
    dialog = null;
    node.close();
    node.remove();
    x = y = tx = ty = colour = size = seed = kind = ctx = canvas = null;
    emit('ending', false);
    if (back?.isConnected) back.focus({ preventScroll: true });
  }

  return {
    open, close, frame,
    get isOpen() { return !!dialog; },
    get step() { return dialog ? step + 1 : 0; },
  };
}
