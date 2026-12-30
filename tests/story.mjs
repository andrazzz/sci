// The opening film, the seven fragments with their diary and ending, and the calmer first screen.
import assert from 'node:assert/strict';
import { read, until, settle, frames, scrollTo, phone, flat, openMore } from './harness.mjs';
import { FILM, FRAGMENTS, DIARY, ENDING, ENDING_LAST, AFTERWARDS } from '../js/data/story.js';

const TOTAL = FILM.reduce((sum, [, , s]) => sum + s, 0);
const filming = (page) => read(page, () => window.__mreza.state.film);
const found = (page) => read(page, () => window.__mreza.mystery.found);
const has = (page, id) => until(page, `window.__mreza.mystery.found.includes('${id}')`);
const hold = (page, on = true) => page.evaluate((on) => window.__mreza.hold(on), on);
/** Run the page's own clock by hand. */
const run = (page, seconds, dt = 0.1) => page.evaluate(([s, dt]) => { for (let i = 0; i < Math.round(s / dt); i++) window.__mreza.film(dt); }, [seconds, dt]);
const ready = (page) => until(page, () => window.__mreza.three.uniforms.uIntro.value === 1);
const touching = async (context, page) => {
  const cdp = await context.newCDPSession(page);
  return (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y }] });
};
const centre = async (page, selector) => { const b = await page.locator(selector).boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
/** Mean and near-white share of what is on screen. */
const light = async (page) => {
  const shot = (await page.screenshot()).toString('base64');
  return page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const c = document.createElement('canvas');
    c.width = 144; c.height = 90;
    const g = c.getContext('2d');
    g.drawImage(image, 0, 0, 144, 90);
    const d = g.getImageData(0, 0, 144, 90).data;
    let sum = 0, white = 0;
    for (let i = 0; i < d.length; i += 4) {
      const v = (d[i] * 0.21 + d[i + 1] * 0.72 + d[i + 2] * 0.07) / 255;
      sum += v; white += v > 0.9;
    }
    return { mean: sum / (144 * 90), white: white / (144 * 90) };
  }, shot);
};

