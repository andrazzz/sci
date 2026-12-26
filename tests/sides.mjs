// Left and right, judged from the scene itself: the front, up and left of the head are worked out
// from where its parts really are, without trusting any sign convention of the code.
import assert from 'node:assert/strict';
import { read, until, settle, scrollTo, phone, flat } from './harness.mjs';
import { CONNECTIONS } from '../js/data/connections.js';
import { JOURNEYS } from '../js/data/journeys.js';
import { STRUCTURES } from '../js/data/atlas.js';
import { TRANSMITTERS } from '../js/data/chem.js';
import { BRAIN } from '../js/config.js';
import { ANCHORS, INDEX, OUTSIDE, buildStructures, fromLeft, placeAt, routePoints, sceneBrain, crossingPoint, drawnRoute } from '../js/anatomy.js';

const minus = (a, b) => a.map((v, k) => v - b[k]);
const dot = (a, b) => a.reduce((sum, v, k) => sum + v * b[k], 0);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const points = (flatArray) => Array.from({ length: flatArray.length / 3 }, (_, i) => [...flatArray.subarray(i * 3, i * 3 + 3)]);
const mean = (list) => [0, 1, 2].map((k) => list.reduce((sum, p) => sum + p[k], 0) / list.length);

const clouds = buildStructures();
const centre = (id) => mean(points(clouds[INDEX[id]].points));
const front = minus(centre('prefrontalna'), centre('zatilni'));
const up = minus(centre('temenski'), centre('deblo'));
const left = cross(up, front);
const unit = left.map((v) => v / Math.hypot(...left));
const toLeft = (p) => dot(p, unit);

export async function sides({ test }) {
  await test('A: Broca, Wernicke and every left structure are on the anatomical left of the scene', async () => {
    assert.ok(front[2] > 0.5 && up[1] > 0.5, `${front} ${up}`);
    for (const id of ['broca', 'wernicke']) {
      const own = points(clouds[INDEX[id]].points);
      assert.ok(own.every((p) => toLeft(p) > 0.3), `${id} has points outside the left side`);
      assert.ok(toLeft(ANCHORS[INDEX[id]]) > 0.3, id);
    }
    // Every pair is named on its left one.
    STRUCTURES.forEach((s, i) => { if (s.pair) assert.ok(toLeft(ANCHORS[i]) > 0.02, s.id); });
  });

  await test('A: every point of a path or journey labelled left is left, labelled right is right', async () => {
    // Without a star a place is on the left, with a star on the right; these few lie on the midline.
    const midline = new Set(['deblo', 'kalozum', '~hiazma', '~medula', '~kriz', '@nos']);
    // The neck is the one outside point written on the right without a star.
    const rightAnyway = new Set(['@vrat']);
    const check = (label, p) => {
      if (midline.has(label.replace('*', ''))) return assert.ok(Math.abs(toLeft(p)) < 0.1, label);
      assert.ok(label.endsWith('*') || rightAnyway.has(label) ? toLeft(p) < -0.02 : toLeft(p) > 0.02, `${label}: ${toLeft(p)}`);
    };
    for (const c of CONNECTIONS) for (const route of c.routes) routePoints(route).forEach((p, i) => check(route[i], p));
    for (const j of JOURNEYS) for (const s of j.steps) for (const id of [...s.at, s.from].filter(Boolean)) check(id, placeAt(id));
    for (const id of Object.keys(OUTSIDE)) check(`@${id}`, placeAt(`@${id}`));
  });

  await test('A: the living network has its language region on the left', async () => {
    const { graph, cloud } = sceneBrain(BRAIN.neuronsDesktop, 6000);
    const language = graph.nodes.filter((n) => n.region === 3);
    assert.ok(language.length > 5 && language.every((n) => toLeft([n.x, n.y, n.z]) > 0.2));
    const dots = points(cloud.brain).filter((_, i) => cloud.region[i] === 3);
    assert.ok(dots.length > 50 && dots.every((p) => toLeft(p) > 0.2));
  });

  await test('A: the timeline looks at the left side: forehead to the left, Broca towards the viewer', async () => {
    const [x, , near] = fromLeft([-0.8, 0, 0.6]); // Broca, as written in the data
    assert.ok(x < -0.5 && near > 0.5, `${x} ${near}`);
  });

  await test('3: the startle reaches the cortex from the brain stem, the ball the cerebellum from the motor cortex', async () => {
    const [ball, , , bang] = JOURNEYS;
    assert.equal(bang.steps.at(-1).from, 'deblo');
    assert.equal(ball.steps.find((s) => s.place === 'Mali možgani').from, 'motoricna');
  });

  await test('5: the name of a crossing stands where the drawn lines cross', async () => {
    for (const n of [4, 5, 6, 8]) {
      const p = crossingPoint(n), k = CONNECTIONS.findIndex((c) => c.n === n);
      assert.ok(p.every(Number.isFinite) && Math.abs(p[0]) < 0.01, `${n}: ${p}`);
      const near = Math.min(...CONNECTIONS[k].routes.flatMap((_, r) => drawnRoute(k, r).map((q) => Math.hypot(...minus(p, q)))));
      assert.ok(near < 0.08, `${n}: ${near} from the line`);
    }
  });
}

