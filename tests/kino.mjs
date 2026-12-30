// "Kino": the whole show on a clock run by hand, every way of stopping it at many moments, and the
// promise that the visitor's page is afterwards exactly as it was.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { read, until, settle, frames, phone, flat, openMore, shots } from './harness.mjs';
import { STOPS } from '../js/data/kino.js';

const starts = STOPS.reduce((list, s) => [...list, list.at(-1) + s.s], [0]);
const LENGTH = starts.at(-1);
const small = { viewport: { width: 900, height: 620 } };

const ready = (page) => until(page, () => window.__mreza.three.uniforms.uIntro.value === 1);
const running = (page) => read(page, () => window.__mreza.state.kino);
const rendered = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
/** Run the show by hand to a moment, letting the browser look around once a second. */
const to = async (page, t, dt = 0.25) => {
  for (;;) {
    const left = t - await read(page, () => window.__mreza.kino.at);
    if (left < dt / 2 || !await running(page)) return;
    await page.evaluate(([s, dt]) => window.__mreza.advance(s, dt), [Math.min(1, left), dt]);
    await rendered(page);
  }
};
const hold = (page, on = true) => page.evaluate((on) => window.__mreza.hold(on), on);
const begin = async (page) => {
  await page.evaluate(() => window.__mreza.hold(true));
  await openMore(page);
  await page.click('#go-kino');
  assert.equal(await running(page), true);
};
const picture = async (page, name) => {
  await mkdir(shots, { recursive: true });
  await page.screenshot({ path: join(shots, `${name}.png`), timeout: 120000 });
};

/** Everything the visitor has made or chosen. */
const theirs = async (page) => JSON.parse(await read(page, () => {
  const m = window.__mreza, v = m.three.view, a = m.atlasState;
  return JSON.stringify({
    view: [v.yaw, v.pitch, v.dist, v.target, v.focus, v.region],
    atlas: [a.selected, a.peel, a.cablePick, a.cableFocus, [...a.cables]],
    depth: document.getElementById('depth').value, card: document.getElementById('card').textContent,
    mode: [m.state.mode, m.state.tempo],
    memory: [m.memory.selected, document.getElementById('trail').textContent],
    garden: [m.grow.neurons, m.grow.connections, m.grow.links, document.getElementById('grow-count').textContent],
    night: m.night.minute, era: m.timeline.current,
    synapse: [m.sim.strength, m.sim.fires, document.getElementById('strength').value],
    journey: [m.journeys.current, m.journeys.step, m.journeys.playing],
    status: document.getElementById('signal-status').textContent,
    sound: m.audio.on,
    found: m.mystery.found,
    stored: Object.keys(localStorage).sort().filter((k) => k !== 'mreza-film' && k !== 'mreza-volume').map((k) => [k, localStorage.getItem(k)]),
  });
}));

/** A visitor who has done a bit of everything. */
const visit = async (page) => {
  await ready(page);
  // The garden sows itself the first time it is seen: the visitor has seen it.
  await page.evaluate(() => document.getElementById('grow').scrollIntoView({ behavior: 'instant' }));
  await until(page, () => window.__mreza.grow.neurons >= 6);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.evaluate(() => {
    const m = window.__mreza;
    localStorage.setItem('mreza-mind', '{"v":1,"seed":7,"date":"2026-12-29","results":{"odziv":{"ms":300}}}');
    const set = (id, value) => { const n = document.getElementById(id); n.value = value; n.dispatchEvent(new Event('input', { bubbles: true })); };
    set('depth', 40);
    set('strength', 30);
    m.night.set(200);
    m.timeline.select(4);
    m.memory.choose(3);
    document.getElementById('plant').click();
    m.journeys.choose(4);
    m.journeys.go(2, false);
    m.mystery.find('d1');
  });
  await page.evaluate(() => new Promise((r) => setTimeout(r, 300)));
};

const light = async (page) => {
  const shot = (await page.screenshot({ timeout: 120000 })).toString('base64');
  return page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const c = document.createElement('canvas');
    c.width = 144; c.height = 90;
    const g = c.getContext('2d');
    g.drawImage(image, 0, 0, 144, 90);
    const d = g.getImageData(0, 0, 144, 90).data;
    let sum = 0, white = 0;
    for (let i = 0; i < d.length; i += 4) {
      const v = (d[i] * 0.21 + d[i + 1] * 0.72 + d[i + 2] * 0.07) / 255;
      sum += v; white += v > 0.9;
    }
    return { mean: sum / (144 * 90), white: white / (144 * 90) };
  }, shot);
};