export async function filmTests({ open, test }) {
  const first = (options = {}, extra = {}) => open(options, { film: true, ...extra });

  await test('first visit: the film runs through its six captions and ends on the assembled brain', async () => {
    const { page, context } = await first({ deviceScaleFactor: 1 }); // its light is measured
    assert.equal(await filming(page), true);
    assert.equal(await page.isVisible('#film-skip'), true);
    assert.equal(await page.getAttribute('#film-skip', 'aria-label'), 'Preskoči uvodni film');
    assert.equal(await page.isVisible('#title'), false);
    assert.ok(TOTAL >= 12 && TOTAL <= 18, `${TOTAL} s`);
    await hold(page);
    let at = 0;
    for (const [id, text, seconds] of FILM) {
      await page.evaluate((t) => window.__mreza.cinema.seek(t), at + seconds / 2);
      await run(page, 0.05, 0.05);
      assert.equal(await page.textContent('#film-line'), text);
      assert.equal(await page.getAttribute('#film-line', 'data-id'), id);
      const lit = await light(page);
      assert.ok(lit.mean < 0.6 && lit.white < 0.08, `${id}: a white screen ${JSON.stringify(lit)}`);
      at += seconds;
    }
    await run(page, 3);
    assert.equal(await filming(page), false);
    assert.equal(await page.isVisible('#title'), true);
    assert.equal(await page.isVisible('#film'), false);
    assert.equal(await read(page, () => window.__mreza.cinema.stage), null);
    await hold(page, false);
    await ready(page);
    await frames(page, 3);
    await context.close();
  });

  const ways = {
    'the button': (page) => page.click('#film-skip'),
    'Escape': (page) => page.keyboard.press('Escape'),
    'a click anywhere': (page) => page.mouse.click(300, 300),
    'the wheel': (page) => page.mouse.wheel(0, 200),
    'a scrolling key': (page) => page.keyboard.press('PageDown'),
    'Enter on the focused button': (page) => page.keyboard.press('Enter'),
  };
  await test('every way out skips it at once and leaves a working page', async () => {
    for (const [name, way] of Object.entries(ways)) {
      const { page, context } = await first();
      assert.equal(await filming(page), true, name);
      await way(page);
      await until(page, () => !window.__mreza.state.film);
      assert.equal(await page.isVisible('#title'), true, name);
      assert.equal(await read(page, () => window.scrollY), 0, name);
      await ready(page);
      await context.close();
    }
  });

  await test('on a phone a swipe or a tap skips it', async () => {
    for (const swipe of [true, false]) {
      const { page, context } = await first(phone);
      assert.equal(await filming(page), true);
      if (swipe) {
        const touch = await touching(context, page);
        await touch('touchStart', 200, 500);
        for (let y = 480; y > 300; y -= 40) await touch('touchMove', 200, y);
        await touch('touchEnd');
      } else await page.tap('#film-skip');
      await until(page, () => !window.__mreza.state.film);
      await context.close();
    }
  });

  await test('a second visit starts at the brain, with a button to play it again', async () => {
    const { page, context } = await first();
    await page.click('#film-skip');
    await page.reload();
    await page.waitForSelector('html.ready');
    assert.equal(await filming(page), false);
    assert.equal(await page.isVisible('#film-again'), true);
    await page.click('#film-again');
    assert.equal(await filming(page), true);
    assert.equal(await page.textContent('#film-line'), FILM[0][1]);
    await page.keyboard.press('Escape');
    assert.equal(await filming(page), false);
    assert.equal(await read(page, () => document.activeElement.id), 'film-again');
    await context.close();
  });

  await test('everything built for the film is released after it, every time', async () => {
    const { page, context } = await first();
    await page.click('#film-skip');
    await ready(page);
    await settle(page, 1500);
    const geometries = () => read(page, () => window.__mreza.three.geometries());
    const before = await geometries();
    for (let i = 0; i < 2; i++) {
      await page.click('#film-again');
      await hold(page);
      for (const t of [2, 8, 11, 15.5]) { await page.evaluate((t) => window.__mreza.cinema.seek(t), t); await run(page, 0.05, 0.05); }
      assert.ok(await geometries() > before);
      await page.keyboard.press('Escape');
      await hold(page, false);
      await frames(page, 3);
      assert.equal(await geometries(), before);
    }
    await context.close();
  });

  await test('the skip button works before the page\'s script has arrived, and is remembered', async () => {
    const { page, context } = await first();
    await page.click('#film-skip');
    await context.route('**/js/main.js', async (route) => { await new Promise((r) => setTimeout(r, 4000)); await route.continue(); });
    const late = await context.newPage();
    await late.evaluate(() => {});
    await page.evaluate(() => localStorage.removeItem('mreza-film'));
    await late.goto(page.url(), { waitUntil: 'commit' });
    await late.locator('#film-skip').click();
    assert.equal(await late.isVisible('#title'), true);
    await late.waitForSelector('html.ready');
    assert.equal(await late.evaluate(() => window.__mreza.state.film), false);
    assert.equal(await late.evaluate(() => localStorage.getItem('mreza-film')), '1');
    await context.close();
  });

  await test('a link to a section skips the film', async () => {
    const { page, context } = await first({}, { query: '?q=high#journeys' });
    assert.equal(await filming(page), false);
    assert.equal(await page.isVisible('#journeys-title'), true);
    await context.close();
  });

  await test('with sound on the score follows the film; the sound button does not skip', async () => {
    const { page, context } = await first();
    await page.click('#film-sound');
    await until(page, () => window.__mreza.audio.on);
    assert.equal(await filming(page), true);
    await page.evaluate(() => {
      const score = window.__mreza.audio.score;
      window.cues = [];
      const cue = score.cue;
      score.cue = (t, i) => { window.cues.push(i); cue.call(score, t, i); };
    });
    await hold(page);
    await run(page, TOTAL - 0.5, 0.25);
    assert.deepEqual(await read(page, () => window.cues), [1, 2, 3, 4, 5]);
    await context.close();
  });

  await test('reduced motion: still pictures with the same lines, one after another', async () => {
    const { page, context } = await first({ reducedMotion: 'reduce' });
    assert.equal(await read(page, () => window.__mreza.cinema.still), true);
    await hold(page);
    const seen = [];
    for (let i = 0; i < 80 && await filming(page); i++) {
      const text = await page.textContent('#film-line');
      if (seen.at(-1) !== text) seen.push(text);
      await run(page, 0.5, 0.25);
    }
    assert.deepEqual(seen, FILM.map((f) => f[1]));
    assert.equal(await filming(page), false);
    await context.close();
  });

  await test('without WebGL there is no film and no button for it', async () => {
    const { page, context } = await first({}, flat);
    assert.equal(await filming(page), false);
    assert.equal(await page.isVisible('#title'), true);
    assert.equal(await page.isVisible('#film'), false);
    assert.equal(await page.isVisible('#film-again'), false);
    await context.close();
  });

  await test('with storage blocked it still plays and can be skipped', async () => {
    const { page, context } = await first({}, { init: () => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } }); } });
    assert.equal(await filming(page), true);
    await page.click('#film-skip');
    assert.equal(await filming(page), false);
    await context.close();
  });
}

