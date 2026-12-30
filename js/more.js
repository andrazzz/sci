// The button "Več": everything that left the first screen is one step behind it.
// Items that come later ("Tvoj um", "Kino") go to the top of #more-list in index.html.
export function initMore() {
  const button = document.getElementById('more');
  const panel = document.getElementById('more-panel');
  const how = document.getElementById('how');
  const howPanel = document.getElementById('how-panel');
  const hero = panel.parentElement;

  function toggle(open, focus) {
    if (open === !panel.hidden) return;
    panel.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
    hero.classList.toggle('more-open', open);
    if (!open) { howPanel.hidden = true; how.setAttribute('aria-expanded', 'false'); }
    if (focus) (open ? panel.querySelector('button:not(#more-close)') : button).focus({ preventScroll: true });
  }
  button.addEventListener('click', () => toggle(panel.hidden, true));
  document.getElementById('more-close').addEventListener('click', () => toggle(false, true));
  how.addEventListener('click', () => {
    howPanel.hidden = !howPanel.hidden;
    how.setAttribute('aria-expanded', String(!howPanel.hidden));
    if (!howPanel.hidden) howPanel.scrollIntoView({ block: 'nearest' });
  });
  // Turning to the brain or going elsewhere puts the menu away.
  document.addEventListener('pointerdown', (e) => { if (!panel.hidden && !panel.contains(e.target) && !button.contains(e.target)) toggle(false); });
  for (const id of ['explore', 'go-mind', 'go-kino']) document.getElementById(id).addEventListener('click', () => toggle(false));
  panel.querySelector('[data-fire]').addEventListener('click', () => toggle(false, true));
  return {
    close: (focus) => toggle(false, focus),
    get open() { return !panel.hidden; },
  };
}
