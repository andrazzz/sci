// What the review of the sound and the effects found: each of these failed before its fix.
import assert from 'node:assert/strict';
import { read, until, settle, frames, scrollTo, phone, flat, openMore } from './harness.mjs';
import { render } from './render-audio.mjs';
import { CONNECTIONS } from '../js/data/connections.js';
import { JOURNEYS } from '../js/data/journeys.js';
import { cableRoad, journeyRoad } from '../js/ride-path.js';

const ready = (page) => until(page, () => window.__mreza.three.uniforms.uIntro.value === 1);
const hide = (page, hidden) => page.evaluate((hidden) => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
  document.dispatchEvent(new Event('visibilitychange'));
}, hidden);
const soundOn = async (page) => {
  await page.click('#sound');
  await until(page, () => window.__mreza.audio.running);
};
const levels = (page) => read(page, () => window.__mreza.audio.score.levels);
/** Wait this long on the clock of the sound. */
const listen = async (page, seconds) => {
  const end = await read(page, () => window.__mreza.audio.score.ctx.currentTime) + seconds;
  await until(page, `window.__mreza.audio.score.ctx.currentTime > ${end}`);
};
const spot = (page) => read(page, () => window.__mreza.three.neuronOnScreen());

export async function roadTests({ test }) {
  await test('stations lie apart along the road and the last one is at its end', async () => {
    const roads = [...JOURNEYS.map((_, j) => journeyRoad(j)), ...CONNECTIONS.map((_, k) => cableRoad(k, '#ffffff'))];
    assert.equal(roads.length, 20);
    for (const road of roads) {
      road.stops.forEach((s, i) => {
        if (i) assert.ok(s.u - road.stops[i - 1].u > 0.03, `${road.title}: ${s.name} at ${s.u.toFixed(2)} on top of ${road.stops[i - 1].name} at ${road.stops[i - 1].u.toFixed(2)}`);
        // The road passes the place of the station where the station says it does (corners are rounded).
        const along = road.points.map((p, k) => (k ? Math.hypot(...p.map((v, c) => v - road.points[k - 1][c])) : 0));
        let sum = 0, at = 0;
        while (at < along.length - 1 && (sum += along[at + 1]) < s.u * road.length - 1e-9) at++;
        const d = Math.hypot(...road.points[at].map((v, c) => v - s.point[c]));
        assert.ok(d < 0.8, `${road.title}: ${s.name} is ${d.toFixed(2)} from the road`);
      });
      // Only the short run past it is left beyond the destination.
      const left = (1 - road.stops.at(-1).u) * road.length;
      assert.ok(left < 0.7, `${road.title}: the road goes on for ${left.toFixed(2)} past the destination (${road.stops.at(-1).u.toFixed(2)})`);
    }
  });
}

export async function silenceTests({ open, test }) {
  await test('the sound of a charging storm and the wind of a ride end with a hidden tab', async () => {
    const { page, context } = await open();
    await ready(page);
    await soundOn(page);
    const at = await spot(page);
    await page.mouse.move(at.x, at.y); await page.mouse.down();
    await until(page, () => window.__mreza.audio.score.levels.charge > 0.04);
    await hide(page, true);
    await until(page, () => !window.__mreza.storm.charging && !window.__mreza.audio.running);
    await page.mouse.up();
    await hide(page, false);
    await until(page, () => window.__mreza.audio.running);
    await listen(page, 2);
    assert.ok((await levels(page)).charge < 0.002, `the charge still hums: ${(await levels(page)).charge}`);

    await scrollTo(page, 'journeys');
    await page.click('#journey-ride');
    await until(page, () => window.__mreza.audio.score.levels.wind > 0.03);
    await hide(page, true);
    await until(page, () => !window.__mreza.audio.running);
    await page.evaluate(() => window.__mreza.ride.leave()); // as when the graphics are lost in the background
    await hide(page, false);
    await until(page, () => window.__mreza.audio.running);
    await listen(page, 2);
    assert.ok((await levels(page)).wind < 0.002, `the wind still blows: ${(await levels(page)).wind}`);

    // A ride that goes on gets its wind back.
    await page.click('#journey-ride');
    await until(page, () => window.__mreza.audio.score.levels.wind > 0.03);
    await hide(page, true);
    await until(page, () => !window.__mreza.audio.running);
    await hide(page, false);
    await until(page, () => window.__mreza.audio.running && window.__mreza.audio.score.levels.wind > 0.03);
    await context.close();
  });

  await test('with the sound off no tones pile up, and quick clicking does not stack chords', async () => {
    const { page, context } = await open({}, flat);
    await soundOn(page);
    await scrollTo(page, 'waves');
    await until(page, () => window.__mreza.audio.score.part === 'waves');
    await listen(page, 0.5);
    const usual = await read(page, () => window.__mreza.audio.score.voices);
    for (let i = 0; i < 40; i++) await page.evaluate(() => document.getElementById('sound').click());
    await settle(page, 1500);
    const clicked = await read(page, () => ({ voices: window.__mreza.audio.score.voices, on: window.__mreza.audio.on }));
    assert.equal(clicked.on, true);
    assert.ok(clicked.voices <= usual + 12, `${usual} voices, ${clicked.voices} after 40 clicks`);
    await page.click('#sound');
    await settle(page, 1500);
    const off = await read(page, () => window.__mreza.audio.score.voices);
    await page.evaluate(() => {
      const radios = [...document.querySelectorAll('#waves input[type=radio]')];
      for (let i = 0; i < 60; i++) radios[i % radios.length].click();
      window.__mreza.timeline.select(3); window.__mreza.timeline.select(9);
    });
    const after = await read(page, () => window.__mreza.audio.score.voices);
    assert.ok(after <= off, `${off} voices waiting, ${after} after changing bands without sound`);
    await context.close();
  });
}