const openDiary = async (page) => { await page.click('#diary'); await page.waitForSelector('#diary-dialog[open]'); };
const spoilers = (page) => page.evaluate((lines) => lines.filter((line) => document.body.textContent.includes(line)),
  [...FRAGMENTS.map((f) => f.text), ...ENDING, ...ENDING_LAST, AFTERWARDS]);
const press = async (locator, key = 'Enter') => { await locator.focus(); await locator.press(key); };

/** The fragments that need the 3D brain: the storm, the ride and the lullaby. */
export async function solidFragments({ open, test }) {
  const { page, context } = await open();
  await ready(page);
  const forget = () => page.evaluate(() => window.__mreza.mystery.reset());
  const charge = async (seconds) => { await run(page, seconds, 0.1); };
  // Software rendering is slow: the storm is run out by hand instead of being waited for.
  const after = async () => {
    await hold(page);
    await run(page, 6, 0.25);
    await hold(page, false);
  };

  await test('nothing of the story is on the page before it is found', async () => {
    assert.deepEqual(await spoilers(page), []);
    await openDiary(page);
    assert.deepEqual(await spoilers(page), []);
    assert.equal(await page.locator('#diary-dialog li.lost').count(), 7);
    for (const f of FRAGMENTS) assert.ok(!(await page.textContent('#diary-dialog')).includes(f.name), f.name);
    await page.keyboard.press('Escape');
  });

  await test('d1: a weak storm is not enough, a full one by mouse is', async () => {
    await hold(page);
    const at = await centre(page, '#storm');
    await page.mouse.move(at.x, at.y); await page.mouse.down(); await charge(1.2); await page.mouse.up();
    assert.deepEqual(await found(page), []);
    await run(page, 6, 0.25); await page.waitForTimeout(3400);
    await page.mouse.down(); await charge(2.8); await page.mouse.up();
    await has(page, 'd1');
    await after();
  });

  await test('d1: by keyboard, and a screen reader\'s click counts too', async () => {
    await forget(); await hold(page); await run(page, 6, 0.25); await page.waitForTimeout(3400);
    await page.locator('#storm').focus(); await page.keyboard.down('Space'); await charge(2.8); await page.keyboard.up('Space');
    await has(page, 'd1');
    await after(); await forget(); await hold(page); await run(page, 6, 0.25); await page.waitForTimeout(3400);
    await page.evaluate(() => document.getElementById('storm').click());
    await has(page, 'd1');
    await after();
  });

  await test('the finding is shown, counted, offered for reading and never a flash', async () => {
    // The notice closes itself after 14 s; a software-rendered screenshot can take longer. Focus keeps it.
    await page.evaluate(() => {
      const toast = document.querySelector('.toast');
      const keep = () => { if (!toast.hidden) toast.querySelector('button')?.focus(); };
      new MutationObserver(keep).observe(toast, { attributes: true, childList: true });
      keep();
    });
    await page.waitForSelector('canvas.celebrate', { state: 'attached' });
    // Scene held: a slow software-rendered screenshot would outlast the notice's 14 seconds.
    await hold(page);
    const lit = await light(page);
    await hold(page, false);
    assert.ok(lit.mean < 0.6 && lit.white < 0.08, JSON.stringify(lit));
    await page.waitForSelector('.toast:not([hidden])');
    assert.match(await page.textContent('.toast'), /Drobec najden\. 1\/7/);
    assert.equal(await page.locator('canvas.celebrate').count(), 0);
    assert.equal((await page.textContent('#diary b')).trim(), '1/7');
    await page.click('.toast .primary');
    assert.ok((await page.textContent('#diary-dialog li.found')).includes(FRAGMENTS[0].text));
    assert.equal(await page.textContent('.diary-progress'), DIARY.progress[1]);
    await page.keyboard.press('Escape');
  });

  const boat = async (how) => {
    await scrollTo(page, 'journeys');
    await how(page.locator('.journey-pick', { hasText: 'čoln' }));
    await how(page.locator('#journey-ride'));
    await until(page, () => window.__mreza.state.ride);
    await hold(page);
  };
  await test('d3: leaving the boat early does not count; riding to its end does (mouse)', async () => {
    await boat((l) => l.click());
    await run(page, 2, 0.1);
    await page.click('#ride-leave');
    assert.ok(!(await found(page)).includes('d3'));
    await hold(page, false);
    await boat((l) => l.click());
    await page.evaluate(() => { for (let i = 0; i < 600 && !window.__mreza.ride.arrived; i++) window.__mreza.film(0.1); });
    await has(page, 'd3');
    await run(page, 6, 0.25);
    await hold(page, false);
  });

  await test('d3: the same by keyboard', async () => {
    await forget();
    await boat((l) => press(l));
    await page.evaluate(() => { for (let i = 0; i < 600 && !window.__mreza.ride.arrived; i++) window.__mreza.film(0.1); });
    await has(page, 'd3');
    await run(page, 6, 0.25);
    await hold(page, false);
  });

  const playMode = async () => {
    await scrollTo(page, 'brain');
    await openMore(page);
    await page.click('#play');
    await until(page, () => window.__mreza.state.play);
    await settle(page, 2500);
  };
  /** A point in each third of the brain as it is on screen. */
  const thirds = () => page.evaluate(() => {
    const t = window.__mreza.three, all = [];
    for (let i = 0; ; i++) { let p; try { p = t.positionOf(i); } catch { break; } all.push(t.project(...p, {})); }
    const top = Math.min(...all.map((p) => p.y)), bottom = Math.max(...all.map((p) => p.y));
    return [0.17, 0.5, 0.83].map((share) => {
      const y = top + (bottom - top) * share;
      // The neuron nearest the middle of the brain at that height.
      const mid = all.reduce((s, p) => s + p.x, 0) / all.length;
      const best = all.filter((p) => Math.abs(p.y - y) < (bottom - top) * 0.08).sort((a, b) => Math.abs(a.x - mid) - Math.abs(b.x - mid))[0];
      return { x: best?.x ?? mid, y: best?.y ?? y };
    });
  });

  await test('d6: by physical keys; a slow tune or a wrong order does not count', async () => {
    await playMode();
    for (const k of ['q', 'a', 'q', 'z']) await page.keyboard.press(k);
    for (const k of ['q', 'q', 'a']) await page.keyboard.press(k);
    await page.waitForTimeout(2300);
    await page.keyboard.press('z');
    assert.ok(!(await found(page)).includes('d6'));
    for (const k of ['q', 'w', 's', 'x']) await page.keyboard.press(k);
    await has(page, 'd6');
    await page.keyboard.press('Escape');
  });

  await test('d6: by mouse in the three thirds; dragging over neurons does not count', async () => {
    await forget();
    await playMode();
    // Scene held and the camera run to rest, so the brain stays where it was measured; this also keeps
    // the clicks less than 2 s apart on software rendering.
    await hold(page);
    await run(page, 4, 0.1);
    const [high, mid, low] = await thirds();
    await page.mouse.move(high.x, high.y); await page.mouse.down();
    await page.mouse.move(mid.x, mid.y, { steps: 4 }); await page.mouse.move(low.x, low.y, { steps: 4 });
    await page.mouse.up();
    assert.ok(!(await found(page)).includes('d6'));
    for (const p of [high, high, mid, low]) await page.mouse.click(p.x, p.y);
    await has(page, 'd6');
    await hold(page, false);
    await page.keyboard.press('Escape');
  });

  await context.close();

  await test('d1 and d6 by touch on a phone', async () => {
    const { page, context } = await open(phone);
    await ready(page);
    const touch = await touching(context, page);
    const at = await centre(page, '#storm');
    await hold(page);
    await touch('touchStart', at.x, at.y);
    await run(page, 2.8, 0.1);
    await touch('touchEnd');
    await has(page, 'd1');
    await run(page, 6, 0.25);
    await hold(page, false);
    await openMore(page);
    await page.locator('#play').tap();
    await until(page, () => window.__mreza.state.play);
    await settle(page, 2500);
    const points = await page.evaluate(() => {
      const t = window.__mreza.three, all = [];
      for (let i = 0; ; i++) { let p; try { p = t.positionOf(i); } catch { break; } all.push(t.project(...p, {})); }
      const top = Math.min(...all.map((p) => p.y)), bottom = Math.max(...all.map((p) => p.y));
      return [0.2, 0.5, 0.8].map((s) => ({ x: innerWidth / 2, y: top + (bottom - top) * s }));
    });
    for (const p of [points[0], points[0], points[1], points[2]]) await page.touchscreen.tap(p.x, p.y);
    await has(page, 'd6');
    await context.close();
  });
}

