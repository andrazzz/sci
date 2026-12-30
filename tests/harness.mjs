// Shared by the test groups: a static server, Chromium with software WebGL and a tiny test runner.
import { createServer } from 'node:http';
import { readFile, writeFile, mkdtemp } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

export const root = fileURLToPath(new URL('..', import.meta.url));
export const shots = join(root, 'screenshots');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };

export async function startServer() {
  const server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^\/+/, '') || 'index.html';
    try {
      const body = await readFile(join(root, path));
      res.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' });
      res.end(body);
    } catch { res.writeHead(404); res.end(); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { base: `http://127.0.0.1:${server.address().port}/`, close: () => server.close() };
}

// A bare server has no system fonts and Chromium crashes without any: give it ours.
const env = { ...process.env };
if (!existsSync('/etc/fonts/fonts.conf')) {
  const dir = await mkdtemp(join(tmpdir(), 'mreza-fonts-'));
  env.FONTCONFIG_FILE = join(dir, 'fonts.conf');
  await writeFile(env.FONTCONFIG_FILE, `<fontconfig><dir>${join(root, 'vendor/fonts')}</dir><cachedir>${dir}</cachedir></fontconfig>`);
}
// Two kinds of browser. Pages without the 3D scene run with no GPU at all: drawing their flat canvases
// through the software GPU made every frame tens of times dearer and starved everything beside them.
const ARGS = {
  solid: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  flat: ['--disable-gpu'],
};
const launch = (kind) => chromium.launch({ env, args: ARGS[kind] });

// Every page counts its frames: a wait gives up on lack of progress, not on the time of the clock.
const BEAT = () => { let n = 0; const beat = () => { window.__beat = ++n; requestAnimationFrame(beat); }; requestAnimationFrame(beat); };
const SLICE = 30000, PATIENCE = { frames: 900, ms: 120000 }, CAP = 900000;

// What Playwright says when the browser or the page process is gone.
const CRASH = /has been closed|crashed|Browser closed/i;

/**
 * One group of tests: its own browsers, so groups can run side by side.
 * `sharp`: the picture itself is tested, so 3D pages keep their full canvas; elsewhere it has a quarter
 * of the pixels (the layout is the same). `part` = [k, n]: run every n-th test, for independent ones.
 */