export async function tickTests({ open, test }) {
  await test('no tick when the tempo of a new part reaches the echo', async () => {
    const { page, context } = await open({}, flat);
    const parts = ['regions', 'journeys', 'synapse', 'chem', 'memory', 'grow', 'waves'];
    await render(page, 36, parts.map((part, i) => [4 + i * 5, 'section', part]), { keep: true });
    // The sharpest corner of the wave just after the waves begin.
    const corner = await page.evaluate(() => Math.max(...window.__rendered.map((d) => {
      let most = 0;
      for (let i = Math.round(34 * 44100); i < 34.4 * 44100; i++) most = Math.max(most, Math.abs(d[i] - 2 * d[i - 1] + d[i - 2]));
      return most;
    })));
    console.log(`      sharpest corner ${corner.toFixed(4)}`);
    assert.ok(corner < 0.025, `a tick: ${corner}`);
    await context.close();
  });
}

export async function mendedTests({ open, test }) {
  const { page, context } = await open();
  await ready(page);
  const played = () => read(page, () => window.__mreza.play.played);

  await test('keys are read by their place, so a Slovenian keyboard plays right; the text says Y–M', async () => {
    await openMore(page);
    await page.click('#play');
    await settle(page, 2500);
    // On QWERTZ the key between T and U says "z" and the lowest one on the left says "y".
    const press = (code, key) => page.evaluate(([code, key]) => window.dispatchEvent(new KeyboardEvent('keydown', { code, key })), [code, key]);
    await press('KeyY', 'z');
    await press('KeyZ', 'y');
    const notes = await played();
    assert.equal(notes.length, 2);
    const y = await page.evaluate((notes) => notes.map((i) => window.__mreza.three.project(...window.__mreza.three.positionOf(i)).y), notes);
    assert.ok(y[0] < y[1], `the key in the top row plays lower than the one in the bottom row: ${y}`);
    assert.match(await page.textContent('.play-head'), /Y–M/);
  });

  await test('the arrows set the volume while playing', async () => {
    await soundOn(page);
    const before = await read(page, () => window.__mreza.audio.volume);
    await page.focus('#volume');
    await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft');
    assert.ok(await read(page, () => window.__mreza.audio.volume) < before);
    await page.click('#sound');
    await page.click('#play-close');
  });

  await test('playing gives back the view and the place of the page', async () => {
    await page.evaluate(() => window.scrollTo({ top: 60, behavior: 'instant' }));
    const look = () => read(page, () => ({ scrollY: window.scrollY, view: [window.__mreza.three.view.yaw, window.__mreza.three.view.pitch, window.__mreza.three.view.dist] }));
    const before = await page.evaluate(() => {
      const v = window.__mreza.three.view, s = { scrollY: window.scrollY, view: [v.yaw, v.pitch, v.dist] };
      document.getElementById('play').click();
      return s;
    });
    for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Escape');
    const after = await look();
    assert.equal(after.scrollY, before.scrollY);
    after.view.forEach((v, i) => assert.ok(Math.abs(v - before.view[i]) < 0.05, `view ${before.view} → ${after.view}`));
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  });

  await test('after a storm from the button, the first click in the atlas counts', async () => {
    const b = await page.locator('#storm').boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await until(page, () => window.__mreza.stormState.charge > 0.2);
    await page.mouse.up();
    await until(page, () => window.__mreza.stormState.since < 0);
    await scrollTo(page, 'regions');
    await settle(page);
    const at = await page.evaluate(() => {
      const t = window.__mreza.three;
      for (const a of t.anchors) {
        const p = t.project(...a);
        const e = document.elementFromPoint(p.x, p.y);
        if (e && e.closest('#regions') && !e.closest('button, a, input, label, .panel, .atlas-panel') && t.pickStructure(p.x, p.y) >= 0) return { x: p.x, y: p.y };
      }
      return null;
    });
    await page.mouse.click(at.x, at.y);
    assert.ok(await read(page, () => window.__mreza.atlas.current) >= 0, 'the first click was swallowed');
    await page.evaluate(() => window.__mreza.atlas.select(-1));
    await scrollTo(page, 'brain');
    await settle(page);
  });

  await test('Escape while holding the brain: no storm and no wave on release', async () => {
    const at = await spot(page);
    const waves = await read(page, () => window.__mreza.three.stats.waves);
    await page.evaluate(() => { document.getElementById('signal-status').textContent = ''; });
    await page.mouse.move(at.x, at.y); await page.mouse.down();
    await until(page, () => window.__mreza.storm.charging);
    await page.keyboard.press('Escape');
    const before = await read(page, () => window.__mreza.three.stats.lastStart);
    await page.mouse.up();
    await frames(page, 2);
    assert.equal(await page.textContent('#signal-status'), '');
    assert.equal(await read(page, () => window.__mreza.three.stats.lastStart), before, `a wave started (${waves} before)`);
  });

  await test('lightning fades where the brain is no longer the picture', async () => {
    await page.focus('#storm');
    await page.keyboard.down('Space');
    await until(page, () => window.__mreza.stormState.charge > 0.9);
    await page.keyboard.up('Space');
    await until(page, () => window.__mreza.three.stormShown > 0.9);
    await page.evaluate(() => {
      window.__mreza.stormState.since = 0.3;
      window.scrollTo({ top: document.getElementById('synapse').offsetTop + innerHeight, behavior: 'instant' });
    });
    await until(page, () => window.__mreza.state.section === 'synapse');
    await page.evaluate(() => { window.__mreza.stormState.since = 0.3; });
    await frames(page, 2);
    await settle(page, 2500);
    await page.evaluate(() => { window.__mreza.stormState.since = 0.3; });
    await frames(page, 2);
    assert.ok(await read(page, () => window.__mreza.three.stormShown) < 0.05, 'bolts over the synapse');
    await page.evaluate(() => { window.__mreza.stormState.since = -1; });
    await scrollTo(page, 'brain');
  });

  await test('the ride has its own sound button, keeps Tab inside and its names off the big title', async () => {
    await settle(page);
    await scrollTo(page, 'journeys');
    await page.click('#journey-ride');
    assert.equal(await page.isVisible('#ride-sound'), true);
    const was = await read(page, () => window.__mreza.audio.on);
    await page.click('#ride-sound');
    assert.equal(await read(page, () => window.__mreza.audio.on), !was);
    await until(page, `document.getElementById('ride-sound').getAttribute('aria-pressed') === '${!was}'`);
    await page.click('#ride-sound');
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press('Tab');
      assert.ok(await page.evaluate(() => !document.activeElement.classList.contains('skip')), 'Tab reached the hidden skip link');
    }
    // Along the whole road no name of a station lies over the big one.
    const worst = await page.evaluate(() => {
      const m = window.__mreza;
      m.hold(true);
      let worst = 0;
      for (let i = 0; i < 900 && !m.ride.arrived; i++) {
        m.film(1 / 30);
        const big = document.querySelector('.ride-middle').getBoundingClientRect();
        for (const n of document.querySelectorAll('.ride-name.on')) {
          const r = n.getBoundingClientRect();
          worst = Math.max(worst, Math.min(r.bottom, big.bottom) - Math.max(r.top, big.top));
        }
      }
      m.hold(false);
      return worst;
    });
    assert.ok(worst <= 0, `a name covers the title by ${worst} px`);
    await page.evaluate(() => window.__mreza.ride.leave());
  });

  await test('a journey that was playing plays on after the ride', async () => {
    await scrollTo(page, 'journeys');
    // Clicked from inside: while a journey plays, a slow machine never finds the buttons at rest.
    const press = (id) => page.evaluate((id) => document.getElementById(id).click(), id);
    await press('journey-play');
    assert.equal(await read(page, () => window.__mreza.journeys.playing), true);
    await press('journey-ride');
    assert.equal(await read(page, () => window.__mreza.journeys.playing), false);
    await press('ride-leave');
    assert.equal(await read(page, () => window.__mreza.journeys.playing), true);
    await press('journey-play');
  });
  await context.close();

  await test('390 px: the storm says it is invented; a swipe from its buttons scrolls the page', async () => {
    const { page, context } = await open(phone);
    await ready(page);
    const cdp = await context.newCDPSession(page);
    const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y }] });
    for (const id of ['#play', '#storm']) {
      if (id === '#play') await openMore(page);
      const b = await page.locator(id).boundingBox();
      const x = b.x + b.width / 2, y = b.y + b.height / 2;
      await touch('touchStart', x, y);
      for (let k = 1; k <= 10; k++) await touch('touchMove', x, y - k * 30);
      await touch('touchEnd');
      await until(page, () => window.scrollY > 80);
      assert.equal(await read(page, () => window.__mreza.stormState.flashes), 0, 'a swipe broke a storm');
      assert.equal(await read(page, () => window.__mreza.state.play), false);
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      await settle(page, 1500);
    }
    await page.locator('#storm').focus();
    await page.keyboard.down('Space');
    await until(page, () => window.__mreza.stormState.charge > 0.3);
    await settle(page, 700);
    const label = await page.evaluate(() => [...document.querySelectorAll('.fiction')].filter((e) => {
      const r = e.getBoundingClientRect(), s = getComputedStyle(e);
      return /2191/.test(e.textContent) && /Nevihta|Predstava/.test(e.textContent) && r.width > 0 && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth && s.visibility === 'visible';
    }).length);
    assert.ok(label > 0, 'no label on the storm');
    await page.keyboard.up('Space');
    await context.close();
  });
}