/** The fragments that live in the flat parts of the page. */
export async function flatFragments({ open, test }) {
  const fresh = async (options = {}, at) => {
    const made = await open(options, flat);
    if (at) await scrollTo(made.page, at);
    return made;
  };
  const amygdala = (page) => page.locator('.structure', { hasText: 'Amigdala' });
  const atlasWays = {
    mouse: [{}, async (page) => { await amygdala(page).click(); assert.ok(!(await found(page)).includes('d2'), 'the automatic depth counted'); await page.fill('#depth', '90'); }],
    keyboard: [{}, async (page) => { await press(amygdala(page)); await press(page.locator('#depth'), 'End'); }],
    'keyboard, depth first': [{}, async (page) => { await press(page.locator('#depth'), 'End'); await press(amygdala(page)); }],
    touch: [phone, async (page) => {
      await amygdala(page).tap();
      // The card covers the slider on a phone: close it, then go deeper.
      await page.locator('#card .close').tap();
      await page.locator('#depth').evaluate((n) => n.scrollIntoView({ block: 'center', behavior: 'instant' }));
      const c = await page.locator('#depth').boundingBox();
      await page.touchscreen.tap(c.x + c.width - 3, c.y + c.height / 2);
    }],
  };
  const molecule = (page) => page.locator('.molecule', { hasText: 'Endorfini' });
  const synapseWays = {
    mouse: [{}, async (page) => {
      await molecule(page).click();
      await scrollTo(page, 'synapse', 0.6);
      await page.fill('#strength', '90');
      assert.ok(!(await found(page)).includes('d4'), '90 % was enough');
      await page.fill('#strength', '95');
    }],
    keyboard: [{}, async (page) => { await press(molecule(page)); await scrollTo(page, 'synapse', 0.6); await press(page.locator('#strength'), 'End'); }],
    touch: [phone, async (page) => {
      await scrollTo(page, 'synapse', 0.6);
      const b = await page.locator('#strength').boundingBox();
      await page.touchscreen.tap(b.x + b.width - 3, b.y + b.height / 2);
      assert.ok(!(await found(page)).includes('d4'));
      await molecule(page).tap();
    }],
  };
  const chip = (page, name) => page.locator('#memory-list button', { hasText: new RegExp(`^${name}$`) });
  const tune = ['Mačka Sol', 'Velika žarnica', 'Svetilnik'];
  const memoryWays = {
    mouse: [{}, async (page) => {
      for (const n of ['Mačka Sol', 'Velika žarnica', 'Katran', 'Svetilnik']) await chip(page, n).click();
      assert.ok(!(await found(page)).includes('d5'), 'a choice in between was ignored');
      for (const n of tune) await chip(page, n).click();
    }],
    keyboard: [{}, async (page) => { for (const n of tune) await press(chip(page, n)); }],
    touch: [phone, async (page) => { for (const n of tune) await chip(page, n).tap(); }],
  };
  const nightWays = {
    mouse: [{}, async (page) => {
      // Playing the night by itself does not count.
      await page.evaluate(() => { window.__mreza.night.set(440); });
      await page.waitForTimeout(2600);
      assert.ok(!(await found(page)).includes('d7'));
      const b = await page.locator('#hypnogram').boundingBox();
      await page.mouse.click(b.x + 50 + (b.width - 58) * 452 / 480, b.y + b.height / 2);
    }],
    keyboard: [{}, async (page) => {
      await page.evaluate(() => window.__mreza.night.set(434));
      await page.locator('#night-range').focus();
      for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
    }],
    touch: [phone, async (page) => {
      await page.locator('#hypnogram').evaluate((n) => n.scrollIntoView({ block: 'center' }));
      const b = await page.locator('#hypnogram').boundingBox();
      await page.touchscreen.tap(b.x + 50 + (b.width - 58) * 452 / 480, b.y + b.height / 2);
    }],
  };
  for (const [id, section, ways] of [['d2', 'regions', atlasWays], ['d4', 'chem', synapseWays], ['d5', 'memory', memoryWays], ['d7', 'night', nightWays]]) {
    await test(`${id}: found with ${Object.keys(ways).join(', ')}`, async () => {
      for (const [name, [options, way]] of Object.entries(ways)) {
        const { page, context } = await fresh(options, section);
        await way(page);
        await has(page, id).catch(() => assert.fail(`${name}: not found`));
        assert.deepEqual(await found(page), [id], name);
        await context.close();
      }
    });
  }

  await test('d5: the song is written under the lullaby memory', async () => {
    const { page, context } = await fresh({}, 'memory');
    await chip(page, 'Uspavanka').click();
    assert.equal(await page.textContent('#trail .song'), 'Dvakrat visoko, enkrat na sredi, enkrat čisto nizko.');
    await context.close();
  });

  await test('d7: moving away within two seconds does not count', async () => {
    const { page, context } = await fresh({}, 'night');
    await page.fill('#night-range', '450');
    await page.waitForTimeout(600);
    await page.fill('#night-range', '100');
    await page.waitForTimeout(2200);
    assert.deepEqual(await found(page), []);
    await context.close();
  });

  await test('without WebGL: the storm, the lullaby and the boat can still be found', async () => {
    const { page, context } = await fresh();
    await hold(page, false);
    await page.locator('#storm').focus();
    await page.keyboard.down('Space');
    await page.waitForTimeout(3600);
    await page.keyboard.up('Space');
    await has(page, 'd1');
    await openMore(page);
    await page.click('#play');
    await page.waitForSelector('.pads[open]');
    for (const k of ['q', 'q', 'a', 'z']) await page.keyboard.press(k);
    await has(page, 'd6');
    await page.keyboard.press('Escape');
    await scrollTo(page, 'journeys');
    await page.locator('.journey-pick', { hasText: 'čoln' }).click();
    const steps = await page.locator('#ticks .tick').count();
    for (let i = 1; i < steps; i++) await page.click('#journey-next');
    await has(page, 'd3');
    await context.close();
  });
}

