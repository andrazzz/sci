// Writes about a minute of the score to test-output/mreza7-zvok.wav, to be listened to:
// node tests/sample.mjs
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { startServer, createGroup, root, flat } from './harness.mjs';
import { render, wav } from './render-audio.mjs';

const wave = Array.from({ length: 14 }, (_, i) => ({ at: i * 0.13, height: -0.8 + i * 0.12, pan: -0.8 + i * 0.12, region: i % 5 }));
export const SAMPLE = [
  [6, 'wave', wave],                                   // the opening, then a signal wave
  [10, 'section', 'regions'], [11, 'region', 3, -0.4], [13, 'region', 14, 0.4],
  [16, 'section', 'journeys'], [18, 'journey', 1, -0.5, 0], [20, 'journey', 2, -0.1, 0.5], [22, 'journey', 3, 0.4, 1],
  [24, 'section', 'synapse'], [25, 'vesicles', 8, 0.2], [26.5, 'vesicles', 9, 0.2], [27.2, 'fire', 0.2], [29, 'chem', 'gaba', 1],
  [33, 'chem', 'glutamat', 0], [34, 'section', 'memory'], [35, 'memory', 4, -0.3], [38, 'link', 9, 0.3],
  [40, 'charge', 0.2], [41, 'charge', 0.6], [42, 'charge', 1], [43, 'storm', 1],
  [46, 'rush', 1], [47, 'pass', 1, -0.3], [49, 'pass', 2, 0.3], [50, 'rush', 2], [51, 'rush', 0], [51, 'arrive'],
  [53, 'section', 'end'],
];

if (process.argv[1].endsWith('sample.mjs')) {
  const server = await startServer();
  const group = createGroup('sample', server.base, { log: console.log });
  const { page } = await group.open({}, flat);
  const result = await render(page, 62, SAMPLE, { keep: true, volume: 0.8 });
  const out = join(root, 'test-output');
  await mkdir(out, { recursive: true });
  await writeFile(join(out, 'mreza7-zvok.wav'), Buffer.from(await wav(page), 'base64'));
  console.log(join(out, 'mreza7-zvok.wav'), { peakDb: 20 * Math.log10(result.peak), loudDb: result.loud, dc: result.dc, jump: result.jump });
  await group.close();
  server.close();
}
