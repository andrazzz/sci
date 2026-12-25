// Living threads between the pointer and the nearest neurons, and ripples where a signal starts.
import { PALETTE } from './config.js';
import { drawGlow } from './util.js';
import { state } from './state.js';

export function createCursorWeb(canvas) {
  const ctx = canvas.getContext('2d');
  let w = 0, h = 0, t = 0, strength = 0, dirty = false;
  const pointer = { x: 0, y: 0, on: false };
  const ripples = [];
  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    w = window.innerWidth; h = window.innerHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  window.addEventListener('resize', resize);
  resize();

  return {
    move(x, y) { Object.assign(pointer, { x, y, on: true }); },
    leave() { pointer.on = false; },
    ripple(x, y) { ripples.push({ x, y, age: 0 }); },
    /** nearest(x, y, n) returns the screen positions of the closest neurons. */
    frame(dt, nearest) {
      t += dt * state.tempo;
      strength += ((pointer.on ? 1 : 0) - strength) * Math.min(1, dt * 6);
      if (strength < 0.02 && !ripples.length) {
        if (dirty) { ctx.clearRect(0, 0, w, h); dirty = false; }
        return;
      }
      dirty = true;
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'lighter';
      if (strength >= 0.02) {
        nearest(pointer.x, pointer.y, 11).forEach((n, i) => {
          const dx = n.x - pointer.x, dy = n.y - pointer.y;
          const d = Math.hypot(dx, dy);
          const fade = Math.max(0, 1 - d / 240) * strength;
          if (!fade) return;
          const sway = state.reduced ? 0.12 : Math.sin(t * 2 + i * 1.7) * 0.2;
          const cx = pointer.x + dx / 2 - dy * sway, cy = pointer.y + dy / 2 + dx * sway;
          const color = PALETTE[i % PALETTE.length];
          ctx.strokeStyle = color;
          ctx.beginPath(); ctx.moveTo(pointer.x, pointer.y); ctx.quadraticCurveTo(cx, cy, n.x, n.y);
          ctx.globalAlpha = fade * 0.25; ctx.lineWidth = 5; ctx.stroke();
          ctx.globalAlpha = Math.min(1, fade * 1.6); ctx.lineWidth = 1.2; ctx.stroke();
          const u = state.reduced ? 0.5 : (t * 0.9 + i * 0.29) % 1, v = 1 - u;
          drawGlow(ctx, color, v * v * pointer.x + 2 * v * u * cx + u * u * n.x, v * v * pointer.y + 2 * v * u * cy + u * u * n.y, 9);
          drawGlow(ctx, color, n.x, n.y, 12);
        });
        ctx.globalAlpha = strength * 0.9;
        drawGlow(ctx, '#3ee6ff', pointer.x, pointer.y, 20);
      }
      for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i];
        r.age += dt;
        if (r.age > 1.3) { ripples.splice(i, 1); continue; }
        for (let k = 0; k < 3; k++) {
          const a = r.age - k * 0.14;
          if (a <= 0) continue;
          ctx.globalAlpha = Math.max(0, 1 - a / 1.1) * 0.8;
          ctx.strokeStyle = PALETTE[(k * 2 + 1) % PALETTE.length];
          ctx.lineWidth = 2.5 - k * 0.6;
          ctx.beginPath(); ctx.arc(r.x, r.y, state.reduced ? 26 + k * 12 : 8 + a * 190, 0, Math.PI * 2); ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    },
  };
}
