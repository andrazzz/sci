// The two voices of the page. Real text: a solid rule, a square mark and links to its sources.
// The 2191 story: a dashed frame, a hollow diamond and slanted type. Never colour alone.
import { SOURCES } from './data/sources.js';

export function el(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children.filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

/** Small links to the sources; the visitor follows them, the page never does. */
export function cites(numbers = []) {
  const wrap = el('span', 'cites');
  for (const n of numbers) {
    const source = SOURCES[n - 1];
    const a = el('a', 'src', `vir ${n}`);
    a.href = source.url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.dataset.src = n;
    a.title = source.label;
    a.setAttribute('aria-label', `Vir ${n}: ${source.label} (odpre novo okno)`);
    wrap.append(a, ' ');
  }
  return wrap;
}

export const tag = (kind) => el('span', `tag tag-${kind}`, kind === 'real' ? 'Resnično' : 'Zgodba 2191');

/** A real statement. */
export const real = (text, s, label) => el('div', 'real', label ? el('strong', null, label) : null, el('p', null, text, ' ', cites(s)));

/** A statement from the invented story. */
export const fiction = (text, label) => el('div', 'fiction', label ? el('strong', null, label) : null, el('p', null, text));

/** Numbers with what they mean. */
export const figure = ({ big, t, s }) => el('div', 'real figure', el('b', null, big), el('p', null, t, ' ', cites(s)));

/** Fill every [data-cite="1 2"] placeholder written in the HTML. */
export function fillCites(root = document) {
  for (const node of root.querySelectorAll('[data-cite]')) node.append(' ', cites(node.dataset.cite.split(' ').map(Number)));
}

export function fillSources(list) {
  for (const s of SOURCES) {
    const li = el('li', null);
    li.id = `vir-${s.n}`;
    li.value = s.n;
    const link = (url, text) => {
      const a = el('a', null, text);
      a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
      return a;
    };
    li.append(link(s.url, s.label));
    s.more.forEach((url, i) => li.append(' · ', link(url, s.more.length > 1 ? `še en zapis ${i + 1}` : 'še en zapis')));
    list.append(li);
  }
}