const boxes = (page) => page.evaluate(() => {
  const r = (s) => { const e = document.querySelector(s); return e && !e.hidden ? e.getBoundingClientRect().toJSON() : null; };
  const sign = (text) => {
    const e = [...document.querySelectorAll('.cross-pin:not([hidden])')].find((p) => p.textContent === text);
    if (!e) return null;
    const b = e.getBoundingClientRect();
    return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
  };
  return { panel: r('.atlas-panel'), card: r('#card'), left: sign('leva stran'), right: sign('desna stran') };
});
const project = (page, p) => page.evaluate((p) => window.__mreza.three.project(...p), p);

export async function sidesOnScreen({ open, test }) {
  await test('2: with reduced motion the map is drawn again after a resize away from view', async () => {
    const { page, context } = await open({ reducedMotion: 'reduce' }, flat);
    const inked = () => page.evaluate(() => {
      const c = document.getElementById('map-cloud');
      const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 3; i < data.length; i += 4) n += data[i] > 0;
      return n;
    });
    await scrollTo(page, 'map');
    await settle(page, 1000);
    assert.ok(await inked() > 1000);
    await scrollTo(page, 'brain');
    await settle(page, 500);
    for (const viewport of [{ width: 900, height: 1440 }, { width: 1440, height: 900 }]) {
      await page.setViewportSize(viewport);
      await settle(page, 500);
    }
    await scrollTo(page, 'map');
    await settle(page, 1000);
    assert.ok(await inked() > 1000, 'the map stayed empty');
    await context.close();
  });

  await test('6: the note on the messenger is grammatical for all seven', async () => {
    const { page, context } = await open({}, flat);
    await scrollTo(page, 'chem');
    for (const c of TRANSMITTERS.slice(1)) {
      await page.getByRole('button', { name: c.name, exact: true }).click();
      const text = await page.textContent('#syn-chem span');
      const start = c.id === 'endorfini' ? 'V reži so endorfini: ta model zanje ' : `V reži je ${c.id === 'gaba' ? 'GABA' : c.id}: `;
      assert.ok(text.startsWith(start), text);
    }
    await context.close();
  });

  const { page, context } = await open();
  await until(page, () => window.__mreza.three.uniforms.uIntro.value === 1);
  await scrollTo(page, 'regions');
  await until(page, () => window.__mreza.state.section === 'atlas');

  await test('A: a chosen Broca or Wernicke is seen from the front side of the head', async () => {
    for (const id of ['broca', 'wernicke']) {
      await page.evaluate((id) => window.__mreza.atlas.open(id), id);
      await settle(page);
      const own = ANCHORS[INDEX[id]], mirrored = [-own[0], own[1], own[2]];
      assert.ok((await project(page, own)).z < (await project(page, mirrored)).z, `${id} is behind`);
    }
    await page.evaluate(() => window.__mreza.atlas.select(-1));
  });

  await page.getByRole('tab', { name: 'Povezave' }).click();
  const show = async (n) => {
    await page.click('#cables-none');
    await page.locator(`#cable-${n}`).check();
    await settle(page, 4000);
  };
  // The place on the anatomical left and its twin, from positions in the scene.
  const l = ANCHORS[INDEX.wernicke], r = [-l[0], l[1], l[2]];

  await test('A: from above with the eyes to the right, the left side is on top, as the captions say', async () => {
    await show(4);
    const [onScreen, mirrored, nose, back] = await Promise.all([l, r, ANCHORS[INDEX.prefrontalna], ANCHORS[INDEX.vidna]].map((p) => project(page, p)));
    const s = await boxes(page);
    assert.ok(nose.x > back.x + 100, 'eyes to the right');
    assert.ok(onScreen.y < mirrored.y - 50, `left on top: ${onScreen.y} ${mirrored.y}`);
    assert.ok(s.left.y < s.right.y - 50, `captions: ${JSON.stringify([s.left, s.right])}`);
  });

  await test('5: on a wide screen both retinas are between the panels', async () => {
    const s = await boxes(page);
    for (const id of ['@nosna', '@sencna', '@nosna*', '@sencna*']) {
      const p = await project(page, placeAt(id));
      assert.ok(p.x > s.panel.right + 10 && p.x < s.card.left - 10, `${id} at ${p.x}, free ${s.panel.right}..${s.card.left}`);
    }
  });

  await test('A: facing the head, the left side is on our right, as the captions say', async () => {
    await show(5);
    const [onScreen, mirrored] = [await project(page, l), await project(page, r)];
    const s = await boxes(page);
    assert.ok(onScreen.x > mirrored.x + 50 && s.left.x > s.right.x + 50, `${onScreen.x} ${mirrored.x} ${JSON.stringify([s.left, s.right])}`);
  });

  await test('4: a chosen structure shows its connections among many switched on', async () => {
    await page.click('#cables-none');
    for (const n of [4, 5, 6]) await page.locator(`#cable-${n}`).check();
    await page.getByRole('tab', { name: 'Kraji' }).click();
    await page.getByRole('button', { name: 'Hipokampus', exact: true }).click();
    const own = CONNECTIONS.map((c, k) => (c.ids.includes('hipokampus') ? k : -1)).filter((k) => k >= 0);
    await settle(page, 2000);
    for (const k of own) assert.ok(await read(page, `window.__mreza.three.cableDim(${k})`) > 0.95, `cable ${k + 1}`);
    assert.ok(await read(page, () => window.__mreza.three.cableDim(5) < 0.3));
    await context.close();
  });

  await test('on a phone the names beside a chosen place stay whole on the screen', async () => {
    const small = await open(phone);
    await until(small.page, () => window.__mreza.three.uniforms.uIntro.value === 1);
    await scrollTo(small.page, 'regions');
    await until(small.page, () => window.__mreza.state.section === 'atlas');
    for (const id of ['broca', 'wernicke']) {
      await small.page.evaluate((id) => window.__mreza.atlas.open(id), id);
      await settle(small.page, 3000);
      const cut = await small.page.evaluate(() => [...document.querySelectorAll('.pin:not([hidden])')]
        .filter((p) => { const b = p.getBoundingClientRect(); return b.left < -1 || b.right > innerWidth + 1; }).map((p) => p.textContent));
      assert.deepEqual(cut, [], id);
    }
    await small.context.close();
  });

  await test('5: on a phone every step of every journey keeps its point and name above the heading', async () => {
    const small = await open(phone);
    await until(small.page, () => window.__mreza.three.uniforms.uIntro.value === 1);
    await scrollTo(small.page, 'journeys');
    await until(small.page, () => window.__mreza.state.section === 'journey');
    for (let j = 0; j < JOURNEYS.length; j++) {
      await small.page.evaluate((j) => window.__mreza.journeys.choose(j), j);
      for (let k = 0; k < JOURNEYS[j].steps.length; k++) {
        await small.page.evaluate((k) => window.__mreza.journeys.go(k, false), k);
        await settle(small.page, k ? 700 : 2500);
        const heading = await small.page.evaluate(() => document.getElementById('journeys-title').getBoundingClientRect().top);
        for (const id of JOURNEYS[j].steps[k].at) {
          const p = await project(small.page, placeAt(id));
          assert.ok(p.y > 40 && p.y < heading - 4, `${JOURNEYS[j].id} step ${k} ${id}: ${p.y}, heading ${heading}`);
        }
        const pin = await small.page.evaluate(() => document.getElementById('journey-pin').getBoundingClientRect().bottom);
        assert.ok(pin < heading, `${JOURNEYS[j].id} step ${k} name: ${pin}, heading ${heading}`);
      }
    }
    await small.context.close();
  });
}
