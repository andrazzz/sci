// Checks that need no browser: the neuron graph, the point cloud and the quality control.
import assert from 'node:assert/strict';
import { buildGraph, buildCloud, waveTimes } from '../js/brain-data.js';
import { createQuality } from '../js/quality.js';
import { QUALITY, BRAIN } from '../js/config.js';

export async function unit({ test }) {
  for (const count of [BRAIN.neuronsDesktop, BRAIN.neuronsPhone]) {
    const { nodes, edges } = buildGraph(count);

    await test(`${count} neurons: every connection is one-way, from edge.a to edge.b`, async () => {
      for (const e of edges) {
        assert.ok(nodes[e.a].out.includes(e.b), `missing ${e.a} -> ${e.b}`);
        assert.ok(!nodes[e.b].out.includes(e.a), `${e.a} <-> ${e.b} runs both ways`);
      }
      assert.equal(nodes.reduce((sum, n) => sum + n.out.length, 0), edges.length);
    });

    await test(`${count} neurons: a wave from any neuron reaches all, only along the arrows`, async () => {
      for (let start = 0; start < count; start++) {
        const times = waveTimes(nodes, start);
        assert.ok(times.every((t) => t >= 0), `from ${start} only ${times.filter((t) => t >= 0).length} reached`);
        assert.ok(Math.max(...times) < 9, `from ${start} the wave takes ${Math.max(...times).toFixed(1)} s`);
        if (start % 37) continue;
        times.forEach((t, i) => {
          if (i === start) return;
          const sender = nodes.some((n, j) => n.out.includes(i) && times[j] < t);
          assert.ok(sender, `neuron ${i} lit without an incoming signal`);
        });
      }
    });
  }

  await test('at half quality the wave landscape still spans its whole depth', async () => {
    const count = 6000;
    const { wave } = buildCloud(count, buildGraph(120).nodes);
    const depth = (points) => {
      let min = Infinity, max = -Infinity;
      for (let i = 0; i < points; i++) { min = Math.min(min, wave[i * 3 + 2]); max = Math.max(max, wave[i * 3 + 2]); }
      return [min, max];
    };
    const [min, max] = depth(count), [halfMin, halfMax] = depth(count / 2);
    assert.ok(halfMin < min + 0.3 && halfMax > max - 0.3, `half: ${halfMin} to ${halfMax}, all: ${min} to ${max}`);
  });

  const controller = () => {
    const levels = [];
    return { levels, ...createQuality((level) => levels.push(level)) };
  };
  const feed = (c, ms, times) => { for (let i = 0; i < times; i++) c.watch(ms); };

  await test('very long frames lower the quality, and soon', async () => {
    const c = controller();
    feed(c, 2000, 8);
    assert.equal(c.quality.level, 1);
    feed(c, 700, 40);
    assert.equal(c.quality.level, QUALITY.levels);
  });

  await test('the frame after returning to the tab is ignored', async () => {
    const c = controller();
    c.skipNext();
    c.watch(60000);
    feed(c, 16, QUALITY.sampleFrames);
    assert.equal(c.quality.frameMs, 16);
  });

  await test('a 30 frames per second device keeps full quality', async () => {
    const c = controller();
    feed(c, 33.4, 2000);
    assert.deepEqual(c.levels, []);
  });

  await test('quality comes back once frames are fast, and backs off if that was too much', async () => {
    const c = controller();
    feed(c, 60, QUALITY.sampleFrames);
    assert.equal(c.quality.level, 1);
    feed(c, 16, QUALITY.sampleFrames);
    assert.equal(c.quality.level, 0);
    feed(c, 60, QUALITY.sampleFrames);
    assert.equal(c.quality.level, 1);
    feed(c, 16, QUALITY.sampleFrames);
    assert.equal(c.quality.level, 1, 'tried again at once');
    feed(c, 16, QUALITY.sampleFrames);
    assert.equal(c.quality.level, 0);
  });
}
