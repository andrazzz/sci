// The whole test suite. Run with: npm test
// Independent groups run side by side; rendering is on the CPU, so only a few at a time
// (TEST_WORKERS overrides). Options: --no-shots, --shots-only, --grep=<part of a test or group name>.
import assert from 'node:assert/strict';
import { availableParallelism } from 'node:os';
import { startServer, createGroup } from './harness.mjs';
import { unit } from './unit.mjs';
import { journey } from './journey.mjs';
import { access } from './access.mjs';
import { inputFixes, layoutFixes, graphicsFixes, visuals } from './regressions.mjs';
import { screenshots } from './shots.mjs';
import { atlas, scenes, reading } from './knowledge.mjs';
import { pathways, fixes } from './fixes.mjs';
import { sides, sidesOnScreen } from './sides.mjs';
import { sound } from './sound.mjs';
import { stormTests, playTests, rideTests } from './effects.mjs';
import { roadTests, silenceTests, mendedTests, flashTests, lightningTests, tickTests } from './review.mjs';

import { mindUnit } from './mind-unit.mjs';
import { mindTests } from './mind.mjs';
import { kinoShow, kinoStops } from './kino.mjs';
import { lastUnit, lastTests } from './last.mjs';
import { filmTests, solidFragments, flatFragments, diaryTests, firstScreenTests } from './story.mjs';

const only = process.argv.find((a) => a.startsWith('--grep='))?.slice(7);
const checks = process.argv.includes('--shots-only') ? [] : [
  ['journey', journey], ['access', access], ['input', inputFixes], ['layout', layoutFixes],
  ['graphics', graphicsFixes], ['visuals', visuals], ['atlas', atlas], ['scenes', scenes], ['reading', reading], ['fixes', fixes], ['unit', unit], ['pathways', pathways],
  ['sides', sides], ['screen', sidesOnScreen], ['sound', sound], ['storm', stormTests], ['play', playTests], ['ride', rideTests],
  ['road', roadTests], ['silence', silenceTests], ['mended', mendedTests], ['flashes', flashTests], ['lightning', lightningTests], ['tick', tickTests],
  ['film', filmTests], ['finds', solidFragments], ['clues', flatFragments], ['diary', diaryTests], ['menu', firstScreenTests],
  ['mind-unit', mindUnit], ['last-unit', lastUnit], ['last', lastTests], ['mind', mindTests], ['kino', kinoShow], ['kino-stop', kinoStops],
];
const pictures = process.argv.includes('--no-shots') ? [] : [
  ['shots-desktop', screenshots('desktop')], ['shots-phone', screenshots('phone')],
];
const queue = [...checks, ...pictures];
const workers = Number(process.env.TEST_WORKERS) || Math.max(1, Math.min(3, Math.floor(availableParallelism() / 3)));
console.log(`${queue.length} groups, ${workers} at a time`);

const started = Date.now();
const server = await startServer();
const total = { passed: 0, failed: 0 };
async function worker() {
  for (let next; (next = queue.shift());) {
    const group = createGroup(next[0], server.base, { only, log: console.log });
    try {
      await next[1](group);
      if (!['unit', 'pathways', 'sides', 'road', 'mind-unit', 'last-unit'].includes(group.name)) await group.test('no console errors, failed or external requests', async () => assert.deepEqual([...new Set(group.problems)], []));
    } catch (error) {
      group.result.failed++;
      console.log(`FAIL  [${group.name}] the group stopped: ${error.message}`);
    } finally {
      await group.close();
    }
    total.passed += group.result.passed;
    total.failed += group.result.failed;
  }
}
await Promise.all(Array.from({ length: workers }, worker));
server.close();
console.log(`\n${total.passed} passed, ${total.failed} failed, ${((Date.now() - started) / 60000).toFixed(1)} min`);
process.exit(total.failed ? 1 : 0);