/**
 * Film a ride with a fixed clock (at top speed unless `at` says otherwise), from the first metre to the spiral at its end, and
 * measure every picture: flashes (pairs of opposite changes of lightness of at least 0.1) per tile of
 * a 4 × 4 grid, the most within one second, and the largest jump of the whole screen between two pictures.
 */
export const filmRoad = (page, kind, index, { fps = 30, at: pace } = {}) => page.evaluate(async ([kind, index, fps, pace]) => {
  const m = window.__mreza;
  const paths = await import('/js/ride-path.js');
  m.hold(true);
  const storm = kind === 'storm';
  if (storm) {
    Object.assign(m.stormState, { strength: 1, start: index, since: 0 });
    m.stormState.flashes++;
  } else {
    m.ride.start(kind === 'journey' ? paths.journeyRoad(index) : paths.cableRoad(index, '#3ee6ff'), null);
    const speed = document.getElementById('ride-speed');
    speed.value = pace || speed.max;
  }
  const source = document.getElementById('scene');
  const small = document.createElement('canvas');
  small.width = 40; small.height = 24;
  const g = small.getContext('2d', { willReadFrequently: true });
  const tiles = Array.from({ length: 16 }, () => ({ anchor: null, way: 0, turns: [] }));
  const where = [];
  let jump = 0, jumpAt = 0, before = null, after = 0, brightest = 0, white = 0, frame = 0;
  for (; storm ? frame < 5 * fps : after < 1.5 && frame < 3000 && m.state.ride; frame++) {
    m.film(1 / fps);
    where.push(+(storm ? frame / fps : m.ride.at).toFixed(3));
    if (!storm && m.ride.arrived) after += 1 / fps;
    g.drawImage(source, 0, 0, 40, 24);
    const d = g.getImageData(0, 0, 40, 24).data;
    const light = new Array(16).fill(0);
    let all = 0;
    for (let y = 0; y < 24; y++) {
      for (let x = 0; x < 40; x++) {
        const i = (y * 40 + x) * 4;
        const v = (d[i] * 0.21 + d[i + 1] * 0.72 + d[i + 2] * 0.07) / 255;
        light[Math.floor(y / 6) * 4 + Math.floor(x / 10)] += v / 60;
        all += v / 960;
      }
    }
    brightest = Math.max(brightest, all);
    let blank = 0;
    for (let i = 0; i < d.length; i += 4) blank += (d[i] * 0.21 + d[i + 1] * 0.72 + d[i + 2] * 0.07) / 255 > 0.9;
    white = Math.max(white, blank / 960);
    if (before !== null && Math.abs(all - before) > jump) { jump = Math.abs(all - before); jumpAt = where.at(-1); }
    before = all;
    tiles.forEach((tile, k) => {
      const v = light[k];
      if (tile.anchor === null) { tile.anchor = v; return; }
      // Follow the lightness to its turning points; a change of 0.1 the other way is a transition.
      if (tile.way >= 0 && v > tile.anchor && tile.way === 1) tile.anchor = v;
      else if (tile.way === -1 && v < tile.anchor) tile.anchor = v;
      else if (tile.way <= 0 && v - tile.anchor >= 0.1) { tile.way = 1; tile.anchor = v; tile.turns.push(frame / fps); }
      else if (tile.way >= 0 && tile.anchor - v >= 0.1) { tile.way = -1; tile.anchor = v; tile.turns.push(frame / fps); }
    });
  }
  const title = storm ? 'storm' : m.ride.road.title, arrived = storm || m.ride.arrived;
  if (storm) m.stormState.since = -1; else m.ride.leave();
  m.hold(false);
  let flashes = 0, changes = 0, worst = '';
  tiles.forEach(({ turns }, k) => {
    turns.forEach((t, i) => {
      let n = 0;
      while (turns[i + n] < t + 1) n++;
      changes = Math.max(changes, n);
      if (Math.ceil(n / 2) > flashes) {
        flashes = Math.ceil(n / 2);
        worst = `tile ${k}, along the road at ${turns.slice(i, i + n).map((t) => where[Math.round(t * fps)]).join(' ')}`;
      }
    });
  });
  return { title, flashes, changes, worst, jump: +jump.toFixed(3), jumpAt: +jumpAt.toFixed(3), brightest: +brightest.toFixed(2), white: +white.toFixed(3), frames: frame, arrived };
}, [kind, index, fps, pace]);

