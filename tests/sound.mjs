// The score: measured offline (it cannot be listened to here), and how the page plays it.
import assert from 'node:assert/strict';
import { read, until, frames, scrollTo, flat, openMore } from './harness.mjs';
import { render, stretch } from './render-audio.mjs';
import { SAMPLE } from './sample.mjs';
import { midiOf } from '../js/score.js';
import { CHORDS, NEXT, PARTS, BANDS, SLEEP } from '../js/data/score.js';

const DORIAN = new Set([2, 4, 5, 7, 9, 11, 0]); // D E F G A B C
const db = (v) => 20 * Math.log10(v);

export async function sound({ open, test }) {
  await test('one mode: every chord and note is in D dorian, twenty places have twenty tones', async () => {
    for (let d = -14; d < 40; d++) assert.ok(DORIAN.has(((midiOf(d) % 12) + 12) % 12), `degree ${d}`);
    for (const [name, notes] of Object.entries(CHORDS)) {
      assert.ok(notes.every(Number.isInteger) && notes.length >= 5, name);
      for (const to of NEXT[name]) assert.ok(CHORDS[to], `${name} leads to ${to}`);
    }
    assert.equal(new Set(Array.from({ length: 20 }, (_, i) => midiOf(i, 1))).size, 20);
    for (const id of ['brain', 'regions', 'journeys', 'synapse', 'chem', 'memory', 'grow', 'waves', 'night', 'myths', 'map', 'end', 'mind', 'sources']) assert.ok(PARTS[id], id);
    assert.deepEqual(Object.keys(BANDS), ['delta', 'theta', 'alfa', 'beta', 'gama']);
    assert.deepEqual(Object.keys(SLEEP), ['W', 'N1', 'N2', 'N3', 'REM']);
  });

  const { page, context } = await open({}, flat);

  await test('the opening is there within two seconds, clean and without a click', async () => {
    const r = await render(page, 20, []);
    const [first, second, later] = [await stretch(page, 0.3, 2), await stretch(page, 2, 4), await stretch(page, 8, 20)];
    console.log(`      opening: peak ${db(r.peak).toFixed(1)} dBFS, 0.3–2 s ${first.loud.toFixed(1)} dB, 2–4 s ${second.loud.toFixed(1)} dB, 8–20 s ${later.loud.toFixed(1)} dB, DC ${r.dc.map((v) => v.toExponential(1))}, largest step ${r.jump.toFixed(3)}, first 5 ms ${r.starts.toFixed(4)}`);
    assert.ok(r.peak < 0.95, `peak ${r.peak}`);
    assert.ok(r.starts < 0.02, `starts with a jump ${r.starts}`);
    assert.ok(r.jump < 0.25, `a click: ${r.jump}`);
    assert.ok(Math.max(...r.dc.map(Math.abs)) < 0.002, `DC ${r.dc}`);
    assert.ok(first.loud > -22, `the first seconds are only ${first.loud} dB`);
    assert.ok(first.onsets > 0.5 && first.tops > 1, 'the opening is one steady sound');
  });

  await test('a minute through the journey: loudness, peaks, no steady tone, sections differ, warm ending', async () => {
    const r = await render(page, 66, SAMPLE);
    const all = await stretch(page, 0, 66);
    const at = {};
    for (const [name, from, to] of [['hero', 3, 9.5], ['atlas', 12, 16], ['journeys', 18, 23.5], ['synapse', 25, 28.5], ['memory', 36, 40], ['end', 56, 66]]) at[name] = await stretch(page, from, to);
    console.log(`      minute: peak ${db(r.peak).toFixed(1)} dBFS, loudness ${r.loud.toFixed(1)} dB RMS, strongest line ${(all.line * 100).toFixed(0)} %, ${all.tops} loudest pitches, above 3 kHz ${(all.high * 100).toFixed(1)} %, largest step ${r.jump.toFixed(3)}, voices ≤ ${r.most}`);
    for (const [name, s] of Object.entries(at)) console.log(`        ${name}: ${s.loud.toFixed(1)} dB, centre ${s.centroid.toFixed(0)} Hz, ${s.onsets.toFixed(1)} rises/s`);
    assert.ok(r.peak < 0.99, `peak ${r.peak}`);
    assert.ok(r.loud > -24 && r.loud < -10, `loudness ${r.loud}`);
    assert.ok(Math.max(...r.dc.map(Math.abs)) < 0.002);
    assert.ok(r.jump < 0.3, `a click: ${r.jump}`);
    assert.ok(all.line < 0.3, `one tone holds ${all.line}`);
    assert.ok(all.tops >= 8, `only ${all.tops} different loudest pitches`);
    assert.ok(all.high < 0.08, `shrill: ${all.high}`);
    assert.ok(at.journeys.onsets > at.memory.onsets, 'journeys are not the rhythmic part');
    assert.ok(Math.abs(at.atlas.centroid - at.synapse.centroid) > 30, 'atlas and synapse sound alike');
    assert.equal(r.chords.at(-1).name, 'Home', 'the ending does not resolve');
    assert.ok(new Set(r.chords.map((c) => c.name)).size >= 4, 'the chords do not move');
    assert.ok(r.motifs >= 3);
  });

  await test('it follows the band, the night and the years; GABA calms', async () => {
    const run = async (timeline, from = 12, to = 30) => { await render(page, to, timeline); return stretch(page, from, to); };
    const delta = await run([[0, 'section', 'waves'], [0.1, 'setBand', 'delta']]);
    const gama = await run([[0, 'section', 'waves'], [0.1, 'setBand', 'gama']]);
    const early = await run([[0, 'section', 'map'], [0.1, 'era', 0]]);
    const late = await run([[0, 'section', 'map'], [0.1, 'era', 16]]);
    const calm = await run([[0, 'section', 'synapse'], [0.1, 'chem', 'gaba', 1]]);
    const awake = await run([[0, 'section', 'synapse']]);
    const deep = await run([[0, 'section', 'night'], [0.1, 'setStage', 'N3']]);
    console.log(`      centre/rises: delta ${delta.centroid.toFixed(0)} Hz ${delta.onsets.toFixed(1)}, gama ${gama.centroid.toFixed(0)} Hz ${gama.onsets.toFixed(1)}; 1st era ${early.onsets.toFixed(1)}, last ${late.onsets.toFixed(1)}; GABA ${calm.centroid.toFixed(0)} Hz, without ${awake.centroid.toFixed(0)} Hz; N3 ${deep.centroid.toFixed(0)} Hz`);
    assert.ok(gama.onsets > delta.onsets * 1.3 && gama.centroid > delta.centroid);
    assert.ok(late.onsets > early.onsets, 'the years do not grow denser');
    assert.ok(calm.centroid < awake.centroid, 'GABA does not calm');
    assert.ok(deep.centroid < gama.centroid);
  });

  await test('sounds come from their side, and a flood of them stays capped and clean', async () => {
    const solo = async (pan) => { await render(page, 9, [[6, 'neuron', { height: 0.5, pan, region: 1, level: 0.3 }]]); return stretch(page, 6, 6.6); };
    const left = await solo(-1), right = await solo(1);
    assert.ok(left.left - left.right > right.left - right.right + 1.5, 'no stereo');
    const flood = Array.from({ length: 600 }, (_, i) => [3 + i * 0.002, 'neuron', { height: (i % 20) / 10 - 1, pan: (i % 9) / 4 - 1, region: i % 5 }]);
    flood.push([4.5, 'storm', 1], [4.6, 'fire', 0], [4.7, 'myth', 0]);
    const r = await render(page, 9, flood, { volume: 1 });
    console.log(`      flood: peak ${db(r.peak).toFixed(1)} dBFS, voices ≤ ${r.most}, largest step ${r.jump.toFixed(3)}`);
    assert.ok(r.most <= 56, `${r.most} voices`);
    assert.ok(r.peak < 0.99 && r.jump < 0.5);
  });

  await context.close();

  await test('in the page: off until asked, volume by keyboard and remembered, asleep when hidden or off', async () => {
    const { page, context } = await open({}, flat);
    assert.equal(await read(page, () => window.__mreza.audio.started), false);
    assert.equal(await page.isVisible('#volume'), false);
    await page.click('#sound');
    await until(page, () => window.__mreza.audio.running && window.__mreza.audio.score.voices > 4);
    assert.equal(await page.isVisible('#volume'), true);
    const before = await read(page, () => window.__mreza.audio.volume);
    await page.focus('#volume');
    await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft');
    const after = await read(page, () => window.__mreza.audio.volume);
    assert.ok(after < before, `${before} → ${after}`);
    // The sections give the score their colour.
    await scrollTo(page, 'journeys');
    await until(page, () => window.__mreza.audio.score.part === 'journeys');
    await scrollTo(page, 'end');
    await until(page, () => window.__mreza.audio.score.chord === 'Home');
    // Hidden tab: the engine sleeps, and wakes again.
    const hide = (hidden) => page.evaluate((hidden) => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
    await hide(true);
    await until(page, () => !window.__mreza.audio.running);
    await hide(false);
    await until(page, () => window.__mreza.audio.running);
    await page.reload();
    await page.waitForSelector('html.ready');
    assert.equal(await read(page, () => window.__mreza.audio.volume), after, 'the volume was forgotten');
    assert.equal(await read(page, () => window.__mreza.audio.started), false);
    await context.close();
  });

  await test('in the page: what you do is heard, also when storage is forbidden', async () => {
    const { page, context } = await open({}, {
      init: () => Object.defineProperty(window, 'localStorage', { get() { throw new Error('denied'); } }),
    });
    await page.click('#sound');
    await until(page, () => window.__mreza.audio.running);
    await page.focus('#volume');
    await page.keyboard.press('ArrowRight');
    // Which of the score's sounds the visitor's actions call.
    await page.evaluate(() => {
      const score = window.__mreza.audio.score;
      window.__calls = [];
      for (const name of ['wave', 'plant', 'memory', 'myth', 'era', 'region', 'chem']) {
        const real = score[name];
        score[name] = (...args) => { window.__calls.push(name); return real(...args); };
      }
    });
    const heard = async (name, act) => {
      await act();
      await until(page, `window.__calls.includes('${name}')`);
    };
    await openMore(page);
    await heard('wave', () => page.click('#brain [data-fire]'));
    await scrollTo(page, 'grow');
    await until(page, () => window.__mreza.grow.neurons > 0);
    await heard('plant', () => page.click('#plant'));
    await scrollTo(page, 'memory');
    await heard('memory', () => page.getByRole('button', { name: 'Katran', exact: true }).click());
    await scrollTo(page, 'myths');
    await heard('myth', () => page.locator('.myth').first().click());
    await scrollTo(page, 'map');
    await heard('era', () => page.click('#era-next'));
    await scrollTo(page, 'regions');
    await heard('region', () => page.locator('.structure', { hasText: 'Amigdala' }).click());
    await scrollTo(page, 'chem');
    await frames(page, 2);
    await heard('chem', () => page.locator('.molecule', { hasText: 'GABA' }).click());
    await context.close();
  });
}
