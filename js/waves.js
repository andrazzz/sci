// Brain-wave states: they recolour and re-time the whole page, and draw the traces.
import { WAVES } from './content.js';
import { canvas2d, drawGlow } from './util.js';
import { state, emit } from './state.js';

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

export function initWaves(section) {
  const text = section.querySelector('#wave-text');
  const radios = section.querySelectorAll('input[name="mode"]');
  for (const radio of radios) {
    radio.addEventListener('change', () => {
      setMode(radio.value);
      text.textContent = WAVES[radio.value].text;
    });
  }
  text.textContent = WAVES[state.mode].text;

  let t = 0, hz = WAVES.mir.hz;
  const view = canvas2d(section.querySelector('#eeg'), ({ ctx, w, h }, dt) => {
    const mode = WAVES[state.mode];
    hz += (mode.hz - hz) * Math.min(1, dt * 3);
    t += dt * mode.tempo * (state.reduced ? 0.15 : 1);
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineJoin = 'round';
    const lines = 16;
    const cycles = 1.5 + hz * 0.55;
    const amp = state.mode === 'spanje' ? 1 : state.mode === 'mir' ? 0.75 : 0.55;
    let previous = null;
    for (let l = 0; l < lines; l++) {
      const base = h * (0.12 + l / (lines - 1) * 0.76);
      ctx.strokeStyle = mode.colors[l % 2];
      const sparkX = ((t * 0.13 + Math.sin(l * 0.55) * 0.12 + l * 0.018) % 1) * w;
      let spark = null;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 3) {
        const u = x / w;
        const envelope = Math.exp(-((u - 0.5 - Math.sin(l * 1.7 + t * 0.4) * 0.14) ** 2) * 13);
        let y = Math.sin(u * cycles * 6.283 + l * 0.55 - t * 4)
          + 0.45 * Math.sin(u * cycles * 13.7 - l * 1.3 - t * 6.3)
          + (state.mode === 'zbranost' ? 0.5 * Math.sin(u * cycles * 31 + l * 3 - t * 11) : 0);
        y = base - y * envelope * h * 0.085 * amp - Math.sin(u * 5 + l + t) * 2;
        ctx[x ? 'lineTo' : 'moveTo'](x, y);
        if (!spark && x >= sparkX) spark = [x, y];
      }
      ctx.globalAlpha = 0.14; ctx.lineWidth = 7; ctx.stroke();
      ctx.globalAlpha = 0.9; ctx.lineWidth = 1.4; ctx.stroke();
      if (spark) {
        if (previous && Math.abs(previous[0] - spark[0]) < w / 4) {
          ctx.strokeStyle = '#ffffff';
          ctx.globalAlpha = 0.35; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(...previous); ctx.lineTo(...spark); ctx.stroke();
        }
        drawGlow(ctx, mode.colors[l % 2], spark[0], spark[1], 11);
        previous = spark;
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  });
  return { frame: view.frame };
}
