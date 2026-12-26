// Every new interaction of the knowledge layer: atlas, connections, journeys, messengers, bands,
// the night, myths, the timeline and the sources.
import assert from 'node:assert/strict';
import { read, until, settle, frames, scrollTo, phone, flat } from './harness.mjs';
import { STRUCTURES } from '../js/data/atlas.js';
import { CONNECTIONS } from '../js/data/connections.js';
import { JOURNEYS } from '../js/data/journeys.js';
import { TRANSMITTERS } from '../js/data/chem.js';
import { MYTHS } from '../js/data/myths.js';
import { TIMELINE } from '../js/data/timeline.js';
import { SOURCES } from '../js/data/sources.js';

/** The atlas in 3D. */
export async function atlas({ open, test }) {
  const { page, context } = await open();
  await until(page, () => window.__mreza.three.uniforms.uIntro.value === 1);
  await scrollTo(page, 'regions');
  await until(page, () => window.__mreza.state.section === 'atlas');

  await test('all 20 structures: list, card with every part, camera, highlight', async () => {
    assert.equal(await page.locator('.structure').count(), 20);
    for (const [i, s] of STRUCTURES.entries()) {
      await page.locator('.structure').filter({ has: page.locator(`text="${s.name}"`) }).or(page.getByRole('button', { name: s.name, exact: true })).first().click();
      const card = await page.evaluate(() => document.getElementById('card').textContent);
      for (const part of [s.full, s.latin, s.where.t, s.does.t, s.surprise.t, s.damage.t, s.vida]) assert.ok(card.includes(part), `${s.id}: missing „${part.slice(0, 40)}“`);
      assert.equal(await read(page, () => window.__mreza.atlas.current), i);
      assert.equal(await read(page, () => window.__mreza.three.view.focus), i);
      await until(page, `window.__mreza.three.levels[${i}] > 1.2`);
    }
  });

  await test('each of the five stories opens from its structure', async () => {
    for (const [name, title] of [['Hipokampus', 'Vonj po mokri vrvi'], ['Zatilni reženj', 'Mesto, ki ga ni nikjer'], ['Amigdala', 'Tri sekunde brez luči'],
      ['Brocovo področje', 'Beseda za točno to meglo'], ['Wernickejevo področje', 'Beseda za točno to meglo'], ['Primarna motorična skorja', 'Sto štiriinsedemdeset stopnic']]) {
      await page.getByRole('button', { name, exact: true }).click();
      await page.locator('#card .story-open').click();
      assert.equal(await page.textContent('#story h4'), title);
      assert.ok(await read(page, () => window.__mreza.three.view.region) >= 0);
    }
    await page.keyboard.press('Escape');
    assert.equal(await read(page, () => window.__mreza.atlas.current), -1);
    assert.equal(await read(page, () => window.__mreza.three.view.region), -1);
  });

  await test('depth peels the cortex; clicking the brain and its names selects', async () => {
    await page.fill('#depth', '0');
    await until(page, () => window.__mreza.three.levels[0] > 0.8 && window.__mreza.three.uniforms.uPeel.value < 0.05);
    await page.fill('#depth', '100');
    const talamus = STRUCTURES.findIndex((s) => s.id === 'talamus');
    await until(page, `window.__mreza.three.levels[${talamus}] > 0.8 && window.__mreza.three.levels[0] < 0.2`);
    await settle(page, 3000);
    // A real mouse click where the name is. locator.click() would scroll the page while the name is
    // still moving, and leaving the atlas closes the card.
    await until(page, () => {
      const pin = [...document.querySelectorAll('.pin')].find((p) => p.textContent === 'Korpus kalozum' && !p.hidden);
      if (!pin) return false;
      const r = pin.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
      if (document.elementFromPoint(x, y)?.closest('.pin') !== pin) return false;
      window.__pin = { x, y };
      return true;
    });
    const at = await read(page, () => window.__pin);
    await page.mouse.click(at.x, at.y);
    assert.equal(STRUCTURES[await read(page, () => window.__mreza.atlas.current)].id, 'kalozum');
    await page.locator('#card .close').click();
    await page.fill('#depth', '100');
    await settle(page, 3000);
    // A point of the picture that belongs to a structure and is not covered by a name or a panel.
    const spot = await page.evaluate(() => {
      for (let y = 150; y < 750; y += 9) for (let x = 440; x < 1000; x += 9) {
        const s = window.__mreza.three.pickStructure(x, y, 8);
        if (s >= 0 && !document.elementFromPoint(x, y).closest('button, .panel, .atlas-panel')) return { x, y, s };
      }
      return null;
    });
    assert.ok(spot, 'nothing to click');
    await page.mouse.click(spot.x, spot.y);
    assert.equal(await read(page, () => window.__mreza.atlas.current), spot.s);
    await page.keyboard.press('Escape');
  });

  await test('search narrows the list, Enter opens the first hit', async () => {
    await page.fill('#atlas-search', 'hipo');
    assert.equal(await page.locator('.structure:visible').count(), 2);
    await page.fill('#atlas-search', 'mozgani');
    assert.equal(await page.locator('.structure:visible').count(), 1);
    await page.press('#atlas-search', 'Enter');
    assert.equal(STRUCTURES[await read(page, () => window.__mreza.atlas.current)].id, 'mali');
    await page.fill('#atlas-search', 'xyz');
    assert.equal(await page.locator('#atlas-empty').isVisible(), true);
    await page.fill('#atlas-search', '');
    await page.keyboard.press('Escape');
  });

  await test('15 connections switch on and off, each with its name and what travels', async () => {
    await page.getByRole('tab', { name: 'Povezave' }).click();
    assert.equal(await page.locator('.connection-list li').count(), 15);
    const text = await page.textContent('#connection-list');
    for (const c of CONNECTIONS) assert.ok(text.includes(c.name) && text.includes(c.what), c.name);
    for (const c of CONNECTIONS) {
      await page.locator(`#cable-${c.n}`).check();
      await until(page, `window.__mreza.three.levels && window.__mreza.atlasState.cables[${c.n - 1}] === 1`);
      await page.locator(`#cable-${c.n}`).uncheck();
    }
    await page.locator('#cable-4').check();
    await until(page, () => [...document.querySelectorAll('.cable-pin')].some((p) => !p.hidden && p.textContent.startsWith('vidni')));
    await page.click('#cables-all');
    assert.equal(await read(page, () => window.__mreza.atlasState.cables.reduce((a, b) => a + b, 0)), 15);
    await page.click('#cables-none');
    assert.equal(await read(page, () => window.__mreza.atlasState.cables.reduce((a, b) => a + b, 0)), 0);
  });

  await test('sections without the 3D picture draw no frames of it', async () => {
    for (const id of ['myths', 'map', 'sources']) {
      await scrollTo(page, id, 0.1);
      await until(page, () => window.__mreza.three.weights.off > 0.98);
      const before = await read(page, () => window.__mreza.three.renders());
      await frames(page, 5);
      assert.equal(await read(page, () => window.__mreza.three.renders()), before, `3D still drawn in #${id}`);
    }
  });
  await context.close();
}