const stored = (value) => ({ init: `try { if (!sessionStorage.getItem('set')) { localStorage.setItem('mreza-diary', ${JSON.stringify(value)}); sessionStorage.setItem('set', '1'); } } catch {}`, tolerate: /WebGL/, gpu: false });
const flatStored = (value) => ({ init: `(${flat.init.toString()})(); ${stored(value).init}`, tolerate: /WebGL/, gpu: false });
const all = FRAGMENTS.map((f) => f.id);

export async function diaryTests({ open, test }) {
  await test('the main button opens the diary with its introduction; hints open one at a time and are kept', async () => {
    const { page, context } = await open({}, flat);
    await page.click('#find');
    await page.waitForSelector('#diary-dialog[open]');
    assert.ok((await page.textContent('#diary-dialog')).includes(DIARY.intro));
    assert.equal(await page.textContent('.diary-progress'), DIARY.progress[0]);
    for (const [i, f] of FRAGMENTS.entries()) {
      const item = page.locator(`#diary-dialog [data-id="${f.id}"]`);
      for (let k = 0; k < 3; k++) {
        assert.equal(await item.locator('.hint-list p:not(.hint-flat)').count(), k);
        await (i % 2 ? press(item.locator('.hint-button')) : item.locator('.hint-button').click());
        assert.equal(await item.locator('.hint-list p:not(.hint-flat)').nth(k).textContent(), f.hints[k]);
      }
      assert.equal(await item.locator('.hint-button').count(), 0);
    }
    await page.keyboard.press('Escape');
    assert.equal(await read(page, () => document.activeElement.id), 'find');
    await page.reload();
    await page.waitForSelector('html.ready');
    assert.equal(await read(page, () => window.__mreza.mystery.hints.d7), 3);
    await context.close();
  });

  await test('progress is saved, a returning visitor is welcomed, and it can be forgotten', async () => {
    const { page, context } = await open({}, flatStored(JSON.stringify({ v: 1, found: ['d2', 'd5'], intro: true })));
    assert.equal((await page.textContent('#diary b')).trim(), '2/7');
    assert.ok((await page.textContent('.resume')).includes(DIARY.back(2)));
    await page.click('.resume button:has-text("Začni znova")');
    assert.ok((await page.textContent('#diary-dialog')).includes(DIARY.confirm));
    await page.click('.confirm .keep');
    assert.equal(await page.locator('#diary-dialog li.found').count(), 2);
    await page.click('#diary-dialog .restart');
    await press(page.locator('.confirm .forget'));
    assert.ok((await page.textContent('#diary-dialog')).includes(DIARY.forgotten));
    assert.equal((await page.textContent('#diary b')).trim(), '0/7');
    await page.reload();
    await page.waitForSelector('html.ready');
    assert.deepEqual(await found(page), []);
    assert.equal(await page.locator('.resume').count(), 0);
    await context.close();
  });

  await test('damaged storage starts anew without errors', async () => {
    for (const bad of ['{{{', '"text"', 'null', '{"found":"d1"}', '{"found":["x",7,"d3"],"hints":{"d1":99,"d2":"a"}}']) {
      const { page, context } = await open({}, flatStored(bad));
      assert.deepEqual(await found(page), bad.includes('d3') ? ['d3'] : [], bad);
      await openDiary(page);
      assert.equal(await page.locator('#diary-dialog li').count(), 7);
      await context.close();
    }
  });

  await test('with storage blocked the hunt works and the diary says it will not remember', async () => {
    const { page, context } = await open({}, { init: `(${flat.init.toString()})(); Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });`, tolerate: /WebGL/, gpu: false });
    await page.evaluate(() => window.__mreza.mystery.find('d1'));
    await openDiary(page);
    assert.ok((await page.textContent('#diary-dialog')).includes(DIARY.unsaved));
    assert.equal(await page.locator('#diary-dialog li.found').count(), 1);
    await context.close();
  });

  for (const [label, options] of [['desktop', {}], ['phone', phone], ['reduced motion', { reducedMotion: 'reduce' }]]) {
    await test(`7/7 opens the hidden ending, step by step (${label})`, async () => {
      const { page, context } = await open(options, flatStored(JSON.stringify({ v: 1, found: all, intro: true })));
      assert.ok((await page.textContent('#end')).includes(AFTERWARDS));
      await openDiary(page);
      assert.equal(await page.textContent('.diary-progress'), DIARY.progress[7]);
      await press(page.locator('#diary-dialog .assemble'));
      await page.waitForSelector('#ending[open]');
      for (const [i, line] of ENDING.entries()) {
        assert.ok((await page.textContent('#ending .ending-words')).includes(line), line);
        if (i === 6) assert.ok(await page.locator('#ending .ending-real [data-src="64"]').count());
        await press(page.locator('#ending-next'));
      }
      for (const line of ENDING_LAST) assert.ok((await page.textContent('#ending .ending-words')).includes(line), line);
      assert.equal(await page.locator('#ending-next').count(), 0);
      const lit = await light(page);
      assert.ok(lit.mean < 0.6 && lit.white < 0.08, JSON.stringify(lit));
      assert.equal(await page.evaluate(() => document.querySelector('#ending .ending-row button').textContent), 'Preberi še enkrat');
      await page.click('#ending .ending-row button:has-text("Preberi še enkrat")');
      assert.ok((await page.textContent('#ending .ending-words')).includes(ENDING[0]));
      await page.keyboard.press('Escape');
      await until(page, () => !document.getElementById('ending'));
      await page.evaluate(() => window.__mreza.mystery.reset());
      assert.ok(!(await page.textContent('#end')).includes(AFTERWARDS));
      await context.close();
    });
  }
}

