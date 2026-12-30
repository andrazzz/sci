// Regressions for the findings of the last review (1-5).
import assert from 'node:assert/strict';
import { read, until, phone, flat, openMore } from './harness.mjs';
import { FRAGMENTS, DIARY } from '../js/data/story.js';
import { FX } from '../js/content.js';
import { parseStore, median } from '../js/mind-score.js';

const mystery = (page, call) => page.evaluate(`window.__mreza.mystery.${call}`);

export async function lastUnit({ test }) {
  await test('1: the last clue for the song names keys that work on a Slovenian and on an English keyboard', () => {
    // The fourth key is read by its place (KeyZ): it says Y on QWERTZ and Z on QWERTY.
    const hint = FRAGMENTS.find((f) => f.id === 'd6').hints.at(-1);
    assert.match(hint, /prva v spodnji vrsti: na slovenski tipkovnici Y, na angleški Z/);
    assert.doesNotMatch(hint, /Q, Q, A, Z/);
    assert.match(FX.play.how, /Y–M, na angleški tipkovnici Z–M/);
  });

  await test('5: a date that is no day is not kept', () => {
    const date = (d) => parseStore(JSON.stringify({ date: d })).date;
    for (const bad of ['2026-99-99', '2026-02-30', '2026-13-01', '2026-00-10', 'x', 7]) assert.equal(date(bad), '', String(bad));
    for (const good of ['2026-12-30', '2028-02-29']) assert.equal(date(good), good);
  });
}

export async function lastTests({ open, test }) {
  await test('2: a tab hidden after the fifth valid try ends the test with the median of exactly five', async () => {
    const { page, context } = await open({}, flat);
    await page.evaluate(() => document.getElementById('mind').scrollIntoView({ behavior: 'instant' }));
    await page.click('#mind-start-odziv');
    await page.click('#lab-go');
    for (let i = 0; i < 5; i++) {
      await page.waitForFunction(() => window.__mreza.mind.run?.phase === 'lit', null, { polling: 'raf' });
      // Inside the page: press, and after the fifth try hide the tab before the 1.2 s are over.
      await page.evaluate((last) => new Promise((done) => setTimeout(() => {
        document.getElementById('rx-pad').dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true, cancelable: true }));
        if (last) {
          window.__times = [...window.__mreza.mind.run.times];
          Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
          document.dispatchEvent(new Event('visibilitychange'));
        }
        done();
      }, 200 + 60)), i === 4);
    }
    const times = await read(page, () => window.__times);
    assert.equal(times.length, 5);
    await page.waitForTimeout(1500);
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    // Resume and watch every frame: the test must end without waiting for, or lighting, a sixth try.
    const phases = await page.evaluate(() => new Promise((done) => {
      const seen = new Set();
      document.getElementById('lab-resume').click();
      const look = () => {
        const run = window.__mreza.mind.run;
        if (!run) return done([...seen]);
        seen.add(run.phase);
        requestAnimationFrame(look);
      };
      look();
    }));
    assert.deepEqual(phases.filter((p) => p !== 'shown' && p !== 'done'), []);
    await page.waitForSelector('.lab-body[data-view="result"]');
    assert.equal(await read(page, () => JSON.parse(localStorage.getItem('mreza-mind')).results.odziv.ms), Math.round(median(times)));
    // Space on the result screen must not reach the finished test.
    await page.keyboard.press('Space');
    await context.close();
  });

  await test('3: forgetting right after a find leaves no notice about it', async () => {
    const { page, context } = await open({}, flat);
    await mystery(page, "find('d4')");
    await page.waitForTimeout(600);
    await mystery(page, 'reset()');
    await page.waitForTimeout(4500);
    assert.equal(await page.isVisible('.toast'), false);
    assert.equal(await page.locator('.celebrate').count(), 0);
    // A new find is announced as before.
    await mystery(page, "find('d5')");
    await page.waitForSelector('.toast', { state: 'visible' });
    assert.match(await page.textContent('.toast'), new RegExp(DIARY.found(1).replace('.', '\\.')));
    await context.close();
  });

  await test('4: a find just before the Kino stays out of the show and is announced after it', async () => {
    const { page, context } = await open(phone, { query: '' });
    await until(page, () => window.__mreza.three.uniforms.uIntro.value === 1);
    await openMore(page);
    // In one step, so that the shard is still in the air when the show begins.
    await page.evaluate(() => { window.__mreza.mystery.find('d4'); document.getElementById('go-kino').click(); });
    await page.waitForSelector('.celebrate', { state: 'attached' });
    assert.equal(await read(page, () => window.__mreza.state.kino), true);
    const flying = await read(page, () => { const c = document.querySelector('.celebrate'); return c && getComputedStyle(c).visibility; });
    assert.equal(flying, 'hidden', 'the shard flies over the show');
    await page.waitForFunction(() => !document.querySelector('.celebrate'), null, { polling: 200 });
    // Not merely covered: a covered notice would run out unseen.
    assert.equal(await read(page, () => document.querySelector('.toast').hidden), true);
    await page.keyboard.press('Escape');
    await page.waitForSelector('.toast', { state: 'visible' });
    assert.match(await page.textContent('.toast'), new RegExp(DIARY.found(1).replace('.', '\\.')));
    await context.close();
  });
}
