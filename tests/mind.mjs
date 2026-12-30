// "Tvoj um" in the browser: the three tests with every kind of input, the brain that grows, the saved
// picture and what is remembered. The page is 2D here, so most of it runs without the 3D scene.
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { read, until, frames, settle, phone, flat, openMore, shots } from './harness.mjs';
import { TESTS, MIND } from '../js/data/mind.js';
import { median } from '../js/mind-score.js';

const results = (ms, n, diff) => ({ odziv: { ms }, spomin: { n }, stroop: { diff, errors: 1 } });
const FAST = results(215, 8, 15), MIDDLE = results(340, 5, 120), SLOW = results(520, 3, 330);
const stored = (r, extra = '') => ({ init: `${extra} try { if (!sessionStorage.getItem('set')) { localStorage.setItem('mreza-mind', ${JSON.stringify(JSON.stringify({ v: 1, seed: 4321, date: '2026-12-29', results: r }))}); sessionStorage.setItem('set', '1'); } } catch {}` });
const noGL = `(${flat.init.toString()})();`;
const kept = (page) => read(page, () => JSON.parse(localStorage.getItem('mreza-mind'))?.results ?? {});
const toMind = (page) => page.evaluate(() => document.getElementById('mind').scrollIntoView({ behavior: 'instant' }));
const run = (page, expr) => page.evaluate(`window.__mreza.mind.run.${expr}`);
const phase = (page, value) => page.waitForFunction((v) => window.__mreza.mind.run?.phase === v, value, { polling: 'raf' });
const picture = async (page, name) => {
  await mkdir(shots, { recursive: true });
  await page.screenshot({ path: join(shots, `${name}.png`) });
};
const start = async (page, id) => {
  await toMind(page);
  await page.click(`#mind-start-${id}`);
  await page.click('#lab-go');
};
const hide = (page, hidden) => page.evaluate((hidden) => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
  document.dispatchEvent(new Event('visibilitychange'));
}, hidden);

/** Play Stroop from inside the page: congruent words are answered faster than the others. */
const playStroop = (page, { quick = 300, slow = 500, wrong = false } = {}) => page.evaluate(([quick, slow, wrong]) => new Promise((done) => {
  let seen = -1;
  const loop = () => {
    const run = window.__mreza.mind.run;
    if (!run) return done();
    if (run.phase === 'show' && run.at !== seen) {
      seen = run.at;
      const card = run.card;
      const ink = wrong ? (card.ink + 1) % 4 : card.ink;
      setTimeout(() => document.querySelectorAll('.stroop-answer')[ink].dispatchEvent(new PointerEvent('pointerdown', { button: 0, bubbles: true, cancelable: true })), card.word === card.ink ? quick : slow);
    }
    requestAnimationFrame(loop);
  };
  loop();
}), [quick, slow, wrong]);

/** The span test: repeat the sequence, wrongly once the length passes `upto`. */
const playSpan = async (page, upto, press) => {
  for (;;) {
    await page.waitForFunction(() => !window.__mreza.mind.run || window.__mreza.mind.run.phase === 'turn', null, { polling: 100 });
    if (await read(page, () => !window.__mreza.mind.run)) return;
    const seq = await run(page, 'sequence');
    const answer = seq.length <= upto ? seq : [(seq[0] + 1) % 9];
    for (const i of answer) await press(i);
    await page.waitForFunction(() => !window.__mreza.mind.run || window.__mreza.mind.run.phase !== 'turn', null, { polling: 100 });
    await page.waitForFunction(() => !window.__mreza.mind.run || window.__mreza.mind.run.phase !== 'between', null, { polling: 100 });
  }
};