export async function firstScreenTests({ open, test }) {
  for (const [label, options] of [['desktop', {}], ['phone', phone]]) {
    await test(`first screen (${label}): little on it, everything old behind "Več", also by keyboard`, async () => {
      const { page, context } = await open(options);
      await ready(page);
      const visible = await page.evaluate(() => [...document.querySelectorAll('header button, #brain button')]
        .filter((b) => b.checkVisibility({ visibilityProperty: true })).map((b) => b.id));
      const expected = ['diary', 'find', 'storm', 'more', 'film-again', 'sound', ...(label === 'phone' ? ['stations'] : [])];
      assert.deepEqual(visible.sort(), expected.sort());
      for (const hidden of ['.count-line', '.legend']) assert.equal(await page.isVisible(`#brain ${hidden}`), false, hidden);
      await press(page.locator('#more'));
      await page.waitForSelector('#more-panel:not([hidden])');
      for (const id of ['#play', '#more-panel [data-fire]', '#explore', '#how']) assert.equal(await page.isVisible(id), true, id);
      await press(page.locator('#how'));
      assert.equal(await page.isVisible('#brain .legend'), true);
      assert.equal(await page.isVisible('#brain .count-line [data-src="29"]'), true);
      const out = await page.evaluate(() => [...document.querySelectorAll('header button, #more-panel button, #brain .actions button')]
        .filter((b) => { const r = b.getBoundingClientRect(); return r.width && (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1); }).map((b) => b.id || b.textContent));
      assert.deepEqual(out, []);
      await page.keyboard.press('Escape');
      assert.equal(await page.isVisible('#more-panel'), false);
      assert.equal(await read(page, () => document.activeElement.id), 'more');
      await press(page.locator('#more'));
      const before = await read(page, () => window.__mreza.three.stats.waves);
      await press(page.locator('#more-panel [data-fire]'));
      await until(page, `window.__mreza.three.stats.waves > ${before}`);
      await press(page.locator('#more'));
      await press(page.locator('#explore'));
      assert.equal(await read(page, () => window.__mreza.state.explore), true);
      await page.keyboard.press('Escape');
      assert.equal(await read(page, () => document.activeElement.id), 'more');
      await context.close();
    });
  }
}