/** Journeys, messengers, bands and the night. */
export async function scenes({ open, test }) {
  const { page, context } = await open();

  await test('all five journeys: every step, clock and estimate mark', async () => {
    await scrollTo(page, 'journeys');
    for (const [i, journey] of JOURNEYS.entries()) {
      await page.locator('.journey-pick').nth(i).click();
      await page.click('#journey-play'); // picking starts it: pause
      await page.locator('.tick').first().click();
      for (const [k, step] of journey.steps.entries()) {
        if (k) await page.click('#journey-next');
        const words = step.label === 'po tem' || step.label === 'ves čas';
        await until(page, `document.getElementById('clock').textContent === ${JSON.stringify(words ? step.label : String(step.ms))}`);
        assert.equal(await page.textContent('#step-place'), step.place);
        assert.ok((await page.textContent('#step-text')).includes(step.t));
        assert.equal(await page.textContent('#clock-guess'), `${step.est ? 'ocena' : 'iz vira'}: ${step.label}`);
      }
      assert.equal(await page.locator('#journey-table li').count(), journey.steps.length);
    }
  });

  await test('play runs to the end, pause holds, back and replay work', async () => {
    await page.locator('.journey-pick').nth(3).click();
    await until(page, () => window.__mreza.journeys.step >= 1);
    await page.click('#journey-play');
    assert.equal(await read(page, () => window.__mreza.journeys.playing), false);
    const held = await read(page, () => window.__mreza.journeys.step);
    await settle(page, 4000);
    assert.equal(await read(page, () => window.__mreza.journeys.step), held);
    await page.click('#journey-back');
    assert.equal(await read(page, () => window.__mreza.journeys.step), held - 1);
    await page.click('#journey-replay');
    assert.equal(await read(page, () => window.__mreza.journeys.step), 0);
    await until(page, () => window.__mreza.journeys.step === 3 && !window.__mreza.journeys.playing);
  });

  await test('seven messengers change colour and behaviour; GABA holds the neuron back', async () => {
    await scrollTo(page, 'chem');
    for (const [i, c] of TRANSMITTERS.entries()) {
      await page.locator('.molecule').nth(i).click();
      assert.equal(await read(page, () => window.__mreza.sim.chem.id), c.id);
      const card = await page.textContent('#chem-card');
      for (const part of [c.role, c.myth, c.truth]) assert.ok(card.includes(part), `${c.id}: ${part}`);
      await until(page, `window.__mreza.sim.molecules.some((m) => m.on)`);
    }
    await page.locator('.molecule').nth(1).click();
    await page.evaluate(() => { window.__mreza.sim.strength = 1; });
    await until(page, () => window.__mreza.sim.potential < -64);
    assert.equal(await read(page, () => window.__mreza.sim.fires), 0);
    assert.match(await page.textContent('#chem-verdict'), /Zavira/);
    await page.locator('.molecule').nth(0).click();
    await until(page, () => window.__mreza.sim.fires > 0);
    assert.match(await page.textContent('#chem'), /kot bi jih govorilo na stotine hkrati/);
  });

  await test('five bands with their frequencies', async () => {
    await scrollTo(page, 'waves');
    for (const [name, range, id] of [['Delta', '0,5–4', 'delta'], ['Theta', '4–8', 'theta'], ['Alfa', '8–12', 'alfa'], ['Beta', '13–30', 'beta'], ['Gama', '30–90', 'gama']]) {
      await page.getByRole('radio', { name: new RegExp(`^${name}`) }).check();
      assert.equal(await read(page, () => window.__mreza.state.mode), id);
      assert.ok((await page.textContent('#wave-text')).includes(range));
    }
  });

  await test('hypnogram: drag, keyboard and the night in a minute change the waves', async () => {
    await scrollTo(page, 'night');
    await page.locator('#hypnogram').scrollIntoViewIfNeeded();
    const box = await page.locator('#hypnogram').boundingBox();
    const seen = new Set();
    await page.mouse.move(box.x + 52, box.y + 40); await page.mouse.down();
    for (let k = 1; k <= 60; k++) {
      await page.mouse.move(box.x + 52 + (box.width - 62) * k / 60, box.y + 40);
      seen.add(await read(page, () => `${window.__mreza.night.stage} ${window.__mreza.state.mode}`));
    }
    await page.mouse.up();
    for (const pair of ['W alfa', 'N1 theta', 'N2 theta', 'N3 delta', 'REM beta']) assert.ok(seen.has(pair), `never saw ${pair}: ${[...seen]}`);
    await page.locator('#night-range').focus();
    await page.keyboard.press('Home');
    assert.equal(await read(page, () => window.__mreza.night.minute), 0);
    for (let k = 0; k < 30; k++) await page.keyboard.press('ArrowRight');
    assert.equal(await read(page, () => window.__mreza.night.stage), 'N2');
    assert.match(await page.getAttribute('#night-range', 'aria-valuetext'), /N2/);
    await page.click('#night-play');
    await until(page, () => window.__mreza.night.minute > 45);
    await page.click('#night-play');
    assert.equal(await read(page, () => window.__mreza.night.playing), false);
    assert.match(await page.textContent('#night'), /ni preverjen/);
  });
  await context.close();
}

