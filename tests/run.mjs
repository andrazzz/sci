// End-to-end checks in Chromium with software WebGL. Run with: npm test
// Screenshots land in screenshots/. Options: --shots-only, --no-shots.
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, mkdtemp } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const root = fileURLToPath(new URL('..', import.meta.url));
const shots = join(root, 'screenshots');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^\/+/, '') || 'index.html';
  try {
    const body = await readFile(join(root, path));
    res.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;

// A bare server has no system fonts and Chromium crashes without any: give it ours.
const env = { ...process.env };
if (!existsSync('/etc/fonts/fonts.conf')) {
  const dir = await mkdtemp(join(tmpdir(), 'mreza-fonts-'));
  env.FONTCONFIG_FILE = join(dir, 'fonts.conf');
  await writeFile(env.FONTCONFIG_FILE, `<fontconfig><dir>${join(root, 'vendor/fonts')}</dir><cachedir>${dir}</cachedir></fontconfig>`);
}
const launch = () => chromium.launch({ env, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let browser = await launch();
const only = process.argv.find((a) => a.startsWith('--grep='))?.slice(7);
let failed = 0, passed = 0;
const problems = [];

async function open(options = {}, query = '?q=high') {
  if (!browser.isConnected()) browser = await launch(); // one crash must not fail the rest
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(120000);
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`page: ${e.message}`));
  page.on('requestfailed', (r) => problems.push(`request failed: ${r.url()} ${r.failure()?.errorText}`));
  page.on('console', (m) => { if (m.type() === 'warning' && /font|shader|WebGL/i.test(m.text()) && !/GPU stall|ReadPixels/.test(m.text())) console.log(`      warning: ${m.text().slice(0, 300)}`); });
  page.on('request', (r) => { if (!r.url().startsWith(base) && !r.url().startsWith('data:')) problems.push(`external: ${r.url()}`); });
  page.on('response', (r) => { if (r.status() >= 400) problems.push(`http ${r.status()}: ${r.url()}`); });
  await page.goto(base + query);
  await page.waitForSelector('html.ready');
  return { page, context };
}

async function test(name, fn) {
  if (only && !name.includes(only)) return;
  try { await fn(); passed++; console.log(`ok    ${name}`); }
  catch (e) { failed++; console.log(`FAIL  ${name}\n      ${e.message.split('\n').join('\n      ')}`); }
}

const read = (page, expr) => page.evaluate(expr);
const until = (page, expr) => page.waitForFunction(expr, null, { polling: 200 });
const scrollTo = async (page, id, offset = 0) => {
  await page.evaluate(([id, offset]) => window.scrollTo({ top: document.getElementById(id).offsetTop + offset * innerHeight, behavior: 'instant' }), [id, offset]);
  await page.waitForTimeout(150);
};
const settle = (page, ms = 3500) => page.waitForTimeout(ms);
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const sections = ['brain', 'regions', 'synapse', 'memory', 'grow', 'waves', 'end'];

if (!process.argv.includes('--shots-only')) {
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
    await page.mouse.move(box.x + node.x + 90, box.y + node.y - 40, { steps: 5 });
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

  await test('without WebGL: message shown, text and 2D parts work', async () => {
    if (!browser.isConnected()) browser = await launch();
    const context = await browser.newContext();
    await context.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...a) { return type.startsWith('webgl') ? null : get.call(this, type, ...a); };
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(base);
    await page.waitForSelector('html.ready');
    await page.waitForSelector('#no-webgl:not([hidden])');
    await scrollTo(page, 'grow');
    await until(page, () => window.__mreza.grow.neurons > 0);
    await scrollTo(page, 'synapse', 1);
    await until(page, () => window.__mreza.sim.released > 0);
    assert.deepEqual(errors, []);
    await context.close();
  });
}

if (!process.argv.includes('--no-shots')) {
  await mkdir(shots, { recursive: true });
  for (const [label, options] of [['desktop', {}], ['phone', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }]]) {
    await test(`screenshots ${label}`, async () => {
      const { page, context } = await open(options);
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
      await context.close();
    });
  }
}

await test('no console errors, failed or external requests', async () => assert.deepEqual([...new Set(problems)], []));
await browser.close();
server.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
