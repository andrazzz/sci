// The chooser of the seven messengers: the synapse changes colour and behaviour with each.
import { TRANSMITTERS } from './data/chem.js';
import { SYNAPSE_FACTS } from './data/facts.js';
import { el, cites, tag, real } from './cite.js';
import { sim, setChemistry, drawTrace } from './synapse.js';
import { canvas2d } from './util.js';
import { state, emit, on } from './state.js';

export function initChem(section) {
  const $ = (s) => section.querySelector(s);
  const picker = $('#chem-list'), card = $('#chem-card'), verdict = $('#chem-verdict');
  let current = 0;

  const buttons = TRANSMITTERS.map((c, i) => {
    const b = el('button', 'molecule', el('span', 'node'), c.name);
    b.type = 'button';
    b.style.setProperty('--c', c.color);
    b.addEventListener('click', () => choose(i));
    picker.append(el('li', null, b));
    return b;
  });
  $('#synapse-facts').append(...SYNAPSE_FACTS.map((f) => real(f.t, f.s, f.name)));

  function choose(i) {
    current = i;
    const c = TRANSMITTERS[i];
    setChemistry(c);
    section.style.setProperty('--c', c.color);
    buttons.forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
    card.replaceChildren(
      tag('real'),
      el('h3', null, c.name),
      el('p', 'role', c.role, ' ', cites(c.s)),
      el('p', 'myth-line', el('b', null, 'Mit: '), el('s', null, c.myth)),
      el('p', null, el('b', null, 'Resnica: '), c.truth, ' ', cites(c.ts)),
    );
    verdict.textContent = c.sign > 0 ? 'Spodbuja: napetost prejemnika raste proti pragu.'
      : c.sign < 0 ? 'Zavira: napetost pade in nevron molči.'
        : 'Ta poenostavljeni model napetost riše le za glutamat, GABA in acetilholin.';
    emit('chem', c.id);
  }
  on('chem-reset', () => choose(0));
  choose(0);

  const trace = canvas2d($('#chem-trace'), (view) => drawTrace(view, -40)); // a closer look around the resting voltage
  return { choose, frame(dt) { trace.frame(dt); }, get current() { return current; }, get visible() { return trace.visible || !state.webgl; }, sim };
}
