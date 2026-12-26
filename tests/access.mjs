import assert from 'node:assert/strict';
import { read, until, scrollTo } from './harness.mjs';

const sections = ['brain', 'regions', 'synapse', 'memory', 'grow', 'waves', 'end'];
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

/** Keyboard, reduced motion and phone. */
export async function access({ open, test }) {
  await test('keyboard only: fire, explore, region, memory, plant, slider', async () => {
    const { page, context } = await open();
    const press = async (locator, key = 'Enter') => { await locator.focus(); await page.keyboard.press(key); };
    const ring = async () => page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
    await page.keyboard.press('Tab');
    assert.equal(await ring(), 'solid', 'focus is not visible');
    await press(page.locator('#brain [data-fire]'));
    await until(page, () => window.__mreza.three.stats.waves > 0);
    await press(page.locator('#explore'));
    const yaw = await read(page, () => window.__mreza.three.view.yaw);
    await page.keyboard.press('ArrowRight');
    assert.ok(await read(page, () => window.__mreza.three.view.yaw) > yaw);
    await page.keyboard.press('Escape');
    await press(page.getByRole('button', { name: 'Jezik', exact: true }));
    await page.waitForSelector('#story:not([hidden])');
    await page.keyboard.press('Escape');
    await press(page.getByRole('button', { name: 'Svetilnik', exact: true }), 'Space');
    await until(page, () => window.__mreza.memory.selected >= 0);
    await scrollTo(page, 'grow');
    await until(page, () => window.__mreza.grow.neurons > 0);
    const n = await read(page, () => window.__mreza.grow.neurons);
    await press(page.locator('#plant'));
    assert.equal(await read(page, () => window.__mreza.grow.neurons), n + 1);
    await press(page.locator('#strength'), 'ArrowRight');
    assert.ok(await read(page, () => window.__mreza.sim.strength) > 0.6);
    await context.close();
  });

  await test('reduced motion: no intro flight, camera cuts', async () => {
    const { page, context } = await open({ reducedMotion: 'reduce' });
    await until(page, () => window.__mreza.three.uniforms.uIntro.value === 1);
    await scrollTo(page, 'regions');
    await page.getByRole('button', { name: 'Strah', exact: true }).click();
    // One or two frames later the camera is already there.
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const [pose, view] = await read(page, () => [window.__mreza.three.pose, window.__mreza.three.view]);
    assert.ok(Math.abs(pose.yaw - view.yaw) < 0.05 && Math.abs(pose.pitch - view.pitch) < 0.05, 'camera still flying');
    await context.close();
  });

  await test('390 px: touch page has no horizontal overflow and a swipe scrolls', async () => {
    const { page, context } = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    for (const id of sections) {
      await scrollTo(page, id);
      assert.ok(await overflow(page) <= 0, `overflow in #${id}: ${await overflow(page)} px`);
      const wide = await page.evaluate((id) => [...document.querySelectorAll(`#${id} h1, #${id} h2, #${id} p, #${id} button, .top button`)]
        .filter((el) => el.offsetParent && !el.closest('.chips, .trail') && el.getBoundingClientRect().right > innerWidth + 1).map((el) => el.textContent.trim().slice(0, 30)), id);
      assert.deepEqual(wide, [], `clipped in #${id}`);
    }
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    const cdp = await context.newCDPSession(page);
    const touch = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: y === undefined ? [] : [{ x: 200, y }] });
    await touch('touchStart', 700);
    for (let y = 660; y >= 260; y -= 40) await touch('touchMove', y);
    await touch('touchEnd');
    await until(page, () => window.scrollY > 150);
    await context.close();
  });
}
