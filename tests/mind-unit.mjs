// The rules of "Tvoj um" on known inputs (runs in Node).
import assert from 'node:assert/strict';
import { median, judge, reactionClass, spanClass, stroopClass, spanStart, spanStep, stroopDeck, stroopScore, parseStore, shapeSeed, traits } from '../js/mind-score.js';
import { TESTS, SENTENCE } from '../js/data/mind.js';
import { SOURCES } from '../js/data/sources.js';
import { STOPS } from '../js/data/kino.js';
import { rng } from '../js/util.js';

export async function mindUnit({ test }) {
  await test('reaction: median, limits and classes', async () => {
    assert.equal(median([300, 210, 250, 900, 230]), 250);
    assert.equal(median([200, 300]), 250);
    assert.equal(median([]), null);
    assert.deepEqual([-20, 109, 110, 1000, 1001].map(judge), ['early', 'early', 'ok', 'ok', 'slow']);
    assert.deepEqual([259, 260, 420, 421].map(reactionClass), ['hitro', 'tipicno', 'tipicno', 'pocasi']);
  });

  await test('span: two tries per length, one right goes on, two wrong end it', async () => {
    const play = (answers) => answers.reduce((s, a) => spanStep(s, a), spanStart());
    assert.deepEqual(play([true, true, false, true, false, false]), { length: 5, failed: 2, best: 4, over: true });
    assert.equal(play([false, false]).best, 0);
    const all = play(Array(8).fill(true));
    assert.deepEqual([all.best, all.over], [9, true]);
    assert.deepEqual([1, 2, 4, 5, 6, 7, 9].map(spanClass), ['brez', 'manj', 'manj', 'tipicno', 'tipicno', 'vec', 'vec']);
  });

  await test('stroop: every deck has 12 and 12, no ink three times running', async () => {
    for (let seed = 1; seed < 60; seed++) {
      const deck = stroopDeck(rng(seed));
      assert.equal(deck.length, 24);
      assert.equal(deck.filter((c) => c.same).length, 12);
      assert.ok(deck.every((c) => c.same === (c.word === c.ink)));
      assert.ok(!deck.some((c, i) => i > 1 && c.ink === deck[i - 1].ink && c.ink === deck[i - 2].ink));
    }
  });

  await test('stroop: only right answers between 200 and 3000 ms, median per group', async () => {
    const trials = [];
    for (let i = 0; i < 12; i++) trials.push({ same: true, correct: true, ms: 600 + i * 10 }, { same: false, correct: true, ms: 760 + i * 10 });
    assert.deepEqual(stroopScore(trials), { errors: 0, same: 655, other: 815, diff: 160 });
    // Outliers and mistakes are left out.
    trials[0] = { same: true, correct: false, ms: 250 };
    trials[1] = { same: false, correct: true, ms: 3500 };
    trials[2] = { same: true, correct: true, ms: 150 };
    assert.deepEqual(stroopScore(trials), { errors: 1, same: 665, other: 820, diff: 155 });
    for (let i = 0; i < 10; i += 2) trials[i] = { same: true, correct: false, ms: 700 };
    assert.equal(stroopScore(trials).diff, null);
    assert.deepEqual([-1, 0, 49, 50, 200, 201].map(stroopClass), ['obratno', 'hitro', 'hitro', 'tipicno', 'tipicno', 'pocasi']);
  });

  await test('storage: only sound values come out; the same input gives the same shape', async () => {
    for (const bad of [null, '', '{{', '7', '"x"', '{"results":5}', '{"results":{"odziv":{"ms":"200"},"spomin":{"n":40},"stroop":{}}}', '{"seed":-1,"date":"yesterday"}']) {
      assert.deepEqual(parseStore(bad), { seed: null, date: '', results: {} }, String(bad));
    }
    const store = parseStore('{"seed":5,"date":"2026-12-29","results":{"odziv":{"ms":231.4},"spomin":{"n":6},"stroop":{"diff":-30,"errors":99}}}');
    assert.deepEqual(store.results, { odziv: { ms: 231 }, spomin: { n: 6 }, stroop: { diff: -30, errors: 0, shapes: false } });
    assert.equal(shapeSeed(store), shapeSeed(structuredClone(store)));
    assert.notEqual(shapeSeed(store), shapeSeed({ ...store, seed: 6 }));
    assert.notEqual(shapeSeed(store), shapeSeed({ ...store, results: { ...store.results, spomin: { n: 7 } } }));
    assert.deepEqual(traits(store), { speed: 'hitro', density: 'tipicno', bridge: 'hitro', done: 3 });
    assert.deepEqual(traits({ results: {} }), { speed: null, density: null, bridge: null, done: 0 });
  });

  await test('words: every class has its words, every source exists, the show is 90 to 120 s', async () => {
    for (const k of ['hitro', 'tipicno', 'pocasi']) assert.ok(TESTS.odziv.words[k] && SENTENCE.odziv[k]);
    for (const k of ['vec', 'tipicno', 'manj']) assert.ok(TESTS.spomin.words[k] && SENTENCE.spomin[k]);
    for (const k of ['hitro', 'tipicno', 'pocasi']) assert.ok(TESTS.stroop.words[k] && SENTENCE.stroop[k]);
    for (const t of Object.values(TESTS)) for (const [, list] of [...t.facts, ...(t.colourBlind ? [t.colourBlind] : [])]) for (const n of list) assert.ok(SOURCES[n - 1], `source ${n}`);
    const length = STOPS.reduce((s, stop) => s + stop.s, 0);
    assert.ok(length >= 90 && length <= 120, `${length} s`);
    assert.deepEqual(STOPS.filter((s) => s.source).map((s) => [s.id, s.source]), [['brain', 29], ['synapse', 44], ['night', 59]]);
  });
}