export async function flashTests({ open, test }) {
  const desktop = { viewport: { width: 400, height: 250 } };
  // The loop of the first journey is the hardest stretch: there also at the speeds below the top.
  for (const [name, options, roads, speeds] of [
    ['every journey', desktop, JOURNEYS.map((_, j) => ['journey', j]), [100, 200]],
    ['every cable', desktop, CONNECTIONS.map((_, k) => ['cable', k]), []],
    ['the journeys on a phone', { ...phone, viewport: { width: 195, height: 422 } }, JOURNEYS.map((_, j) => ['journey', j]), [100, 200]],
  ]) {
    await test(`at top speed no more than two flashes a second and no jump: ${name}`, async () => {
      const { page, context } = await open(options);
      await ready(page);
      const found = [];
      for (const [kind, i] of roads) found.push(await filmRoad(page, kind, i));
      for (const at of speeds) found.push(await filmRoad(page, 'journey', 0, { at }));
      const most = Math.max(...found.map((r) => r.flashes)), jump = Math.max(...found.map((r) => r.jump));
      console.log(`      ${found.length} roads, ${found.reduce((a, r) => a + r.frames, 0)} pictures: at most ${most} flashes a second, largest jump ${jump.toFixed(3)}, brightest picture ${Math.max(...found.map((r) => r.brightest))}`);
      for (const r of found) {
        assert.ok(r.arrived, `${r.title} did not arrive`);
        assert.ok(r.flashes <= 2, `${r.title}: ${r.flashes} flashes in a second (${r.worst})`);
        assert.ok(r.jump < 0.06, `${r.title}: the screen jumps by ${r.jump} at ${r.jumpAt}`);
      }
      await context.close();
    });
  }
}

export async function lightningTests({ open, test }) {
  for (const [name, options] of [['desktop', {}], ['phone', phone]]) {
    await test(`the storm: one flash, no white screen, thick bolts (${name})`, async () => {
      const { page, context } = await open(options);
      await ready(page);
      await settle(page, 2500);
      for (const start of [3, 90]) {
        const r = await filmRoad(page, 'storm', start);
        console.log(`      ${name}, from neuron ${start}: at most ${r.changes} changes of lightness in a second, largest jump ${r.jump}, brightest ${r.brightest}, near-white ${(r.white * 100).toFixed(1)} %`);
        // A flash is a pair of opposite changes (WCAG): three changes are one flash, four are two.
        assert.ok(Math.floor(r.changes / 2) <= 1, `${r.changes} changes in a second (${r.worst})`);
        assert.ok(r.jump < 0.08, `the screen jumps by ${r.jump}`);
        assert.ok(r.white < 0.08, `a white screen: ${r.white}`);
      }
      await context.close();
    });
  }
}
