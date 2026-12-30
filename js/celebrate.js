// A found fragment: light gathers where it was found, becomes a crystal and flies into the diary.
// The canvas exists only while it plays.
import { state } from './state.js';
import { clamp, drawGlow, lerp } from './util.js';

const MOTES = 240;
const LASTS = 3.0; // seconds
const ease = (t) => t * t * (3 - 2 * t);

/** `from` is where it was found, `to()` where the diary button is. `done` runs on arrival. */
export function celebrate({ color, seed = 1, from, to, done }) {
  const canvas = document.createElement('canvas');
  canvas.className = 'celebrate';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.append(canvas);
  // In an open dialog or a ride the picture still has to be on top: a popover always is.
  canvas.popover = 'manual';
  canvas.showPopover?.();
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const w = window.innerWidth, h = window.innerHeight;
  canvas.width = w * dpr; canvas.height = h * dpr;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const still = state.reduced;
  const size = Math.min(w, h) * 0.11;
  const cx = lerp(from.x, w / 2, 0.55), cy = clamp(lerp(from.y, h * 0.42, 0.65), size * 2, h - size * 2);
  const goal = to();
  const angle = new Float32Array(MOTES), far = new Float32Array(MOTES), when = new Float32Array(MOTES);
  for (let i = 0; i < MOTES; i++) {
    angle[i] = (i * 2.39996 + seed) % (Math.PI * 2);
    far[i] = 0.6 + ((i * 0.618 + seed * 0.13) % 1) * 2.6;
    when[i] = (i * 0.7548) % 1;
  }
  // The shard: seven corners of its own.
  const corners = new Float32Array(7 * 2);
  for (let k = 0; k < 7; k++) {
    const a = k / 7 * Math.PI * 2 - Math.PI / 2;
    const r = k === 0 ? 1.45 : k === 4 || k === 3 ? 1.05 : 0.62 + ((k * 0.37 + seed * 0.29) % 0.35);
    corners[k * 2] = Math.cos(a) * r * 0.8; corners[k * 2 + 1] = Math.sin(a) * r;
  }
  const trail = new Float32Array(24 * 2);
  let start = 0, filled = 0;

  function shard(x, y, s, turn, alpha) {
    const cos = Math.cos(turn), sin = Math.sin(turn);
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = alpha * 0.9;
    drawGlow(ctx, color, 0, 0, s * 2.1);
    ctx.lineJoin = 'round';
    // The corners turn around the upright axis: a flat drawing that reads as a solid.
    ctx.beginPath();
    for (let k = 0; k < 7; k++) ctx[k ? 'lineTo' : 'moveTo'](corners[k * 2] * cos * s, corners[k * 2 + 1] * s);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.globalAlpha = alpha * 0.2; ctx.fill();
    ctx.strokeStyle = color; ctx.lineWidth = 7; ctx.stroke();
    ctx.globalAlpha = alpha; ctx.strokeStyle = '#efe6ff'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.beginPath();
    const mx = sin * s * 0.45, my = -s * 0.12;
    for (let k = 0; k < 7; k++) { ctx.moveTo(mx, my); ctx.lineTo(corners[k * 2] * cos * s, corners[k * 2 + 1] * s); }
    ctx.globalAlpha = alpha * 0.55; ctx.stroke();
    ctx.globalAlpha = alpha; drawGlow(ctx, color, mx, my, s * 0.45);
    ctx.restore();
  }

  function frame(now) {
    start ||= now;
    const t = (now - start) / 1000;
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';
    if (still) {
      // No flight: the crystal appears, rests and fades.
      shard(cx, cy, size, 0.3, clamp(Math.min(t / 0.4, (2 - t) / 0.4), 0, 1));
      if (t < 2) return requestAnimationFrame(frame);
      return end();
    }
    const gather = ease(clamp(t / 1.1, 0, 1));
    const fly = ease(clamp((t - 2.0) / (LASTS - 2.0), 0, 1));
    const x = (1 - fly) ** 2 * cx + 2 * (1 - fly) * fly * lerp(cx, goal.x, 0.2) + fly * fly * goal.x;
    const y = (1 - fly) ** 2 * cy + 2 * (1 - fly) * fly * (goal.y + h * 0.3) + fly * fly * goal.y;
    const s = size * gather * (1 - fly * 0.82);
    // A soft bloom and two rings where it happened; never a white screen.
    if (t < 1.4) {
      ctx.globalAlpha = 0.3 * Math.sin(Math.PI * clamp(t / 1.4, 0, 1));
      drawGlow(ctx, color, from.x, from.y, size * 3 + t * size * 3);
      ctx.strokeStyle = color; ctx.lineWidth = 2;
      for (let k = 0; k < 2; k++) {
        const u = clamp((t - k * 0.22) / 1.1, 0, 1);
        ctx.globalAlpha = (1 - u) * 0.6;
        ctx.beginPath(); ctx.arc(from.x, from.y, 12 + u * size * 4.5, 0, Math.PI * 2); ctx.stroke();
      }
    }
    // Motes of light find their way into the crystal, from where it was found and from all around.
    ctx.lineWidth = 1;
    ctx.strokeStyle = color;
    for (let i = 0; i < MOTES; i++) {
      const u = ease(clamp((t - when[i] * 0.55) / 0.9, 0, 1));
      if (u <= 0 || fly > 0.55) continue;
      const a = angle[i] + u * 2.4 + t * 0.5;
      const r = lerp(far[i] * size * 3.2, size * (0.95 + far[i] * 0.28), u);
      const bx = lerp(i % 3 ? cx : from.x, cx, u) + Math.cos(a) * r, by = lerp(i % 3 ? cy : from.y, cy, u) + Math.sin(a) * r * 0.78;
      ctx.globalAlpha = (0.35 + 0.55 * u) * (1 - fly * 1.8);
      drawGlow(ctx, color, bx, by, 2.5 + (i % 5));
      if (i % 9 === 0) { ctx.globalAlpha *= 0.45 * u; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(x, y); ctx.stroke(); }
    }
    // The tail of the flight.
    if (fly > 0) {
      for (let k = 23; k > 0; k--) { trail[k * 2] = trail[k * 2 - 2]; trail[k * 2 + 1] = trail[k * 2 - 1]; }
      trail[0] = x; trail[1] = y;
      filled = Math.min(24, filled + 1);
      for (let k = 1; k < filled; k++) {
        ctx.globalAlpha = (1 - k / 24) * 0.7;
        drawGlow(ctx, color, trail[k * 2], trail[k * 2 + 1], s * 0.9 * (1 - k / 30) + 3);
      }
    }
    shard(x, y, s + 2, t * 1.7, clamp(t / 0.5, 0, 1) * clamp((LASTS - t) / 0.15, 0, 1));
    ctx.globalAlpha = 1;
    if (t < LASTS) return requestAnimationFrame(frame);
    end();
  }
  function end() {
    canvas.remove();
    done?.();
  }
  requestAnimationFrame(frame);
}
