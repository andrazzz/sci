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
    await scrollTo(page, 'regions');
    await settle(page);
    await shot('2-regions');
    for (const name of ['Spomin', 'Jezik', 'Gibanje']) {
      await page.getByRole('button', { name, exact: true }).click();
      await settle(page);
      await shot(`2-region-${name.toLowerCase()}`);
    }
    await scrollTo(page, 'synapse');
    await settle(page);
    await shot('3-synapse-far');
    await scrollTo(page, 'synapse', 1.45);
    await page.fill('#strength', '90');
    await settle(page, 4500);
    await shot('3b-synapse-close');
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
    await shot('6-waves-mir');
    for (const mode of ['Spanje', 'Zbranost']) {
      await page.getByRole('radio', { name: mode }).check();
      await settle(page);
      await shot(`6-waves-${mode.toLowerCase()}`);
    }
    await page.getByRole('radio', { name: 'Mir' }).check();
    await scrollTo(page, 'end');
    await settle(page);
    await shot('7-end');
    await settle(page, 7000);
    await shot('7b-end-stars');
    await context.close();
  });
};
