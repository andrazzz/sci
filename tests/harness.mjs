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
const launch = () => chromium.launch({ env, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

// What Playwright says when the browser or the page process is gone.
const CRASH = /has been closed|crashed|Browser closed/i;

/** One group of tests: its own browser, so groups can run side by side. */
export function createGroup(name, base, { only, log }) {
  let browser = null;
  const result = { passed: 0, failed: 0 };
  const problems = [];

  /** Load the site. `init` runs in the page before anything else; `tolerate` skips expected console messages. */
  async function load(options, { query, init, tolerate, film }) {
    if (!browser?.isConnected()) browser = await launch(); // one crash must not fail the rest
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...options });
    // The opening film has its own tests; every other visitor has seen it already.
    if (!film) await ctx.addInitScript(() => { try { localStorage.setItem('mreza-film', '1'); } catch { /* blocked on purpose */ } });
    if (init) await ctx.addInitScript(init);
    const page = await ctx.newPage();
    page.setDefaultTimeout(120000);
    const report = (text) => { if (!tolerate?.test(text)) problems.push(text); };
    page.on('console', (m) => { if (m.type() === 'error') report(`console: ${m.text()}`); });
    page.on('pageerror', (e) => report(`page: ${e.message}`));
    page.on('requestfailed', (r) => report(`request failed: ${r.url()} ${r.failure()?.errorText}`));
    page.on('console', (m) => { if (m.type() === 'warning' && /font|shader|WebGL/i.test(m.text()) && !/GPU stall|ReadPixels|CONTEXT_LOST|unavailable/.test(m.text())) log(`      warning: ${m.text().slice(0, 300)}`); });
    page.on('request', (r) => { if (!r.url().startsWith(base) && !r.url().startsWith('data:')) report(`external: ${r.url()}`); });
    page.on('response', (r) => { if (r.status() >= 400) report(`http ${r.status()}: ${r.url()}`); });
    await page.goto(base + query);
    await page.waitForSelector('html.ready');
    return { page, context: ctx };
  }

  // This server has no system fonts, and Chromium sometimes dies while it starts or opens a page.
  // Only that is tried again, and said out loud. A test that has begun is never repeated.
  async function open(options = {}, { query = '?q=high', init, tolerate, film } = {}) {
    for (let attempt = 1; ; attempt++) {
      const before = problems.length;
      try { return await load(options, { query, init, tolerate, film }); }
      catch (error) {
        if (attempt === 3 || !CRASH.test(error.message)) throw error;
        log(`RETRY [${name}] the browser crashed while starting or opening the page (attempt ${attempt} of 3): ${error.message.split('\n')[0]}`);
        problems.length = before;
        await browser?.close().catch(() => {});
        browser = null;
      }
    }
  }

  async function test(title, fn) {
    if (only && !title.includes(only) && !name.includes(only)) return;
    const started = Date.now();
    const seconds = () => `${((Date.now() - started) / 1000).toFixed(0)} s`;
    try { await fn(); result.passed++; log(`ok    [${name}] ${title} (${seconds()})`); }
    catch (e) { result.failed++; log(`FAIL  [${name}] ${title} (${seconds()})\n      ${e.message.split('\n').join('\n      ')}`); }
  }

  return {
    name, open, test, problems, result,
    close: async () => { await browser?.close(); },
  };
}

export const read = (page, expr) => page.evaluate(expr);
export const until = (page, expr) => page.waitForFunction(expr, null, { polling: 200 });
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
  init: () => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...a) { return type.startsWith('webgl') ? null : get.call(this, type, ...a); };
  },
  tolerate: /WebGL/,
};
