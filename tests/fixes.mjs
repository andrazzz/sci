// One test per finding of the review of the knowledge layer. `pathways` needs no browser.
import assert from 'node:assert/strict';
import { read, until, settle, frames, scrollTo, phone, flat } from './harness.mjs';
import { CONNECTIONS } from '../js/data/connections.js';
import { JOURNEYS } from '../js/data/journeys.js';
import { NIGHT, STAGES } from '../js/data/waves.js';
import { STRUCTURES } from '../js/data/atlas.js';
import { INDEX, cablePath, placeAt, routePoints } from '../js/anatomy.js';

const at = (stop) => routePoints([stop])[0];
const side = (stop) => -Math.sign(at(stop)[0]); // -1 left, 1 right, 0 midline (scene x runs the other way)
const routesOf = (n) => CONNECTIONS.find((c) => c.n === n).routes;
// How often the drawn line changes sides.
const crossings = (route) => {
  const sides = cablePath(route).map((p) => Math.sign(Math.round(p[0] * 1000))).filter(Boolean);
  return sides.filter((s, i) => i && s !== sides[i - 1]).length;
};

export async function pathways({ test }) {
  await test('vision: nasal halves cross at the chiasm before the thalamus, temporal halves stay', async () => {
    const routes = routesOf(4);
    assert.equal(routes.length, 4);
    const chiasm = at('~hiazma');
    assert.ok(chiasm[0] === 0);
    assert.ok(chiasm[2] > at('talamus')[2] && chiasm[2] >= at('hipotalamus')[2] && chiasm[1] < 0, 'chiasm in front, low');
    for (const route of routes) {
      const [eye, gate, thalamus, cortex] = route;
      assert.match(thalamus, /^~koleno/);
      assert.equal(side(thalamus), side(cortex), `after the thalamus it stays: ${route}`);
      if (eye.startsWith('@nosna')) {
        assert.equal(gate, '~hiazma');
        assert.equal(side(cortex), -side(eye), `nasal half crosses: ${route}`);
        assert.equal(crossings(route), 1);
      } else {
        assert.equal(side(cortex), side(eye), `temporal half stays: ${route}`);
        assert.equal(crossings(route), 0);
      }
    }
    for (const eye of ['@nosna', '@sencna', '@nosna*', '@sencna*']) assert.ok(routes.some((r) => r[0] === eye), eye);
    assert.ok(Math.abs(at('@nosna')[0]) < Math.abs(at('@sencna')[0]), 'the nasal half is the inner one');
  });

  await test('touch, cerebellum, motor path and hearing end on the other side', async () => {
    const [[skin, stem, thalamus, cortex]] = routesOf(6);
    assert.deepEqual([side(skin), side(stem), side(thalamus), side(cortex)], [1, 0, -1, -1]);
    const cerebellum = routesOf(8);
    assert.deepEqual(cerebellum.map((r) => side(r[0])).sort(), [-1, 1]);
    for (const [from, , through, to] of cerebellum) {
      assert.equal(side(through), -side(from));
      assert.equal(side(to), side(through));
    }
    const [motor] = routesOf(5);
    assert.equal(side(motor.at(-1)), -side(motor[0]));
    assert.equal(motor.at(-2), '~medula');
    assert.ok(at('~medula')[1] < at('deblo')[1] - 0.3, 'low in the medulla');
    for (const route of [...routesOf(5), ...routesOf(6), ...cerebellum, ...routesOf(7)]) assert.equal(crossings(route), 1, `${route}`);
  });

  await test('cables are smooth: no sharp kink on any route', async () => {
    for (const c of CONNECTIONS) {
      for (const route of c.routes) {
        const p = cablePath(route, 0, c.n === 4 ? 70 : 220);
        for (let i = 2; i < p.length; i++) {
          const a = p[i - 1].map((v, k) => v - p[i - 2][k]), b = p[i].map((v, k) => v - p[i - 1][k]);
          const cos = (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (Math.hypot(...a) * Math.hypot(...b));
          assert.ok(Math.acos(Math.min(1, cos)) < 0.45, `${c.name} ${route} turns sharply at ${i}`);
        }
      }
    }
  });

  await test('journeys: the right hand is moved by the left motor cortex, sounds come from the right ear', async () => {
    const [ball, name, , bang] = JOURNEYS;
    const last = ball.steps.at(-1);
    assert.equal(last.from, 'motoricna');
    assert.ok(placeAt(last.from)[0] > 0);
    for (const place of last.at) assert.ok(placeAt(place)[0] < 0, place);
    assert.ok(placeAt(ball.steps.find((s) => s.place === 'Mali možgani').at[0])[0] < 0, 'right cerebellum for the right hand');
    for (const j of [name, bang]) assert.ok(placeAt(j.steps[0].at[0])[0] < 0);
    for (const j of JOURNEYS) {
      for (const s of j.steps) {
        const lower = /^~?(\d+)/.exec(s.label);
        if (lower) assert.equal(s.ms, Number(lower[1]), `${j.id}: ${s.label}`);
      }
    }
  });

  await test('the cortex-to-ganglia cable is listed on every structure it starts from', async () => {
    const cable = CONNECTIONS.find((c) => c.n === 9);
    for (const route of cable.routes) assert.ok(cable.ids.includes(route[0]), route[0]);
  });

  await test('the shares of the night match the written ones; no stray asterisks', async () => {
    const minutes = {};
    for (const [stage, m] of NIGHT) minutes[stage] = (minutes[stage] || 0) + m;
    const asleep = minutes.N1 + minutes.N2 + minutes.N3 + minutes.REM;
    for (const stage of ['N1', 'N2', 'N3', 'REM']) {
      const [low, high = low] = STAGES[stage].share.match(/\d+/g).map(Number);
      const share = 100 * minutes[stage] / asleep;
      assert.ok(share >= low - 1 && share <= high + 1, `${stage}: ${share.toFixed(1)} %, written ${STAGES[stage].share}`);
    }
    assert.ok(!JSON.stringify(STRUCTURES).includes('*'));
  });
}

export async function fixes({ open, test }) {
  await test('2, 3, 7: memories and both ends of the story are marked; the synapse names its messenger', async () => {
    const { page, context } = await open({}, flat);
    assert.equal(await page.locator('#brain .fiction .tag-fiction').count() >= 2, true);
    assert.equal(await page.locator('#end .fiction .tag-fiction').count(), 1);
    assert.match(await page.textContent('#myths-title'), /razblinil se bo/);
    await scrollTo(page, 'memory');
    await page.getByRole('button', { name: 'Katran', exact: true }).click();
    await until(page, () => document.querySelectorAll('#trail p').length > 1);
    assert.equal(await page.locator('#trail p:not(.fiction)').count(), 0);
    assert.equal(await page.locator('#trail p .tag-fiction').count(), await page.locator('#trail p').count());
    assert.equal(await page.locator('#trail p').first().evaluate((p) => getComputedStyle(p).borderStyle), 'dashed');
    await scrollTo(page, 'chem');
    await page.getByRole('button', { name: 'Dopamin', exact: true }).click();
    await scrollTo(page, 'synapse', 0.6);
    assert.match(await page.textContent('#syn-chem'), /dopamin.*ne sproži/);
    await page.click('#syn-reset');
    assert.equal(await page.locator('#syn-chem').isVisible(), false);
    assert.equal(await read(page, () => window.__mreza.sim.chem.id), 'glutamat');
    await page.evaluate(() => { window.__mreza.sim.strength = 1; });
    await until(page, () => window.__mreza.sim.fires > 0);
    await context.close();
  });

  await test('5: on a phone the whole opened story is visible above the buttons', async () => {
    const { page, context } = await open(phone, flat);
    await scrollTo(page, 'regions');
    for (const name of ['Amigdala', 'Primarna motorična skorja']) {
      await page.locator('.structure', { hasText: name }).tap();
      await page.locator('#card .story-open').tap();
      await settle(page, 800);
      const box = await page.evaluate(() => {
        const r = (s) => document.querySelector(s).getBoundingClientRect();
        return { top: r('#card').top, story: r('#story').top, end: r('#story').bottom, buttons: r('#card .card-actions button').top, screen: innerHeight };
      });
      assert.ok(box.story >= box.top - 1 && box.end <= box.buttons + 1 && box.end <= box.screen, `${name}: ${JSON.stringify(box)}`);
      await page.locator('#card .close').tap();
    }
    await context.close();
  });

  await test('6: with the keyboard, focus stays on "Naslednji" and "Prejšnji"', async () => {
    const { page, context } = await open({}, flat);
    await scrollTo(page, 'regions');
    await page.getByRole('button', { name: 'Talamus', exact: true }).click();
    for (const text of ['Naslednji', 'Prejšnji']) {
      await page.locator('#card .card-actions button', { hasText: text }).focus();
      const before = await read(page, () => window.__mreza.atlas.current);
      await page.keyboard.press('Enter');
      await page.keyboard.press('Enter');
      assert.equal(await page.evaluate(() => document.activeElement.textContent), text);
      assert.notEqual(await read(page, () => window.__mreza.atlas.current), before);
    }
    await context.close();
  });

  await test('16: a phone shows the numbers about the brain, signal speed and the mapped volume', async () => {
    const { page, context } = await open(phone, flat);
    await scrollTo(page, 'regions');
    await page.locator('#numbers').tap();
    assert.match(await page.locator('#card').innerText(), /86 milijard[\s\S]*~20 W/);
    await page.locator('#card .close').tap();
    assert.equal(await page.locator('#card').isVisible(), false);
    await page.locator('#tab-cables').tap();
    assert.equal(await page.locator('#cables > .real').isVisible(), true);
    await scrollTo(page, 'map');
    assert.equal(await page.locator('#mapped').isVisible(), true);
    await context.close();
  });

  await test('13, 15: hypnogram, slider and note line up; with reduced motion the map is drawn once', async () => {
    const { page, context } = await open({ reducedMotion: 'reduce' }, flat);
    await scrollTo(page, 'night');
    await page.fill('#night-range', '240');
    await frames(page, 2);
    const off = await page.evaluate(() => {
      const range = document.getElementById('night-range').getBoundingClientRect();
      const cursor = document.querySelector('#hypnogram .cursor').getBoundingClientRect();
      const note = document.querySelector('.schematic').getBoundingClientRect();
      const input = document.getElementById('night-range');
      return { knob: range.left + 12 + (range.width - 24) * input.value / input.max - (cursor.left + cursor.width / 2), note: note.left + note.width / 2 - innerWidth / 2 };
    });
    assert.ok(Math.abs(off.knob) < 3 && Math.abs(off.note) < 3, JSON.stringify(off));
    await scrollTo(page, 'map');
    await settle(page, 1500);
    const draws = await page.evaluate(() => new Promise((done) => {
      const ctx = document.getElementById('map-cloud').getContext('2d');
      let count = 0;
      const clear = ctx.clearRect.bind(ctx);
      ctx.clearRect = (...a) => { count++; clear(...a); };
      setTimeout(() => done(count), 1500);
    }));
    assert.equal(draws, 0);
    await context.close();
  });

  await test('14: with reduced motion "Znova" holds the first step for its full time', async () => {
    const { page, context } = await open({ reducedMotion: 'reduce' }, flat);
    await scrollTo(page, 'journeys');
    await page.click('#journey-replay');
    await settle(page, 1500);
    assert.equal(await read(page, () => window.__mreza.journeys.step), 0);
    await until(page, () => window.__mreza.journeys.step === 1);
    await context.close();
  });

  await test('weak visuals: threads grow with the years; waves build no gradients frame by frame', async () => {
    const { page, context } = await open({}, flat);
    await scrollTo(page, 'map');
    let before = 0;
    for (let i = 0; i < 17; i++) {
      await page.evaluate((i) => window.__mreza.timeline.select(i), i);
      const threads = await read(page, () => window.__mreza.timeline.threads);
      assert.ok(threads > before, `year ${i}: ${threads} after ${before}`);
      before = threads;
    }
    await scrollTo(page, 'waves');
    await settle(page, 1500);
    const made = await page.evaluate(() => new Promise((done) => {
      const ctx = document.getElementById('eeg').getContext('2d');
      let gradients = 0, frames = 0;
      const create = ctx.createLinearGradient.bind(ctx), clear = ctx.clearRect.bind(ctx);
      ctx.createLinearGradient = (...a) => { gradients++; return create(...a); };
      ctx.clearRect = (...a) => { frames++; clear(...a); };
      setTimeout(() => done({ gradients, frames }), 1500);
    }));
    assert.ok(made.frames > 3 && made.gradients === 0, JSON.stringify(made));
    await context.close();
  });

  // The rest needs the 3D brain.
  const { page, context } = await open();
  await until(page, () => window.__mreza.three.uniforms.uIntro.value === 1);
  await scrollTo(page, 'regions');
  await until(page, () => window.__mreza.state.section === 'atlas');

  await test('the camera really moves when a structure is chosen', async () => {
    await settle(page, 3000);
    const where = () => read(page, () => window.__mreza.three.cameraAt());
    const before = await where();
    await page.getByRole('button', { name: 'Hipokampus', exact: true }).click();
    await settle(page, 3000);
    const after = await where();
    assert.ok(Math.hypot(...after.map((v, i) => v - before[i])) > 0.5, `${before} -> ${after}`);
    await page.keyboard.press('Escape');
  });

  await test('9: names on the brain never lie on one another', async () => {
    for (const depth of ['0', '50', '100']) {
      await page.fill('#depth', depth);
      await settle(page, 2500);
      const overlaps = await page.evaluate(() => {
        const pins = [...document.querySelectorAll('.labels > :not([hidden])')].map((p) => ({ t: p.textContent, r: p.getBoundingClientRect() }));
        return pins.flatMap((a, i) => pins.slice(i + 1).filter((b) => a.r.left < b.r.right - 1 && b.r.left < a.r.right - 1 && a.r.top < b.r.bottom - 3 && b.r.top < a.r.bottom - 3).map((b) => `${a.t} | ${b.t}`));
      });
      assert.deepEqual(overlaps, [], `depth ${depth}`);
    }
  });

  await test('cables: a crossing path is turned to show, named, and alone among many stands out', async () => {
    await page.getByRole('tab', { name: 'Povezave' }).click();
    await page.locator('#cable-4').check();
    await until(page, () => window.__mreza.three.pose.pitch > 1);
    await until(page, () => [...document.querySelectorAll('.cross-pin:not([hidden])')].map((p) => p.textContent).includes('križišče vidnih živcev'));
    await page.click('#cables-all');
    await page.locator('#cable-6').focus();
    await until(page, () => window.__mreza.three.cableDim(5) > 0.95 && window.__mreza.three.cableDim(3) < 0.15);
    assert.ok(await read(page, () => window.__mreza.three.view.free[1] <= document.getElementById('card').getBoundingClientRect().left + 1));
    await page.click('#cables-none');
    await page.getByRole('tab', { name: 'Kraji' }).click();
  });

  await test('4: on a phone the name of a journey place stays beside its point and inside the screen', async () => {
    await context.close();
    const small = await open(phone);
    await scrollTo(small.page, 'journeys');
    for (let k = 0; k < 8; k++) {
      await small.page.evaluate((k) => window.__mreza.journeys.go(k, false), k);
      await settle(small.page, 1500);
      const box = await small.page.evaluate(() => {
        const pin = document.getElementById('journey-pin').getBoundingClientRect();
        return { left: pin.left, right: pin.right, screen: innerWidth };
      });
      assert.ok(box.left >= 0 && box.right <= box.screen, `step ${k}: ${JSON.stringify(box)}`);
    }
    await small.context.close();
  });
}
