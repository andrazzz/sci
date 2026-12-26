// Seven myths. Touch one: it bursts into particles and the truth stands where it was.
import { MYTHS } from './data/myths.js';
import { PALETTE } from './config.js';
import { el, cites, tag } from './cite.js';
import { canvas2d } from './util.js';
import { state, emit } from './state.js';
import { initMythWeb } from './myth-web.js';

const MAX = 1600;
const LIFE = 1.7;

export function initMyths(section) {
  const list = section.querySelector('#myth-list');
  const web = initMythWeb(section.querySelector('#myth-web'));
  // One pool for every burst.
  const px = new Float32Array(MAX), py = new Float32Array(MAX), vx = new Float32Array(MAX), vy = new Float32Array(MAX), age = new Float32Array(MAX).fill(LIFE);
  const colour = new Uint8Array(MAX);
  let next = 0, alive = 0;
  const overlay = canvas2d(section.querySelector('#myth-dust'), ({ ctx, w, h }, dt) => {
    if (!alive) return;
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';
    alive = 0;
    for (let c = 0; c < PALETTE.length; c++) {
      ctx.fillStyle = PALETTE[c];
      for (let i = 0; i < MAX; i++) {
        if (colour[i] !== c || age[i] >= LIFE) continue;
        age[i] += dt;
        if (age[i] >= LIFE) continue;
        alive++;
        vx[i] += Math.sin(py[i] * 0.035 + i) * 90 * dt;
        vy[i] += (Math.cos(px[i] * 0.03 + i) * 90 - 26) * dt;
        px[i] += vx[i] * dt; py[i] += vy[i] * dt;
        const k = 1 - age[i] / LIFE;
        ctx.globalAlpha = Math.min(1, k * 1.6);
        const size = 1 + k * 2.4;
        ctx.fillRect(px[i], py[i], size, size);
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  });

  /** Turn the words of an element into particles, starting exactly on its letters. */
  function burst(node) {
    if (state.reduced) return;
    const box = node.getBoundingClientRect(), frame = section.getBoundingClientRect();
    const style = getComputedStyle(node);
    const sheet = document.createElement('canvas');
    sheet.width = Math.ceil(box.width); sheet.height = Math.ceil(box.height);
    const g = sheet.getContext('2d', { willReadFrequently: true });
    g.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    g.textBaseline = 'middle';
    g.fillStyle = '#fff';
    const line = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.25;
    let words = '', top = parseFloat(style.paddingTop) + line / 2;
    const left = parseFloat(style.paddingLeft);
    for (const word of node.textContent.split(' ')) {
      const longer = words ? `${words} ${word}` : word;
      if (words && g.measureText(longer).width > box.width - left * 2) { g.fillText(words, left, top); words = word; top += line; }
      else words = longer;
    }
    g.fillText(words, left, top);
    const data = g.getImageData(0, 0, sheet.width, sheet.height).data;
    const spots = [];
    for (let y = 0; y < sheet.height; y += 2) for (let x = 0; x < sheet.width; x += 2) if (data[(y * sheet.width + x) * 4 + 3] > 120) spots.push(x, y);
    const count = Math.min(900, spots.length / 2);
    for (let k = 0; k < count; k++) {
      const s = Math.floor(k * (spots.length / 2) / count) * 2;
      const i = next; next = (next + 1) % MAX;
      px[i] = box.left - frame.left + spots[s];
      py[i] = box.top - frame.top + spots[s + 1];
      const a = Math.random() * Math.PI * 2, v = 10 + Math.random() * 130;
      vx[i] = Math.cos(a) * v + (spots[s] - box.width / 2) * 0.25;
      vy[i] = Math.sin(a) * v;
      age[i] = Math.random() * 0.25;
      colour[i] = Math.floor((spots[s] / box.width) * 4 + Math.random()) % PALETTE.length;
    }
    alive = count;
  }

  MYTHS.forEach((m, i) => {
    const button = el('button', 'myth', m.myth);
    button.type = 'button';
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-controls', `truth-${i}`);
    const again = el('button', 'ghost again', 'Pokaži mit');
    again.type = 'button';
    const truth = el('div', 'truth real', tag('real'), el('p', 'was', el('b', null, 'Mit: '), el('s', null, m.myth)), el('p', 'is', m.truth, ' ', cites(m.s)), again);
    truth.id = `truth-${i}`;
    truth.hidden = true;
    truth.tabIndex = -1;
    const li = el('li', null, button, truth);
    li.style.setProperty('--c', PALETTE[i % PALETTE.length]);
    button.addEventListener('click', () => {
      burst(button);
      button.hidden = true;
      button.setAttribute('aria-expanded', 'true');
      truth.hidden = false;
      truth.focus({ preventScroll: true });
      emit('myth', i);
    });
    again.addEventListener('click', () => {
      truth.hidden = true;
      button.hidden = false;
      button.setAttribute('aria-expanded', 'false');
      button.focus({ preventScroll: true });
    });
    list.append(li);
  });

  return { frame(dt) { web.frame(dt); overlay.frame(dt); }, get particles() { return alive; } };
}
