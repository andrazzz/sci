// Region picker, story panel and the threads that tie each name to its place in the brain.
import { REGIONS } from './content.js';
import { state, emit } from './state.js';

const SVG = 'http://www.w3.org/2000/svg';

export function initRegions(section, { onSelect }) {
  const list = section.querySelector('#region-list');
  const story = section.querySelector('#story');
  const threads = section.querySelector('#threads');
  let current = -1;

  const buttons = REGIONS.map((region, i) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'region';
    b.style.setProperty('--c', region.color);
    b.setAttribute('aria-pressed', 'false');
    b.setAttribute('aria-controls', 'story');
    b.innerHTML = `<span class="node" aria-hidden="true"></span>${region.name}`;
    b.addEventListener('click', () => select(current === i ? -1 : i));
    li.append(b);
    list.append(li);
    return b;
  });

  const paths = REGIONS.map((region) => {
    const path = document.createElementNS(SVG, 'path');
    const dot = document.createElementNS(SVG, 'circle');
    path.setAttribute('stroke', region.color);
    dot.setAttribute('stroke', region.color);
    dot.setAttribute('r', 6);
    threads.append(path, dot);
    return { path, dot };
  });

  function select(i) {
    current = i;
    buttons.forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
    story.hidden = i < 0;
    if (i >= 0) {
      const r = REGIONS[i];
      story.style.setProperty('--c', r.color);
      story.querySelector('h3').textContent = r.title;
      story.querySelector('.story-place').textContent = `${r.name} ${r.lives} ${r.place}.`;
      story.querySelector('.story-text').textContent = r.story;
    }
    section.classList.toggle('open', i >= 0);
    // On a small screen the story would open below the fold.
    if (i >= 0) story.scrollIntoView({ block: 'nearest' });
    onSelect(i);
    emit('region', i);
  }

  story.querySelector('.close').addEventListener('click', () => {
    const b = buttons[current];
    select(-1);
    b?.focus({ preventScroll: true });
  });

  /** Redraw the threads from each button to its region on screen. */
  function frame(points) {
    if (state.section !== 'brain' || !points) return;
    const box = threads.getBoundingClientRect();
    if (box.bottom < 0 || box.top > window.innerHeight) return;
    buttons.forEach((b, i) => {
      const r = b.getBoundingClientRect();
      const x1 = r.right - box.left + 4, y1 = r.top + r.height / 2 - box.top;
      const x2 = points[i].x - box.left, y2 = points[i].y - box.top;
      const mid = (x2 - x1) * 0.55;
      const { path, dot } = paths[i];
      path.setAttribute('d', `M${x1} ${y1} C${x1 + mid} ${y1} ${x2 - mid * 0.6} ${y2} ${x2} ${y2}`);
      dot.setAttribute('cx', x2);
      dot.setAttribute('cy', y2);
      const faded = current >= 0 && current !== i;
      path.classList.toggle('faded', faded);
      dot.classList.toggle('faded', faded);
      path.classList.toggle('lit', current === i);
    });
  }

  return { select, frame, get current() { return current; } };
}