export async function kinoShow({ open, test }) {
  for (const [label, options] of [['desktop', {}], ['phone', phone]]) {
    await test(`the whole show on a hand-run clock (${label}): every stop, its sentence, its effect, no white screen, then the beginning`, async () => {
      const { page, context } = await open(options);
      await visit(page);
      await hold(page);
      const before = await theirs(page);
      const count = () => read(page, () => ({ flashes: window.__mreza.stormState.flashes, waves: window.__mreza.three.stats.waves }));
      const first = await count();
      await begin(page);
      assert.equal(await read(page, () => window.__mreza.audio.on), true, 'the score does not follow');
      let rode = false;
      for (const [i, stop] of STOPS.entries()) {
        await to(page, starts[i] + stop.s * 0.75);
        await settle(page, 1300);
        assert.equal(await read(page, () => window.__mreza.kino.scene), stop.id);
        assert.equal(await page.textContent('.kino-line'), stop.text);
        assert.ok((await page.textContent('.kino-mark')).includes(stop.source ? 'Resnično' : 'Zgodba 2191'), stop.id);
        if (stop.source) assert.ok((await page.textContent('.kino-mark')).endsWith(`vir ${stop.source}`), stop.id);
        const shown = await page.evaluate(() => [...document.querySelectorAll('header button, .rail a, main button, main h2, main h3, main p')]
          .filter((n) => n.checkVisibility({ visibilityProperty: true })).map((n) => n.id || n.textContent.slice(0, 30)));
        assert.deepEqual(shown, [], `${stop.id}: the interface shows`);
        await picture(page, `kino-${label}-${String(i + 1).padStart(2, '0')}-${stop.id}`);
        const lit = await light(page);
        assert.ok(lit.mean < 0.6 && lit.white < 0.08, `${stop.id}: a white screen ${JSON.stringify(lit)}`);
        if (stop.id === 'journeys') rode = await read(page, () => window.__mreza.state.ride);
        if (stop.id === 'regions') assert.ok(await read(page, () => window.__mreza.atlasState.peel > 0.5));
        if (stop.id === 'memory') assert.ok(await read(page, () => window.__mreza.memory.selected >= 0));
        if (stop.id === 'grow') assert.ok(await read(page, () => window.__mreza.grow.neurons >= 8));
      }
      assert.ok(rode, 'no ride along the smell');
      const after = await count();
      assert.equal(after.flashes - first.flashes, 1, 'the storm breaks once');
      assert.ok(after.waves > first.waves);
      // To just before the end, then one step over it: no page time may pass after the show.
      await to(page, LENGTH - 0.3, 0.1);
      await page.evaluate(() => window.__mreza.advance(0.4, 0.2));
      assert.equal(await running(page), false);
      assert.equal(await page.isVisible('#kino-end'), true);
      assert.equal(await read(page, () => window.scrollY), 0);
      assert.ok((await page.textContent('#kino-end')).includes('Konec predstave.'));
      await picture(page, `kino-${label}-end-card`);
      assert.deepEqual(await theirs(page), before);
      await page.click('#kino-end button:has-text("Raziskuj sam")');
      assert.equal(await page.isVisible('#kino-end'), false);
      await context.close();
    });
  }
}

