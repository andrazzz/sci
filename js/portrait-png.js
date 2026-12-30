// The saved picture: a 1600 × 2000 poster of the visitor's brain, made in the browser alone.
import { drawPortrait, drawStars } from './portrait.js';

export const PNG = { width: 1600, height: 2000 };

function wrap(ctx, text, width) {
  const lines = [''];
  for (const word of text.split(' ')) {
    const next = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
    if (ctx.measureText(next).width > width && lines.at(-1)) lines.push(word);
    else lines[lines.length - 1] = next;
  }
  return lines;
}

/** Returns the canvas and every line of text written on it. */
export async function paintPoster(model, { title, sentence, rows, stamp, date, grown }) {
  // The Slovenian letters live in a second font file: ask for both before writing.
  const sample = 'Portret čšžČŠŽ';
  await Promise.all([
    document.fonts.load('300 90px Unbounded', sample),
    document.fonts.load('400 40px Figtree', sample),
    document.fonts.load('600 40px Figtree', sample),
  ]).catch(() => {});
  const { width: W, height: H } = PNG;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  const written = [];

  const ground = ctx.createLinearGradient(0, 0, W * 0.4, H);
  ground.addColorStop(0, '#22105a');
  ground.addColorStop(0.55, '#120836');
  ground.addColorStop(1, '#090320');
  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, W, H);
  drawStars(ctx, model, W, H, 2.4);

  // Rings of an instrument around the brain.
  ctx.strokeStyle = model.palette[0];
  for (const [r, alpha, dash] of [[700, 0.2, []], [735, 0.12, [3, 16]], [640, 0.1, [1, 9]]]) {
    ctx.globalAlpha = alpha; ctx.lineWidth = 2; ctx.setLineDash(dash);
    ctx.beginPath(); ctx.arc(W / 2, 880, r, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  drawPortrait(ctx, model, { x: W / 2, y: 860, w: 1620, h: 1350, grown, time: 3.3, yaw: 0.06 });

  const write = (text, x, y) => { written.push(text); ctx.fillText(text, x, y); };
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = model.palette[1];
  ctx.shadowBlur = 34;
  ctx.font = '300 92px Unbounded, system-ui, sans-serif';
  write(title, W / 2, 170);
  ctx.shadowColor = '#090320';
  ctx.shadowBlur = 18;
  ctx.font = '400 50px Figtree, system-ui, sans-serif';
  let y = 1570;
  for (const line of wrap(ctx, sentence, W - 220)) { write(line, W / 2, y); y += 66; }

  // The three results side by side.
  const column = (W - 160) / rows.length;
  rows.forEach((row, i) => {
    const x = 80 + column * (i + 0.5);
    ctx.strokeStyle = model.palette[i % 3];
    ctx.globalAlpha = 0.7;
    ctx.beginPath(); ctx.moveTo(x - column / 2 + 30, 1710); ctx.lineTo(x + column / 2 - 30, 1710); ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#cfc3f2';
    ctx.font = '600 32px Figtree, system-ui, sans-serif';
    write(row.name, x, 1765);
    ctx.fillStyle = '#ffffff';
    ctx.font = '300 58px Unbounded, system-ui, sans-serif';
    write(row.value, x, 1845);
  });
  ctx.fillStyle = '#cfc3f2';
  ctx.font = '400 30px Figtree, system-ui, sans-serif';
  write(stamp, W / 2, 1925);
  write(date, W / 2, 1968);
  return { canvas, written };
}
