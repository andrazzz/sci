import assert from 'node:assert/strict';
import { read, until, settle, scrollTo } from './harness.mjs';

/** One visitor going down the page: every section's main interaction, in order. */
export async function journey({ open, test }) {
  const { page, context } = await open();

  await test('WebGL scene starts and the intro assembles the brain', async () => {
    assert.equal(await read(page, () => window.__mreza.state.webgl), true);
    await until(page, () => window.__mreza.three.uniforms.uIntro.value === 1);
  });

  await test('fonts load and cover č, š, ž', async () => {
    const faces = await page.evaluate(async () => {
      await Promise.all([...document.fonts].map((f) => f.load().catch(() => {})));
      return [...document.fonts].map((f) => `${f.family} ${f.unicodeRange.slice(0, 6)} ${f.status}`);
    });
    assert.equal(faces.filter((f) => f.endsWith(' loaded')).length, 4, faces.join(', '));
  });

  await test('clicking a neuron starts a wave', async () => {
    const before = await read(page, () => window.__mreza.three.stats.waves);
    const point = await read(page, () => window.__mreza.three.neuronOnScreen());
    assert.ok(point, 'no clickable neuron on screen');
    await page.mouse.click(point.x, point.y);
    await until(page, `window.__mreza.three.stats.waves > ${before}`);
    assert.ok(await read(page, () => window.__mreza.three.stats.lastReached) > 100);
    assert.match(await page.textContent('#signal-status'), /Signal teče/);
  });

  await test('pointer threads follow the mouse over the brain', async () => {
    await page.mouse.move(1000, 400, { steps: 3 });
    await until(page, () => {
      const c = document.getElementById('cursor-web');
      const d = c.getContext('2d').getImageData(1000 * c.width / innerWidth, 400 * c.height / innerHeight, 1, 1).data;
      return d[3] > 0;
    });
  });

  await test('drag rotates, the wheel scrolls outside explore mode and zooms inside it', async () => {
    const yaw = await read(page, () => window.__mreza.three.view.yaw);
    await page.mouse.move(1000, 420); await page.mouse.down(); await page.mouse.move(1180, 430, { steps: 4 }); await page.mouse.up();
    assert.ok(Math.abs(await read(page, () => window.__mreza.three.view.yaw) - yaw) > 0.5);
    const dist = await read(page, () => window.__mreza.three.view.dist);
    await page.mouse.wheel(0, 300);
    await until(page, () => window.scrollY > 0);
    assert.equal(await read(page, () => window.__mreza.three.view.dist), dist);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.click('#explore');
    await page.mouse.move(700, 400);
    await page.mouse.wheel(0, -400);
    await until(page, `window.__mreza.three.view.dist < ${dist}`);
    assert.equal(await read(page, () => window.scrollY), 0);
    await page.keyboard.press('Escape');
    assert.equal(await read(page, () => window.__mreza.state.explore), false);
  });

  const names = ['Spomin', 'Sanje', 'Strah', 'Jezik', 'Gibanje'];
  for (const [i, name] of names.entries()) {
    await test(`region ${name} moves the camera and opens its story`, async () => {
      await scrollTo(page, 'regions');
      await until(page, () => window.__mreza.state.section === 'brain');
      const before = await read(page, () => ({ ...window.__mreza.three.pose }));
      await page.getByRole('button', { name, exact: true }).click();
      await page.waitForSelector('#story:not([hidden])');
      assert.ok((await page.textContent('#story h3')).length > 3);
      assert.equal(await read(page, () => window.__mreza.three.view.region), i);
      await page.waitForFunction((b) => {
        const p = window.__mreza.three.pose;
        return Math.abs(p.yaw - b.yaw) + Math.abs(p.pitch - b.pitch) + Math.abs(p.dist - b.dist) + Math.abs(p.x - b.x) + Math.abs(p.z - b.z) > 0.2;
      }, before, { polling: 200 });
    });
  }

  await test('Escape closes the story', async () => {
    await page.keyboard.press('Escape');
    await page.waitForSelector('#story', { state: 'hidden' });
    assert.equal(await read(page, () => window.__mreza.three.view.region), -1);
  });

  await test('synapse: scroll dives in, slider and drag change release, strong signal fires', async () => {
    await scrollTo(page, 'synapse', 1.2);
    await until(page, () => window.__mreza.three.view.synapseProgress > 0.6);
    await page.fill('#strength', '10');
    await until(page, () => window.__mreza.sim.released === 1);
    const weakFires = await read(page, () => window.__mreza.sim.fires);
    await page.fill('#strength', '100');
    await until(page, () => window.__mreza.sim.released === 14);
    await until(page, `window.__mreza.sim.fires > ${weakFires}`);
    await page.fill('#strength', '50');
    await page.mouse.move(900, 450); await page.mouse.down(); await page.mouse.move(1100, 450, { steps: 4 }); await page.mouse.up();
    assert.ok(await read(page, () => window.__mreza.sim.strength) > 0.7);
  });

  await test('memory web: list evokes a chain, canvas node can be dragged and clicked', async () => {
    await scrollTo(page, 'memory');
    await page.getByRole('button', { name: 'Katran', exact: true }).click();
    await until(page, () => document.querySelectorAll('#trail p').length >= 3);
    await page.keyboard.press('Escape');
    await settle(page, 1500);
    const box = await page.locator('#web').boundingBox();
    const node = (await read(page, () => window.__mreza.memory.positions()))[4];
    await page.mouse.move(box.x + node.x, box.y + node.y);
    await page.mouse.down();
    // Towards the middle: a memory cannot be pulled out of the frame.
    const toward = node.x > box.width / 2 ? -90 : 90;
    await page.mouse.move(box.x + node.x + toward, box.y + node.y - 40, { steps: 5 });
    const moved = (await read(page, () => window.__mreza.memory.positions()))[4];
    await page.mouse.up();
    assert.ok(Math.hypot(moved.x - node.x, moved.y - node.y) > 40, 'node did not follow the pointer');
    const next = (await read(page, () => window.__mreza.memory.positions()))[4];
    await page.mouse.click(box.x + next.x, box.y + next.y);
    await until(page, () => window.__mreza.memory.selected >= 0);
  });

  await test('grow: click plants, button plants, clear resets, count is capped', async () => {
    await scrollTo(page, 'grow');
    await until(page, () => window.__mreza.grow.neurons > 0);
    await page.click('#grow-clear');
    assert.equal(await read(page, () => window.__mreza.grow.neurons), 0);
    const box = await page.locator('#garden').boundingBox();
    await page.mouse.click(box.x + 900, box.y + 300);
    await page.mouse.click(box.x + 1050, box.y + 420);
    await page.click('#plant');
    assert.equal(await read(page, () => window.__mreza.grow.neurons), 3);
    assert.ok(await read(page, () => window.__mreza.grow.connections) >= 1);
    assert.match(await page.textContent('#grow-count'), /Nevronov: 3/);
    for (let i = 0; i < 70; i++) await page.evaluate(() => document.getElementById('plant').click());
    assert.equal(await read(page, () => window.__mreza.grow.neurons), 60);
    assert.equal(await page.isDisabled('#plant'), true);
    await page.click('#grow-clear');
  });

  await test('brain waves change tempo and colour, sound is off until toggled', async () => {
    await scrollTo(page, 'waves');
    await page.getByRole('radio', { name: 'Zbranost' }).check();
    assert.equal(await read(page, () => window.__mreza.state.mode), 'zbranost');
    assert.ok(await read(page, () => window.__mreza.state.tempo) > 1.5);
    await page.getByRole('radio', { name: 'Spanje' }).check();
    assert.equal(await read(page, () => document.documentElement.dataset.mode), 'spanje');
    assert.equal(await read(page, () => window.__mreza.audio.started), false);
    await page.click('#sound');
    assert.equal(await read(page, () => window.__mreza.audio.on), true);
    assert.equal(await page.getAttribute('#sound', 'aria-pressed'), 'true');
    await page.click('#sound');
    assert.equal(await read(page, () => window.__mreza.audio.on), false);
  });
  await context.close();

}