export async function mindTests({ open, test }) {
  await test('reaction by keyboard: early and slow presses are repeated, the time is frame to key, the median is kept', async () => {
    const { page, context } = await open({}, flat);
    await start(page, 'odziv');
    await page.keyboard.press('Space');
    assert.equal(await page.textContent('.rx-word'), TESTS.odziv.early);
    assert.equal((await run(page, 'times')).length, 0);
    await page.evaluate(() => {
      window.__stamps = [];
      document.getElementById('lab').addEventListener('keydown', (e) => window.__stamps.push(e.timeStamp - window.__mreza.mind.run.from), true);
    });
    await phase(page, 'lit');
    await picture(page, 'mind-reaction-desktop');
    await page.waitForTimeout(1100);
    await page.keyboard.press('Enter');
    assert.equal(await page.textContent('.rx-word'), TESTS.odziv.slow);
    assert.equal((await run(page, 'times')).length, 0);
    const taken = [];
    for (let i = 0; i < 5; i++) {
      await phase(page, 'lit');
      await page.waitForTimeout(160 + i * 40);
      await page.evaluate(() => { window.__stamps = []; });
      await page.keyboard.press('Space');
      const [measured] = await read(page, () => window.__stamps);
      assert.ok(measured >= 150 && measured < 1000, `${measured} ms`);
      taken.push(Math.round(measured));
      if (i < 4) assert.deepEqual(await run(page, 'times'), taken);
    }
    await page.waitForSelector('.lab-body[data-view="result"]');
    assert.equal((await kept(page)).odziv.ms, Math.round(median(taken)));
    assert.ok((await page.textContent('.lab-card')).includes(TESTS.odziv.never));
    await settle(page, 4000);
    await picture(page, 'mind-reaction-result');
    await page.click('#lab-next');
    assert.equal(await page.textContent('#lab-title'), TESTS.spomin.name);
    await context.close();
  });

  await test('reaction by mouse and by touch; the wait is random and between 1.5 and 4 s', async () => {
    for (const [options, press] of [
      [{}, (page) => page.click('#rx-pad')],
      [phone, (page) => page.tap('#rx-pad')],
    ]) {
      const { page, context } = await open(options, flat);
      await start(page, 'odziv');
      const t0 = Date.now();
      await phase(page, 'lit');
      const waited = Date.now() - t0;
      assert.ok(waited > 1200 && waited < 5500, `${waited} ms`);
      await page.waitForTimeout(150);
      await press(page);
      assert.equal((await run(page, 'times')).length, 1);
      if (options === phone) await picture(page, 'mind-reaction-phone');
      await page.click('#lab-abort');
      assert.equal(await page.isVisible('#lab'), false);
      assert.deepEqual(await kept(page), {});
      await context.close();
    }
  });

  await test('span by mouse and keys: two tries a length, the longest repeated one is the result', async () => {
    const { page, context } = await open({}, flat);
    await start(page, 'spomin');
    await page.waitForSelector('.spot.lit', { state: 'attached' });
    await picture(page, 'mind-span-desktop');
    let keys = false;
    await playSpan(page, 4, async (i) => {
      keys = !keys;
      if (keys) await page.keyboard.press(String(i + 1));
      else await page.locator('.spot').nth(i).click();
    });
    await page.waitForSelector('.lab-body[data-view="result"]');
    assert.equal((await kept(page)).spomin.n, 4);
    assert.ok((await page.textContent('.lab-card')).includes(TESTS.spomin.words.manj));
    await context.close();
  });

  await test('span by touch on a phone: nine regions of 44 px that do not overlap; no result when both first tries fail', async () => {
    const { page, context } = await open(phone, flat);
    await start(page, 'spomin');
    const boxes = await page.$$eval('.spot', (spots) => spots.map((s) => s.getBoundingClientRect().toJSON()));
    assert.equal(boxes.length, 9);
    for (const [i, a] of boxes.entries()) {
      assert.ok(a.width >= 44 && a.height >= 44 && a.left >= 0 && a.right <= 390 && a.bottom <= 844, JSON.stringify(a));
      for (const b of boxes.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > a.width + 4, 'two regions overlap');
    }
    await phase(page, 'turn');
    const seq = await run(page, 'sequence');
    await page.locator('.spot').nth(seq[0]).tap();
    await picture(page, 'mind-span-phone');
    await page.locator('.spot').nth(seq[1]).tap();
    await phase(page, 'show');
    await playSpan(page, 0, (i) => page.locator('.spot').nth(i).tap());
    // The first try was right, so length 2 counts.
    assert.equal((await kept(page)).spomin.n, 2);
    await page.click('#lab-again');
    await page.click('#lab-go');
    await playSpan(page, 0, (i) => page.locator('.spot').nth(i).tap());
    assert.ok((await page.textContent('.lab-card')).includes(TESTS.spomin.words.brez));
    assert.equal((await kept(page)).spomin.n, 2, 'an empty round overwrote the result');
    await context.close();
  });

  await test('stroop: practice with feedback, 24 words, the difference of the medians; all wrong gives none', async () => {
    const { page, context } = await open({}, flat);
    await start(page, 'stroop');
    await phase(page, 'show');
    await picture(page, 'mind-stroop-desktop');
    const card = await run(page, 'card');
    await page.keyboard.press(String((card.ink + 1) % 4 + 1));
    assert.equal(await page.textContent('.stroop-feedback'), TESTS.stroop.wrong);
    await phase(page, 'show');
    await page.keyboard.press(String((await run(page, 'card')).ink + 1));
    assert.equal(await page.textContent('.stroop-feedback'), TESTS.stroop.right);
    await playStroop(page, { quick: 300, slow: 520 });
    const { stroop } = await kept(page);
    assert.ok(stroop.diff > 140 && stroop.diff < 320, JSON.stringify(stroop));
    assert.equal(stroop.errors, 0);
    assert.equal(stroop.shapes, false);
    await page.click('#lab-again');
    await page.click('#lab-go');
    await playStroop(page, { quick: 220, slow: 220, wrong: true });
    assert.ok((await page.textContent('.lab-card')).includes(TESTS.stroop.few));
    assert.ok((await page.textContent('.lab-card')).includes(TESTS.stroop.errors(24)));
    assert.equal((await kept(page)).stroop.diff, stroop.diff);
    await context.close();
  });

  await test('stroop with shapes on a phone: the outline belongs to the ink, shape and name on every button', async () => {
    const { page, context } = await open(phone, flat);
    await toMind(page);
    await page.click('#mind-start-stroop');
    await page.check('#lab-shapes');
    await page.click('#lab-go');
    await phase(page, 'show');
    const card = await run(page, 'card');
    const outline = await page.$eval('.stroop-shape > *', (n) => n.tagName);
    assert.equal(outline, ['circle', 'rect', 'polygon', 'polygon'][card.ink]);
    assert.deepEqual(await page.$$eval('.stroop-answer', (b) => b.map((x) => x.textContent)), [' rdeča1', ' modra2', ' zelena3', ' rumena4']);
    assert.deepEqual(await page.$$eval('.stroop-answer .stroop-icon > *', (n) => n.map((x) => x.tagName)), ['circle', 'rect', 'polygon', 'polygon']);
    await picture(page, 'mind-stroop-phone');
    await page.locator('.stroop-answer').nth(card.ink).tap();
    assert.equal(await page.textContent('.stroop-feedback'), TESTS.stroop.right);
    await playStroop(page);
    assert.equal((await kept(page)).stroop.shapes, true);
    assert.ok((await page.textContent('.lab-card')).includes(TESTS.stroop.shapesNote));
    await context.close();
  });

  await test('a hidden tab pauses all three; Esc stops them and keeps nothing', async () => {
    const { page, context } = await open({}, flat);
    for (const id of ['odziv', 'spomin', 'stroop']) {
      await start(page, id);
      await page.waitForTimeout(500);
      await hide(page, true);
      assert.equal(await read(page, () => window.__mreza.mind.paused), true, id);
      const before = await page.evaluate(() => [window.__mreza.mind.run.phase, window.__mreza.mind.run.at]);
      await page.waitForTimeout(4500);
      assert.deepEqual(await page.evaluate(() => [window.__mreza.mind.run.phase, window.__mreza.mind.run.at]), before, `${id} went on while hidden`);
      await hide(page, false);
      assert.equal(await page.isVisible('#lab-resume'), true);
      await page.click('#lab-resume');
      await phase(page, { odziv: 'lit', spomin: 'turn', stroop: 'show' }[id]);
      await page.keyboard.press('Escape');
      assert.equal(await page.isVisible('#lab'), false, id);
      assert.equal(await read(page, () => document.activeElement.id), `mind-start-${id}`);
    }
    assert.deepEqual(await kept(page), {});
    await context.close();
  });

  await test('the brain grows from the first result on and is complete with three', async () => {
    const { page, context } = await open({}, flat);
    await toMind(page);
    await until(page, () => window.__mreza.mind.grown === 0.14);
    assert.equal(await page.isDisabled('#mind-save'), true);
    assert.equal(await page.textContent('#mind-sentence'), MIND.empty);
    await picture(page, 'mind-empty');
    await context.close();
    for (const [count, r] of [[1, { odziv: { ms: 215 } }], [2, { odziv: { ms: 215 }, spomin: { n: 8 } }], [3, FAST]]) {
      const made = await open({}, { ...stored(r, noGL), tolerate: /WebGL/, gpu: false });
      await toMind(made.page);
      assert.equal(await read(made.page, () => window.__mreza.mind.grown), [0.14, 0.64, 0.83, 1][count]);
      assert.equal(await made.page.textContent('#mind-partial'), count < 3 ? MIND.partial(count) : '');
      await made.context.close();
    }
  });

  await test('very different results draw measurably different brains; the same results the same one', async () => {
    const draw = async (r) => {
      const { page, context } = await open({ reducedMotion: 'reduce' }, { ...stored(r, noGL), tolerate: /WebGL/, gpu: false });
      const pixels = await page.evaluate(async () => {
        const big = await window.__mreza.mind.poster();
        const small = document.createElement('canvas');
        small.width = 80; small.height = 70;
        // Only the brain, not the words.
        small.getContext('2d').drawImage(big, 0, 250, 1600, 1250, 0, 0, 80, 70);
        return [...small.getContext('2d').getImageData(0, 0, 80, 70).data];
      });
      const traits = await read(page, () => ({ ...window.__mreza.mind.model.traits, neurons: window.__mreza.mind.model.count, bridges: window.__mreza.mind.model.bridges.length, pace: window.__mreza.mind.model.pace, palette: window.__mreza.mind.model.palette[0] }));
      await context.close();
      return { pixels, traits };
    };
    const apart = (a, b) => a.pixels.reduce((s, v, i) => s + Math.abs(v - b.pixels[i]), 0) / a.pixels.length;
    const [fast, middle, slow, again] = [await draw(FAST), await draw(MIDDLE), await draw(SLOW), await draw(FAST)];
    assert.equal(apart(fast, again), 0);
    for (const [a, b] of [[fast, middle], [middle, slow], [fast, slow]]) assert.ok(apart(a, b) > 12, `only ${apart(a, b)} apart`);
    assert.ok(fast.traits.neurons > middle.traits.neurons && middle.traits.neurons > slow.traits.neurons);
    assert.ok(fast.traits.pace > middle.traits.pace && middle.traits.pace > slow.traits.pace);
    assert.equal(new Set([fast, middle, slow].map((x) => x.traits.palette)).size, 3);
    // One result alone changes the picture too.
    const spirals = await draw({ ...FAST, stroop: { diff: 330, errors: 0 } });
    assert.ok(apart(fast, spirals) > 4, `the third test changes only ${apart(fast, spirals)}`);
  });

  await test('"Shrani sliko" saves a 1600 × 2000 PNG with title, sentence, results and the Slovenian letters', async () => {
    const { page, context } = await open({ acceptDownloads: true }, stored(FAST));
    await toMind(page);
    await settle(page, 1500);
    await picture(page, 'mind-brain-fast');
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#mind-save')]);
    assert.equal(download.suggestedFilename(), 'mreza7-portret-uma.png');
    const file = await readFile(await download.path());
    assert.equal(file.subarray(1, 4).toString(), 'PNG');
    assert.deepEqual([file.readUInt32BE(16), file.readUInt32BE(20)], [1600, 2000]);
    assert.ok(file.length > 500000, `${file.length} bytes: hardly anything drawn`);
    await mkdir(shots, { recursive: true });
    await writeFile(join(shots, 'mind-portrait.png'), file);
    const written = (await read(page, () => window.__mreza.mind.written)).join(' ');
    for (const text of [MIND.portrait, 'Iskre pri tebi švigajo,', 'mreža je gosta', TESTS.odziv.name, '215 ms', '8', TESTS.spomin.name, '15 ms', MIND.stamp, '29. 12. 2026']) assert.ok(written.includes(text), text);
    assert.equal(await read(page, () => document.fonts.check('92px Unbounded', 'čšž') && document.fonts.check('40px Figtree', 'čšž')), true);
    await context.close();
  });

  for (const [name, r, options] of [['middle', MIDDLE, {}], ['slow', SLOW, {}], ['slow-phone', SLOW, phone]]) {
    await test(`screenshot of the ${name} brain`, async () => {
      const { page, context } = await open(options, stored(r));
      await page.evaluate(() => document.querySelector('.mind-figure').scrollIntoView({ behavior: 'instant' }));
      await settle(page, 1500);
      await picture(page, `mind-brain-${name}`);
      assert.equal(await read(page, () => document.documentElement.scrollWidth <= innerWidth), true);
      await context.close();
    });
  }

  await test('results stay in this browser, survive a reload and can be deleted', async () => {
    const { page, context } = await open({}, { ...stored(MIDDLE, noGL), tolerate: /WebGL/, gpu: false });
    await toMind(page);
    await page.reload();
    await page.waitForSelector('html.ready');
    assert.equal((await kept(page)).odziv.ms, 340);
    await toMind(page);
    await page.click('#mind-erase');
    await page.click('#mind-erase-no');
    assert.equal((await kept(page)).odziv.ms, 340);
    await page.click('#mind-erase');
    await page.click('#mind-erase-yes');
    assert.equal(await read(page, () => localStorage.getItem('mreza-mind')), null);
    assert.equal(await page.textContent('#mind-sentence'), MIND.empty);
    assert.equal(await page.textContent('#mind-note'), MIND.erased);
    await context.close();
  });

  await test('damaged storage starts anew; blocked storage still plays and says so', async () => {
    for (const bad of ['{{{', 'null', '{"results":{"odziv":{"ms":-5},"spomin":"7"}}']) {
      const { page, context } = await open({}, { init: `${noGL} localStorage.setItem('mreza-mind', ${JSON.stringify(bad)});`, tolerate: /WebGL/, gpu: false });
      assert.deepEqual(await read(page, () => window.__mreza.mind.store.results), {}, bad);
      assert.equal(await page.textContent('#mind-sentence'), MIND.empty);
      await context.close();
    }
    const { page, context } = await open({}, { init: `${noGL} Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });`, tolerate: /WebGL/, gpu: false });
    await start(page, 'spomin');
    await playSpan(page, 2, (i) => page.locator('.spot').nth(i).click());
    await page.click('#lab-abort');
    assert.equal(await page.textContent('#mind-note'), MIND.unsaved);
    assert.equal(await read(page, () => window.__mreza.mind.store.results.spomin.n), 2);
    await context.close();
  });

  await test('reduced motion: the portrait is a still picture; the menu leads to the section', async () => {
    const { page, context } = await open({ reducedMotion: 'reduce' }, stored(FAST));
    await openMore(page);
    await page.click('#go-mind');
    await until(page, () => window.scrollY > 1000 && document.activeElement.id === 'mind-start-odziv');
    await settle(page, 1500);
    const shot = () => read(page, () => document.getElementById('portrait').toDataURL());
    const first = await shot();
    await settle(page, 1200);
    await frames(page, 3);
    assert.ok(first === await shot(), 'the portrait moved');
    assert.equal(await page.locator('.rail a[href="#mind"]').count(), 1);
    await context.close();
  });
}
