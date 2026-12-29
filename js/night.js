// One night as a hypnogram you can drag through: the stage sets the waves, colours, tempo and hum
// of the whole page. The order of the stages is a schematic.
import { STAGES, NIGHT, NIGHT_FACTS, WAVES } from './data/waves.js';
import { el, cites, tag, real } from './cite.js';
import { setMode } from './waves.js';
import { canvas2d, drawGlow } from './util.js';
import { state, emit } from './state.js';

const SVG = 'http://www.w3.org/2000/svg';
const MINUTES = NIGHT.reduce((sum, [, m]) => sum + m, 0);
const ORDER = ['W', 'REM', 'N1', 'N2', 'N3'];
const SECONDS = 4;           // of signal shown in the trace
const PLAY_SECONDS = 60;     // one night

export function stageAt(minute) {
  let end = 0;
  for (const [stage, length] of NIGHT) { end += length; if (minute < end) return stage; }
  return NIGHT.at(-1)[0];
}

export function initNight(section) {
  const $ = (s) => section.querySelector(s);
  const svg = $('#hypnogram'), range = $('#night-range'), info = $('#night-info'), playButton = $('#night-play');
  let minute = 0, stage = '', playing = false;

  const make = (name, attributes) => {
    const node = document.createElementNS(SVG, name);
    for (const [k, v] of Object.entries(attributes)) node.setAttribute(k, v);
    svg.append(node);
    return node;
  };
  // Drawn in its own pixels, so lines and names are never stretched.
  let width = 1000, row = 48, cursor, knob;
  const LEFT = 50, TOP = 20;
  const x = (m) => LEFT + m / MINUTES * (width - LEFT - 8);
  const y = (s) => TOP + ORDER.indexOf(s) * row;
  function draw() {
    width = svg.clientWidth || 1000;
    const height = svg.clientHeight || 250;
    row = (height - TOP * 2) / (ORDER.length - 1);
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.replaceChildren();
    for (const s of ORDER) {
      make('line', { x1: LEFT, x2: width - 8, y1: y(s), y2: y(s), class: 'lane' });
      make('text', { x: 0, y: y(s) + 4, class: 'lane-name' }).textContent = s === 'W' ? 'budno' : s;
    }
    let at = 0, last = null;
    for (const [s, length] of NIGHT) {
      if (last) make('line', { x1: x(at), x2: x(at), y1: y(last), y2: y(s), class: 'riser' });
      make('line', { x1: x(at), x2: x(at + length), y1: y(s), y2: y(s), class: 'step', style: `stroke:${STAGES[s].color}` });
      at += length; last = s;
    }
    cursor = make('line', { y1: 0, y2: height, class: 'cursor' });
    knob = make('line', { class: 'knob' });
    place();
  }
  function place() {
    const here = stageAt(minute);
    cursor.setAttribute('x1', x(minute)); cursor.setAttribute('x2', x(minute));
    knob.setAttribute('x1', x(minute)); knob.setAttribute('x2', x(minute));
    knob.setAttribute('y1', y(here)); knob.setAttribute('y2', y(here));
  }
  draw();
  new ResizeObserver(draw).observe(svg);
  range.max = MINUTES - 1;
  $('#night-facts').append(...NIGHT_FACTS.map((f) => real(f.t, f.s)));

  const clockText = (m) => `${Math.floor(m / 60)} h ${String(Math.floor(m % 60)).padStart(2, '0')} min po tem, ko ugasneš luč`;

  function set(m, apply = true) {
    minute = Math.max(0, Math.min(MINUTES - 1, m));
    range.value = Math.round(minute);
    const next = stageAt(minute);
    const s = STAGES[next];
    place();
    range.setAttribute('aria-valuetext', `${clockText(minute)}, ${s.name}`);
    $('#night-time').textContent = clockText(minute);
    if (next === stage) return;
    stage = next;
    section.style.setProperty('--c', s.color);
    info.replaceChildren(
      el('h3', null, s.name, el('small', null, ` ${WAVES[s.band].name}${s.share ? `, ${s.share} noči` : ''}`)),
      el('div', 'real', tag('real'), el('p', null, s.t, ' ', cites(s.s))),
    );
    if (apply) { setMode(s.band); emit('stage', next); }
  }

  function play(on) {
    playing = on;
    if (on) emit('night-play');
    playButton.textContent = on ? 'Ustavi noč' : 'Prespi noč v minuti';
    playButton.setAttribute('aria-pressed', String(on));
  }
  playButton.addEventListener('click', () => {
    if (!playing && minute >= MINUTES - 2) set(0);
    play(!playing);
    if (playing) { setMode(STAGES[stage].band); }
  });
  range.addEventListener('input', () => { play(false); set(Number(range.value)); setMode(STAGES[stage].band); emit('night-user', minute); });

  // Drag anywhere across the night.
  let dragging = false;
  const drag = (e) => {
    const box = svg.getBoundingClientRect();
    set((e.clientX - box.left - LEFT) / (width - LEFT - 8) * MINUTES);
    emit('night-user', minute);
  };
  svg.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    dragging = true; play(false);
    svg.setPointerCapture(e.pointerId);
    drag(e);
    setMode(STAGES[stage].band);
  });
  svg.addEventListener('pointermove', (e) => { if (dragging) drag(e); });
  for (const type of ['pointerup', 'pointercancel']) svg.addEventListener(type, () => { dragging = false; });
  set(0, false);

  // The signal of the current stage, scrolling: a drawing, not a recording.
  let t = 0;
  const signal = (s) => {
    const noise = Math.sin(s * 91.7) * 0.5 + Math.sin(s * 37.3 + 1) * 0.5;
    if (stage === 'W') return Math.sin(s * 62.8) * 0.5 * (0.7 + 0.3 * Math.sin(s * 3)) + noise * 0.08;
    if (stage === 'N1') return Math.sin(s * 37.7) * 0.34 + Math.sin(s * 23) * 0.2 + noise * 0.12;
    if (stage === 'N2') {
      const phase = ((s % 3) + 3) % 3;
      const spindle = Math.exp(-((phase - 0.9) ** 2) * 14) * Math.sin(s * 82) * 0.75;
      const kComplex = Math.exp(-((phase - 2.1) ** 2) * 60) - 0.6 * Math.exp(-((phase - 2.35) ** 2) * 30);
      return Math.sin(s * 34) * 0.18 + spindle + kComplex + noise * 0.08;
    }
    if (stage === 'N3') return Math.sin(s * 11.3) * 0.82 + Math.sin(s * 6.9 + 2) * 0.18 + noise * 0.04;
    return Math.sin(s * 110) * 0.16 + Math.sin(s * 41 + 2) * 0.16 + noise * 0.14;
  };
  const trace = canvas2d($('#night-wave'), ({ ctx, w, h }, dt) => {
    t += dt * (state.reduced ? 0 : 0.6);
    const color = STAGES[stage].color;
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = color;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    let lastY = 0;
    for (let px = 0; px <= w; px += 2) {
      lastY = h / 2 - signal(t + px / w * SECONDS) * h * 0.4;
      ctx[px ? 'lineTo' : 'moveTo'](px, lastY);
    }
    ctx.globalAlpha = 0.16; ctx.lineWidth = 10; ctx.stroke();
    ctx.globalAlpha = 1; ctx.lineWidth = 1.6; ctx.stroke();
    drawGlow(ctx, color, w - 4, lastY, 18);
    ctx.globalCompositeOperation = 'source-over';
  });

  return {
    set,
    halt: () => play(false),
    frame(dt) {
      if (playing) {
        if (!trace.visible) play(false);
        else {
          set(minute + dt * MINUTES / PLAY_SECONDS);
          if (minute >= MINUTES - 1) play(false);
        }
      }
      trace.frame(dt);
    },
    get minute() { return minute; }, get stage() { return stage; }, get playing() { return playing; },
  };
}
