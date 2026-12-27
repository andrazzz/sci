import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { shots, until, settle, scrollTo, phone } from './harness.mjs';

/** Screenshots of every scene, into screenshots/. */
export const screenshots = (label) => async ({ open, test }) => {
  await mkdir(shots, { recursive: true });
  await test(`screenshots ${label}`, async () => {
    const { page, context } = await open(label === 'phone' ? phone : {});
    const shot = (name) => page.screenshot({ path: join(shots, `${label}-${name}.png`), timeout: 120000 });
    await until(page, () => window.__mreza.three.uniforms.uIntro.value === 1);
    await settle(page, 3000);
    await shot('1-brain');
    await page.evaluate(() => document.querySelector('#brain [data-fire]').click());
    await settle(page, 1200);
    if (label === 'desktop') await page.mouse.move(1010, 380, { steps: 3 });
    await settle(page, 600);
    await shot('1b-wave');
    // The storm: charging, the lightning, the nebula and home again.
    const hold = await page.locator('#storm').boundingBox();
    await page.mouse.move(hold.x + hold.width / 2, hold.y + hold.height / 2);
    await settle(page, 3500);
    await page.mouse.down();
    await until(page, () => window.__mreza.stormState.charge >= 0.99);
    await shot('9a-storm-charge');
    await page.mouse.up();
    for (const [name, since] of [['b-storm-lightning', 0.4], ['c-storm-burst', 1.2], ['d-storm-nebula', 2.2]]) {
      await page.waitForFunction((t) => window.__mreza.stormState.since > t || window.__mreza.stormState.since < 0, since, { polling: 30 });
      await shot(`9${name}`);
    }
    await until(page, () => window.__mreza.stormState.since < 0);
    await page.evaluate(() => document.getElementById('play').click());
    await settle(page, 2500);
    for (const key of 'asdfghjklwertyu') { await page.keyboard.press(key); await page.waitForTimeout(60); }
    await shot('9e-play');
    await page.keyboard.press('Escape');
    await scrollTo(page, 'journeys');
    await settle(page, 1000);
    await page.evaluate(() => document.getElementById('journey-ride').click());
    for (const [name, u] of [['f-ride-start', 0.03], ['g-ride-middle', 0.35], ['h-ride-fast', 0.65]]) {
      await page.waitForFunction((u) => window.__mreza.ride.at >= u, u, { polling: 100 });
      await shot(`9${name}`);
    }
    await page.waitForFunction(() => window.__mreza.ride.arrived, null, { polling: 100 });
    await shot('9i-ride-arrived');
    await page.evaluate(() => window.__mreza.ride.leave());
    await scrollTo(page, 'regions');
    await settle(page);
    await shot('2-regions');
    await page.fill('#depth', '100');
    await settle(page);
    await shot('2b-atlas-deep');
    for (const [name, file] of [['Hipokampus', 'hipokampus'], ['Brocovo področje', 'broca']]) {
      await page.evaluate((name) => [...document.querySelectorAll('.structure')].find((b) => b.textContent === name).click(), name);
      await settle(page);
      await shot(`2c-atlas-${file}`);
    }
    await page.evaluate(() => { window.__mreza.atlas.select(-1); document.getElementById('tab-cables').click(); document.getElementById('cables-all').click(); });
    await settle(page);
    await shot('2d-atlas-cables');
    for (const n of [4, 5, 6, 8]) {
      await page.evaluate((n) => { document.getElementById('cables-none').click(); document.getElementById(`cable-${n}`).click(); }, n);
      await settle(page);
      await shot(`2d-atlas-crossing-${n}`);
    }
    await page.evaluate(() => { document.getElementById('cables-none').click(); document.getElementById('tab-places').click(); });
    if (label === 'phone') {
      await page.evaluate(() => document.getElementById('numbers').click());
      await settle(page, 800);
      await shot('2f-numbers');
    }
    await page.evaluate(() => [...document.querySelectorAll('.structure')].find((b) => b.textContent === 'Amigdala').click());
    await settle(page, 800);
    await page.evaluate(() => document.querySelector('#card .story-open').click());
    await settle(page);
    await shot('2g-story');
    await page.evaluate(() => window.__mreza.atlas.select(-1));
    await scrollTo(page, 'journeys');
    await settle(page, 1500);
    for (let k = 0; k < 3; k++) await page.evaluate(() => document.getElementById('journey-next').click());
    await settle(page, 5000);
    await shot('2e-journey');
    await scrollTo(page, 'synapse');
    await settle(page);
    await shot('3-synapse-far');
    await scrollTo(page, 'synapse', 1.45);
    await page.fill('#strength', '90');
    await settle(page, 4500);
    await shot('3b-synapse-close');
    await scrollTo(page, 'chem');
    await settle(page);
    await shot('3c-chem-glutamat');
    await page.evaluate(() => document.querySelectorAll('.molecule')[1].click());
    await settle(page);
    await shot('3d-chem-gaba');
    await scrollTo(page, 'memory');
    await settle(page, 1500);
    await page.evaluate(() => [...document.querySelectorAll('#memory-list button')].find((b) => b.textContent === 'Svetilnik').click());
    await settle(page, 6000);
    await shot('4-memory');
    await scrollTo(page, 'grow');
    await settle(page, 2000);
    for (let i = 0; i < 8; i++) await page.evaluate(() => document.getElementById('plant').click());
    await settle(page, 3000);
    await shot('5-grow');
    await scrollTo(page, 'waves');
    await settle(page);
    await shot('6-waves-alfa');
    for (const mode of ['Delta', 'Gama']) {
      await page.getByRole('radio', { name: new RegExp(`^${mode}`) }).check();
      await settle(page);
      await shot(`6-waves-${mode.toLowerCase()}`);
    }
    await page.getByRole('radio', { name: /^Alfa/ }).check();
    await scrollTo(page, 'night');
    await page.fill('#night-range', '70');
    await settle(page);
    await shot('6b-night');
    await page.evaluate(() => window.__mreza.night.set(0));
    await page.evaluate(() => window.__mreza.state.mode);
    await scrollTo(page, 'myths');
    await settle(page, 1500);
    await shot('6c-myths');
    await page.evaluate(() => document.querySelector('.myth').click());
    await settle(page, 250);
    await shot('6d-myth-burst');
    await scrollTo(page, 'map');
    await page.evaluate(() => window.__mreza.timeline.select(4));
    await settle(page);
    await shot('6e-map-1986');
    await page.evaluate(() => window.__mreza.timeline.select(16));
    await settle(page);
    await shot('6f-map-2191');
    await scrollTo(page, 'sources');
    await settle(page, 800);
    await shot('8-sources');
    await scrollTo(page, 'end');
    await settle(page);
    await shot('7-end');
    await settle(page, 7000);
    await shot('7b-end-stars');
    await context.close();
  });
};