export async function kinoStops({ open, test }) {
  await test('every way of stopping it, at moments all through the show, leaves the page exactly as it was', async () => {
    const { page, context } = await open(small);
    await visit(page);
    const ways = {
      Escape: () => page.keyboard.press('Escape'),
      Space: () => page.keyboard.press('Space'),
      'a letter': () => page.keyboard.press('q'),
      Tab: () => page.keyboard.press('Tab'),
      Enter: () => page.keyboard.press('Enter'),
      'an arrow': () => page.keyboard.press('ArrowDown'),
      'a click': () => page.mouse.click(200, 300),
      'the button': () => page.click('#kino-stop'),
      'the wheel': () => page.mouse.wheel(0, 120),
      'a scroll bar': () => page.evaluate(() => window.scrollBy({ top: -200 - (scrollY < 300 ? -600 : 0), behavior: 'instant' })),
    };
    const moments = [1, 14, 27, 40, 52, 63, 76, 89, 98, 109];
    let i = 0;
    for (const [name, way] of Object.entries(ways)) {
      const t = moments[i++];
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      await frames(page);
      await hold(page);
      const before = await theirs(page);
      await begin(page);
      await to(page, t);
      await way();
      await until(page, () => !window.__mreza.state.kino);
      await frames(page);
      assert.deepEqual(await theirs(page), before, `${name} at ${t} s`);
      assert.equal(await read(page, () => window.__mreza.state.ride), false, name);
      assert.equal(await read(page, () => document.body.classList.contains('kino-on')), false, name);
      await until(page, () => document.getElementById('kino').hidden);
      assert.equal(await page.isVisible('header'), true);
      // Full control: the page scrolls and answers again.
      await page.evaluate(() => window.__mreza.hold(false));
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      await frames(page);
      await page.keyboard.press('Escape');
    }
    await context.close();
  });

  await test('the press that stops it does nothing else; the visitor stays where the show was', async () => {
    const { page, context } = await open(small);
    await ready(page);
    await begin(page);
    await to(page, starts[5] + 6);
    const waves = await read(page, () => window.__mreza.three.stats.waves);
    await page.mouse.click(450, 310);
    assert.equal(await running(page), false);
    await settle(page, 1000);
    assert.equal(await read(page, () => window.__mreza.memory.selected), -1);
    assert.equal(await read(page, () => window.__mreza.three.stats.waves), waves);
    assert.ok(await read(page, () => { const r = document.getElementById('memory').getBoundingClientRect(); return r.top < innerHeight / 2 && r.bottom > innerHeight / 2; }));
    await context.close();
  });

  await test('a finger stops it at once, at three moments, on a phone', async () => {
    const { page, context } = await open(phone);
    await visit(page);
    const cdp = await context.newCDPSession(page);
    const touch = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: y === undefined ? [] : [{ x: 190, y }] });
    for (const [t, swipe] of [[3, false], [40, true], [80, false]]) {
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      await frames(page);
      await hold(page);
      const before = await theirs(page);
      await begin(page);
      await to(page, t);
      if (swipe) {
        await touch('touchStart', 500);
        for (let y = 470; y > 300; y -= 40) await touch('touchMove', y);
        await touch('touchEnd');
      } else await page.touchscreen.tap(190, 400);
      await until(page, () => !window.__mreza.state.kino);
      await until(page, () => document.getElementById('kino').hidden);
      assert.deepEqual(await theirs(page), before, `touch at ${t} s`);
      assert.equal(await page.isVisible('#kino-end'), false);
    }
    await context.close();
  });

  await test('the screen is kept awake where the browser can, a refusal changes nothing; full screen is offered', async () => {
    const lock = `window.__locks = [];
      Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => { window.__locks.push('on'); return { release: async () => window.__locks.push('off') }; } } });`;
    const { page, context } = await open(small, { init: lock });
    await ready(page);
    await begin(page);
    await until(page, () => window.__locks.length === 1);
    assert.equal(await page.isVisible('#kino-full'), true);
    await page.click('#kino-full');
    assert.equal(await running(page), true, 'asking for the full screen stopped the show');
    await page.keyboard.press('f');
    assert.equal(await running(page), true);
    await page.keyboard.press('Escape');
    await until(page, () => window.__locks.join() === 'on,off');
    await context.close();
    const refused = await open(small, { init: `Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: () => Promise.reject(new Error('no')) } });` });
    await ready(refused.page);
    await begin(refused.page);
    await to(refused.page, 3);
    assert.equal(await running(refused.page), true);
    await refused.context.close();
  });

  await test('reduced motion: still scenes, no drifting camera, the page jumps only between them', async () => {
    const { page, context } = await open({ ...small, reducedMotion: 'reduce' });
    await page.waitForSelector('html.ready');
    await begin(page);
    const at = () => read(page, () => [window.scrollY, window.__mreza.three.view.yaw, window.__mreza.three.view.dist, window.__mreza.atlasState.peel]);
    for (const [i, stop] of STOPS.entries()) {
      if (stop.id === 'journeys' || stop.id === 'night') continue;
      await to(page, starts[i] + 4);
      const a = await at();
      await to(page, starts[i] + stop.s - 1);
      const b = await at();
      assert.deepEqual(b.slice(0, 3), a.slice(0, 3), `${stop.id} moved`);
    }
    await to(page, starts[2] + 0.1, 0.05);
    await page.evaluate(() => window.__mreza.kino.stop());
    await context.close();
  });

  await test('without WebGL there is no Kino, and nothing breaks', async () => {
    const { page, context } = await open({}, flat);
    await openMore(page);
    assert.equal(await page.isVisible('#go-kino'), false);
    assert.equal(await page.isVisible('#go-mind'), true);
    assert.equal(await read(page, () => window.__mreza.kino.start()), false);
    await context.close();
  });
}