/** Flat pages: myths, timeline, sources, no WebGL and the phone. */
export async function reading({ open, test }) {
  let { page, context } = await open({}, flat);

  await test('all seven myths burst into particles and show the truth', async () => {
    await scrollTo(page, 'myths');
    assert.equal(await page.locator('.myth').count(), MYTHS.length);
    for (const [i, m] of MYTHS.entries()) {
      await page.locator('.myth-list li').nth(i).locator('.myth').click();
      if (!i) await until(page, () => window.__mreza.myths.particles > 100);
      const truth = page.locator(`#truth-${i}`);
      assert.equal(await truth.isVisible(), true);
      assert.ok((await truth.textContent()).includes(m.truth));
      assert.equal(await truth.locator('a.src').count(), m.s.length);
    }
    await page.locator('#truth-0 .again').click();
    assert.equal(await page.locator('.myth-list li').first().locator('.myth').isVisible(), true);
  });

  await test('timeline: every milestone, denser clouds, invented ones marked', async () => {
    await scrollTo(page, 'map');
    assert.equal(await page.locator('.year').count(), TIMELINE.length);
    for (const [i, e] of TIMELINE.entries()) {
      await page.locator('.year').nth(i).click();
      assert.ok((await page.textContent('#era')).includes(e.t));
      assert.equal(await read(page, () => window.__mreza.timeline.points), e.points);
      assert.equal(await page.locator('#era .tag-fiction').count(), e.fiction ? 1 : 0);
      assert.match(await page.textContent('#era-count'), /[Gg]ostota točk ni v merilu/);
    }
    const counts = TIMELINE.filter((e) => e.count).map((e) => e.points);
    assert.deepEqual(counts, [...counts].sort((a, b) => a - b));
    await page.click('#era-back');
    assert.equal(await read(page, () => window.__mreza.timeline.current), TIMELINE.length - 2);
    await page.click('#era-next');
    assert.equal(await read(page, () => window.__mreza.timeline.current), TIMELINE.length - 1);
  });

  await test('every source link resolves to an entry in Viri, and is only followed by hand', async () => {
    // Open everything that shows sources only on demand.
    for (let i = 1; i < MYTHS.length; i++) assert.ok(await page.locator(`#truth-${i} a.src`).count());
    for (const s of STRUCTURES) {
      await page.getByRole('button', { name: s.name, exact: true }).click();
      await checkLinks(s.id);
    }
    for (let i = 0; i < JOURNEYS.length; i++) { await page.locator('.journey-pick').nth(i).click(); await checkLinks(JOURNEYS[i].id); }
    for (let i = 0; i < TRANSMITTERS.length; i++) { await page.locator('.molecule').nth(i).click(); await checkLinks(TRANSMITTERS[i].id); }
    assert.equal(await page.locator('#source-list > li').count(), SOURCES.length);
    async function checkLinks(where) {
      const bad = await page.evaluate(() => [...document.querySelectorAll('a.src')].filter((a) => {
        const entry = document.getElementById(`vir-${a.dataset.src}`);
        return !entry || entry.querySelector('a').href !== a.href || a.target !== '_blank' || !a.rel.includes('noopener');
      }).map((a) => a.textContent));
      assert.deepEqual(bad, [], where);
    }
  });

  await test('without WebGL the atlas and the journeys are read as text', async () => {
    await scrollTo(page, 'regions');
    await page.getByRole('button', { name: 'Talamus', exact: true }).click();
    assert.ok((await page.textContent('#card')).includes('vonj je izjema'));
    assert.equal(await page.locator('#card').isVisible(), true);
    await scrollTo(page, 'journeys');
    assert.equal(await page.locator('#journey-table li').first().isVisible(), true);
    await page.click('#journey-next');
    assert.equal(await read(page, () => window.__mreza.journeys.step), 1);
  });
  await context.close();

  await test('390 px touch: atlas, journey, messengers, night, myths, timeline and menu', async () => {
    ({ page, context } = await open(phone));
    const fits = async (what) => assert.ok(await read(page, () => document.documentElement.scrollWidth <= innerWidth), `overflow: ${what}`);
    await page.locator('#stations').tap();
    await page.locator('.rail a', { hasText: 'Atlas' }).tap();
    await until(page, () => window.__mreza.state.section === 'atlas');
    assert.equal(await page.locator('#rail.open').count(), 0);
    await page.locator('.structure', { hasText: 'Hipokampus' }).tap();
    await page.waitForSelector('#card h3');
    await fits('card');
    await page.locator('#card .close').tap();
    await scrollTo(page, 'journeys');
    await page.locator('.journey-pick').nth(1).tap();
    await page.locator('#journey-next').tap();
    await fits('journey');
    await scrollTo(page, 'chem');
    await page.locator('.molecule').nth(1).tap();
    assert.equal(await read(page, () => window.__mreza.sim.chem.id), 'gaba');
    await scrollTo(page, 'night');
    const box = await page.locator('#hypnogram').boundingBox();
    await page.touchscreen.tap(box.x + box.width * 0.25, box.y + box.height / 2);
    assert.ok(await read(page, () => window.__mreza.night.minute) > 60);
    await scrollTo(page, 'myths');
    await page.locator('.myth').first().tap();
    await fits('myth');
    await scrollTo(page, 'map');
    await page.locator('#era-next').tap();
    assert.equal(await read(page, () => window.__mreza.timeline.current), 1);
    await fits('map');
    await context.close();
  });
}