export function createGroup(name, base, { only, log, sharp = false, part = null }) {
  const browsers = {};
  let ordinal = 0;
  const closeAll = async () => { for (const kind of Object.keys(browsers)) { await browsers[kind].close().catch(() => {}); delete browsers[kind]; } };
  const result = { passed: 0, failed: 0 };
  const problems = [];

  /** Load the site. `init` runs in the page before anything else; `tolerate` skips expected console messages. */
  async function load(options, { query, init, tolerate, film, gpu = true }) {
    const kind = gpu ? 'solid' : 'flat';
    if (!browsers[kind]?.isConnected()) browsers[kind] = await launch(kind); // one crash must not fail the rest
    const ctx = await browsers[kind].newContext({ viewport: { width: 1440, height: 900 }, ...(gpu && !sharp ? { deviceScaleFactor: 0.5 } : {}), ...options });
    ctx.setDefaultTimeout(CAP);
    await ctx.addInitScript(BEAT);
    // The opening film has its own tests; every other visitor has seen it already.
    if (!film) await ctx.addInitScript(() => { try { localStorage.setItem('mreza-film', '1'); } catch { /* blocked on purpose */ } });
    if (init) await ctx.addInitScript(init);
    const page = await ctx.newPage();
    const report = (text) => { if (!tolerate?.test(text)) problems.push(text); };
    page.on('console', (m) => { if (m.type() === 'error') report(`console: ${m.text()}`); });
    page.on('pageerror', (e) => report(`page: ${e.message}`));
    page.on('requestfailed', (r) => report(`request failed: ${r.url()} ${r.failure()?.errorText}`));
    page.on('console', (m) => { if (m.type() === 'warning' && /font|shader|WebGL/i.test(m.text()) && !/GPU stall|ReadPixels|CONTEXT_LOST|unavailable/.test(m.text())) log(`      warning: ${m.text().slice(0, 300)}`); });
    page.on('request', (r) => { if (!r.url().startsWith(base) && !r.url().startsWith('data:')) report(`external: ${r.url()}`); });
    page.on('response', (r) => { if (r.status() >= 400) report(`http ${r.status()}: ${r.url()}`); });
    await page.goto(base + query);
    await until(page, () => document.documentElement.classList.contains('ready'));
    return { page, context: ctx };
  }

  // This server has no system fonts, and Chromium sometimes dies while it starts or opens a page.
  // Only that is tried again, and said out loud. A test that has begun is never repeated.
  async function open(options = {}, { query = '?q=high', init, tolerate, film, gpu } = {}) {
    for (let attempt = 1; ; attempt++) {
      const before = problems.length;
      try { return await load(options, { query, init, tolerate, film, gpu }); }
      catch (error) {
        if (attempt === 3 || !CRASH.test(error.message)) throw error;
        log(`RETRY [${name}] the browser crashed while starting or opening the page (attempt ${attempt} of 3): ${error.message.split('\n')[0]}`);
        problems.length = before;
        await closeAll();
      }
    }
  }

  /** `always`: a check of the whole group, run by every part of it. */
  async function test(title, fn, { always = false } = {}) {
    if (only && !title.includes(only) && !name.includes(only)) return;
    if (part && !always && ordinal++ % part[1] !== part[0]) return;
    const started = Date.now();
    const seconds = () => `${((Date.now() - started) / 1000).toFixed(0)} s`;
    try { await fn(); result.passed++; log(`ok    [${name}] ${title} (${seconds()})`); }
    catch (e) { result.failed++; log(`FAIL  [${name}] ${title} (${seconds()})\n      ${e.message.split('\n').join('\n      ')}`); }
  }

  return {
    name, open, test, problems, result,
    close: closeAll,
  };
}

export const read = (page, expr) => page.evaluate(expr);
/**
 * Wait for a condition as long as the page keeps drawing: give up when it has drawn many frames (and a
 * long while has passed) without the condition coming true, or when it draws none at all.
 */
export async function until(page, expr, polling = 200) {
  const started = Date.now();
  const beat = () => page.evaluate(() => window.__beat ?? 0).catch(() => 0);
  let first = null;
  for (;;) {
    try { return await page.waitForFunction(expr, null, { polling, timeout: SLICE }); }
    catch (error) {
      if (error.name !== 'TimeoutError') throw error;
      const now = await beat();
      first ??= now;
      const long = Date.now() - started;
      if (long > CAP || (long > PATIENCE.ms && now - first > PATIENCE.frames) || (long > PATIENCE.ms && now === first)) throw error;
    }
  }
}
export const settle = (page, ms = 3500) => page.waitForTimeout(ms);
export const frames = (page, n = 2) => page.evaluate((n) => new Promise((done) => {
  const next = (k) => (k ? requestAnimationFrame(() => next(k - 1)) : done());
  next(n);
}), n);
export const scrollTo = async (page, id, offset = 0) => {
  await page.evaluate(([id, offset]) => window.scrollTo({ top: document.getElementById(id).offsetTop + offset * innerHeight, behavior: 'instant' }), [id, offset]);
  await page.waitForTimeout(150);
};
/** Open the menu "Več", where everything that left the first screen lives. */
export const openMore = async (page) => {
  if (await page.locator('#more-panel').isHidden()) await page.evaluate(() => document.getElementById('more').click());
};
export const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };

// Options for pages that test only the flat parts: without the 3D scene they run many times faster.
export const flat = {
  gpu: false,
  init: () => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...a) { return type.startsWith('webgl') ? null : get.call(this, type, ...a); };
  },
  tolerate: /WebGL/,
};
