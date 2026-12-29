// The three effects: the thought storm, playing the brain and riding a signal.
import assert from 'node:assert/strict';
import { read, until, settle, frames, scrollTo, phone, flat, openMore } from './harness.mjs';
import { CONNECTIONS } from '../js/data/connections.js';
import { JOURNEYS } from '../js/data/journeys.js';
import { cableRoad, journeyRoad } from '../js/ride-path.js';

const ready = (page) => until(page, () => window.__mreza.three.uniforms.uIntro.value === 1);
const uniform = (page, name) => page.evaluate((name) => window.__mreza.three.uniforms[name].value, name);
const flashes = (page) => read(page, () => window.__mreza.stormState.flashes);
const centre = async (page, selector) => { const b = await page.locator(selector).boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
const touching = async (context, page) => {
  const cdp = await context.newCDPSession(page);
  return (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y }] });
};
/** Mean and near-white share of what is on screen. */
const light = async (page) => {
  const shot = (await page.screenshot({ timeout: 120000 })).toString('base64');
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

export async function stormTests({ open, test }) {
  const { page, context } = await open();
  await ready(page);
  const spot = await read(page, () => window.__mreza.three.neuronOnScreen());

  await test('a short click still starts an ordinary wave, a drag still turns the brain', async () => {
    await page.mouse.click(spot.x, spot.y);
    await until(page, () => document.getElementById('signal-status').textContent.includes('Signal teče'));
    assert.equal(await flashes(page), 0);
    const yaw = await read(page, () => window.__mreza.three.view.yaw);
    await page.mouse.move(1000, 420); await page.mouse.down(); await page.mouse.move(1150, 425, { steps: 4 });
    await settle(page, 900);
    assert.equal(await read(page, () => window.__mreza.storm.charging), false);
    await page.mouse.up();
    assert.ok(Math.abs(await read(page, () => window.__mreza.three.view.yaw) - yaw) > 0.4);
    assert.equal(await flashes(page), 0);
  });

  let weak = 0;
  await test('holding the brain charges it; letting go breaks the storm and no wave', async () => {
    await page.evaluate(() => { document.getElementById('signal-status').textContent = ''; });
    await page.mouse.move(1000, 400); await page.mouse.down();
    await until(page, () => window.__mreza.stormState.charge > 0.15);
    assert.ok(await uniform(page, 'uCharge') > 0);
    await page.mouse.up();
    assert.equal(await flashes(page), 1);
    weak = await read(page, () => window.__mreza.stormState.strength);
    await frames(page, 2);
    assert.match(await page.textContent('#signal-status'), /Nevihta misli/);
    assert.ok(await read(page, () => window.__mreza.three.tempest.bolts) > 100, 'no lightning');
    await until(page, () => window.__mreza.three.uniforms.uBurst.value > 0.15);
    assert.ok(await uniform(page, 'uRainbow') > 0.2);
  });

  await test('no new storm while one is running (never more than three flashes a second), the brain reassembles', async () => {
    // Also when the storm lags behind the clock, as on a slow device.
    await page.evaluate(() => { window.__mreza.stormState.since = 1; });
    await page.mouse.down(); await settle(page, 700);
    assert.equal(await read(page, () => window.__mreza.storm.charging), false);
    await page.mouse.up();
    assert.equal(await flashes(page), 1);
    await until(page, () => window.__mreza.stormState.since < 0);
    await until(page, () => window.__mreza.three.uniforms.uBurst.value === 0 && window.__mreza.three.uniforms.uRainbow.value === 0);
  });

  await test('the longer the hold the stronger the storm, by button and keyboard; never a white screen', async () => {
    await page.focus('#storm');
    await page.keyboard.down('Space');
    await until(page, () => window.__mreza.stormState.charge >= 0.99);
    const full = await light(page);
    await page.keyboard.up('Space');
    assert.equal(await flashes(page), 2);
    const strong = await read(page, () => window.__mreza.stormState.strength);
    assert.ok(strong > 0.9 && strong > weak + 0.3, `${weak} → ${strong}`);
    await until(page, () => window.__mreza.stormState.since > 1);
    const burst = await light(page);
    console.log(`      mean light: charged ${full.mean.toFixed(2)} (${(full.white * 100).toFixed(1)} % white), burst ${burst.mean.toFixed(2)} (${(burst.white * 100).toFixed(1)} % white)`);
    for (const s of [full, burst]) assert.ok(s.mean < 0.6 && s.white < 0.08, 'a white flash');
  });

  await test('the mouse on the button charges too, and leaving the hero cancels', async () => {
    await until(page, () => window.__mreza.stormState.since < 0);
    const at = await centre(page, '#storm');
    await page.mouse.move(at.x, at.y); await page.mouse.down();
    await until(page, () => window.__mreza.storm.charging && window.__mreza.stormState.charge > 0.1);
    await scrollTo(page, 'regions');
    await until(page, () => !window.__mreza.storm.charging);
    await page.mouse.up();
    assert.equal(await flashes(page), 2);
  });
  await context.close();

  await test('touch: a swipe scrolls the page, holding charges', async () => {
    const { page, context } = await open(phone);
    await ready(page);
    const touch = await touching(context, page);
    await touch('touchStart', 190, 250);
    for (let y = 230; y >= 30; y -= 25) await touch('touchMove', 190, y);
    await touch('touchEnd');
    await until(page, () => window.scrollY > 80);
    assert.equal(await flashes(page), 0);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await settle(page, 1500);
    await touch('touchStart', 190, 220);
    await until(page, () => window.__mreza.stormState.charge > 0.2);
    await touch('touchEnd');
    await until(page, () => window.__mreza.stormState.flashes === 1);
    assert.equal(await read(page, () => window.scrollY), 0);
    await context.close();
  });

  await test('reduced motion: a soft glow of colour, nothing flies apart', async () => {
    const { page, context } = await open({ reducedMotion: 'reduce' });
    await ready(page);
    await page.focus('#storm');
    await page.keyboard.down('Enter');
    await until(page, () => window.__mreza.stormState.charge > 0.4);
    assert.equal(await uniform(page, 'uCharge'), 0);
    await page.keyboard.up('Enter');
    await until(page, () => window.__mreza.three.uniforms.uRainbow.value > 0.25);
    assert.equal(await uniform(page, 'uBurst'), 0);
    await context.close();
  });
}

export async function playTests({ open, test }) {
  const { page, context } = await open();
  await ready(page);
  const played = () => read(page, () => window.__mreza.play.played);

  await test('the mode takes over, offers sound, and moving over neurons plays them', async () => {
    await openMore(page);
    await page.click('#play');
    assert.equal(await read(page, () => window.__mreza.state.play), true);
    assert.equal(await page.isVisible('#title'), false);
    assert.equal(await page.isVisible('#play-silent'), true);
    assert.equal(await read(page, () => window.__mreza.audio.started), false, 'sound switched on by itself');
    await settle(page, 2500);
    const at = await read(page, () => { const p = window.__mreza.three.neuronOnScreen(); return { x: p.x, y: p.y }; });
    await page.mouse.move(at.x - 80, at.y, { steps: 2 });
    await page.mouse.move(at.x + 80, at.y + 20, { steps: 8 });
    assert.ok((await played()).length >= 2, 'nothing played');
    // The threads are really drawn.
    await until(page, () => {
      const c = document.getElementById('play-canvas');
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let lit = 0;
      for (let i = 3; i < d.length; i += 40) lit += d[i] > 40;
      return lit > 50;
    });
  });

  await test('keys play three heights, and what was played loops and can be cleared', async () => {
    await page.click('#play-clear');
    for (const key of ['t', 'g', 'b']) await page.keyboard.press(key);
    const notes = await played();
    assert.equal(notes.length, 3);
    const heights = await page.evaluate((notes) => notes.map((i) => window.__mreza.three.project(...window.__mreza.three.positionOf(i)).y), notes);
    assert.ok(heights[0] < heights[1] && heights[1] < heights[2], `high, middle, low: ${heights}`);
    await page.click('#play-loop');
    assert.equal(await read(page, () => window.__mreza.play.looping), true);
    await page.evaluate(() => { window.__notes = 0; const t = window.__mreza.three; window.__before = t.stats.touches; });
    await until(page, () => window.__mreza.three.stats.touches >= window.__before + 5);
    assert.equal((await played()).length, 3, 'the loop recorded itself');
    await page.click('#play-loop');
    assert.equal(await read(page, () => window.__mreza.play.looping), false);
    await page.click('#play-clear');
    assert.equal((await played()).length, 0);
    assert.equal(await page.isDisabled('#play-loop'), true);
  });

  await test('switched on from here, the notes sound; Escape gives the page back', async () => {
    await page.click('#play-silent button');
    await until(page, () => window.__mreza.audio.running);
    assert.equal(await page.isVisible('#play-silent'), false);
    await page.waitForTimeout(400);
    const before = await read(page, () => window.__mreza.audio.score.voices);
    for (const key of 'asdf') await page.keyboard.press(key);
    await until(page, `window.__mreza.audio.score.voices > ${before}`);
    await page.mouse.wheel(0, 600);
    await frames(page, 3);
    assert.equal(await read(page, () => window.scrollY), 0);
    await page.keyboard.press('Escape');
    assert.equal(await read(page, () => window.__mreza.state.play), false);
    assert.equal(await page.isVisible('#title'), true);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'more'); // #play sits in the closed menu, so the menu's button gets the focus
  });
  await context.close();

  await test('touch: tapping and dragging play, the page does not scroll, everything fits 390 px', async () => {
    const { page, context } = await open(phone);
    await ready(page);
    await openMore(page);
    await page.locator('#play').tap();
    await settle(page, 2000);
    const touch = await touching(context, page);
    const at = await read(page, () => window.__mreza.three.neuronOnScreen());
    await touch('touchStart', at.x, at.y);
    for (let k = 1; k <= 8; k++) await touch('touchMove', at.x + k * 9, at.y - k * 14);
    await touch('touchEnd');
    assert.ok((await read(page, () => window.__mreza.play.played)).length >= 2);
    assert.equal(await read(page, () => window.scrollY), 0);
    const out = await page.evaluate(() => [...document.querySelectorAll('#play-ui button, #play-ui h2, #play-ui p')]
      .filter((e) => e.offsetParent).filter((e) => { const r = e.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1; }).map((e) => e.textContent));
    assert.deepEqual(out, []);
    await page.locator('#play-close').tap();
    assert.equal(await read(page, () => window.__mreza.state.play), false);
    await context.close();
  });
}

export async function rideTests({ open, test }) {
  await test('every cable and journey is a road with its stops in order', async () => {
    const roads = [...CONNECTIONS.map((_, k) => cableRoad(k, '#ffffff')), ...JOURNEYS.map((_, j) => journeyRoad(j))];
    for (const road of roads) {
      assert.ok(road.points.every((p) => p.every(Number.isFinite)) && road.length > 0.3, road.title);
      assert.ok(road.stops.length >= 1 && road.stops.every((s) => s.name && s.u >= 0 && s.u <= 1), road.title);
      road.stops.forEach((s, i) => assert.ok(!i || s.u >= road.stops[i - 1].u, `${road.title}: ${s.name} out of order`));
    }
  });

  const { page, context } = await open();
  await ready(page);
  // Read in the same breath as the ride is entered and left, before another frame can move anything.
  const around = (act) => page.evaluate((act) => {
    const snapshot = () => {
      const t = window.__mreza.three;
      return { scrollY, view: [t.view.yaw, t.view.pitch, t.view.dist], pose: { ...t.pose }, camera: t.cameraAt(), step: window.__mreza.journeys.step };
    };
    const button = document.getElementById('journey-ride');
    if (act === 'enter') { button.focus({ preventScroll: true }); const s = snapshot(); button.click(); return s; }
    document.getElementById('ride-leave').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    return snapshot();
  }, act);
  const at = () => read(page, () => window.__mreza.ride.at);

  await test('from a journey: inside the cable, flying, past the names; Escape returns exactly', async () => {
    await scrollTo(page, 'journeys');
    await page.click('#journey-next');
    await settle(page, 4000);
    await page.locator('#journey-ride').scrollIntoViewIfNeeded();
    const before = await around('enter');
    assert.equal(await read(page, () => window.__mreza.state.ride), true);
    assert.equal(await page.isVisible('#ride'), true);
    assert.equal(await page.isVisible('#journeys-title'), false);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'ride-leave');
    assert.match(await page.textContent('.ride-place'), /Mrežnica/);
    const camera = await read(page, () => window.__mreza.three.rideCamera());
    await until(page, () => window.__mreza.ride.passed >= 1);
    assert.ok(await at() > 0);
    assert.notDeepEqual(await read(page, () => window.__mreza.three.rideCamera()), camera, 'the camera does not move');
    assert.match(await page.textContent('.ride-kicker'), /Mimo/);
    // Drag to look around.
    const level = await read(page, () => window.__mreza.three.rideLook());
    await page.mouse.move(700, 400); await page.mouse.down(); await page.mouse.move(980, 420, { steps: 5 });
    await frames(page, 3);
    const turned = await read(page, () => window.__mreza.three.rideLook());
    await page.mouse.up();
    assert.ok(Math.hypot(...turned.map((v, i) => v - level[i])) > 0.2, 'the eyes did not turn');
    const after = await around('leave');
    assert.deepEqual(after, before, 'another view');
    assert.equal(await read(page, () => window.__mreza.state.ride), false);
    assert.equal(await page.isVisible('#ride'), false);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'journey-ride');
  });

  await test('from a chosen cable and from a card: to the destination and back; speed counts', async () => {
    await scrollTo(page, 'regions');
    await page.click('#tab-cables');
    assert.equal(await page.isVisible('[data-ride="0"]'), false);
    await page.click('label[for="cable-1"]');
    await page.click('#connection-list [data-ride="0"]');
    const pace = async (value) => {
      await page.fill('#ride-speed', String(value));
      await frames(page, 2);
      const [a, t] = await page.evaluate(() => [window.__mreza.ride.at, performance.now()]);
      await frames(page, 6);
      const [b, u] = await page.evaluate(() => [window.__mreza.ride.at, performance.now()]);
      return (b - a) / Math.min(u - t, 1500);
    };
    const slow = await pace(30), fast = await pace(250);
    assert.ok(fast > slow * 2, `${slow} → ${fast}`);
    await until(page, () => window.__mreza.ride.arrived);
    assert.match(await page.textContent('.ride-place'), /^Cilj: /);
    await page.click('#ride-leave');
    assert.equal(await read(page, () => window.__mreza.state.ride), false);
    await page.click('#tab-places');
    await page.locator('.structure', { hasText: 'Hipokampus' }).click();
    await page.locator('#card .links-here .ride-button').first().click();
    assert.equal(await read(page, () => window.__mreza.state.ride), true);
    await page.click('#ride-leave');
    assert.equal(await read(page, () => window.__mreza.atlas.current >= 0), true, 'the card closed');
  });
  await context.close();

  await test('reduced motion: steps instead of a flight', async () => {
    const { page, context } = await open({ reducedMotion: 'reduce' });
    await ready(page);
    await scrollTo(page, 'journeys');
    await page.click('#journey-ride');
    assert.equal(await page.isVisible('#ride-next'), true);
    assert.equal(await page.isVisible('#ride-speed'), false);
    const camera = await read(page, () => window.__mreza.three.rideCamera());
    await frames(page, 5);
    assert.deepEqual(await read(page, () => window.__mreza.three.rideCamera()), camera, 'it flies');
    await page.click('#ride-next');
    await frames(page, 2);
    assert.equal(await read(page, () => window.__mreza.ride.passed), 1);
    assert.notDeepEqual(await read(page, () => window.__mreza.three.rideCamera()), camera);
    await page.keyboard.press('Escape');
    await context.close();
  });

  await test('390 px: the ride fits, a finger looks around, the button leaves', async () => {
    const { page, context } = await open(phone);
    await ready(page);
    await scrollTo(page, 'journeys');
    const start = await read(page, () => window.scrollY);
    await page.locator('#journey-ride').tap();
    await frames(page, 3);
    const out = await page.evaluate(() => [...document.querySelectorAll('#ride button, #ride input, #ride h2, #ride p')]
      .filter((e) => e.offsetParent).filter((e) => { const r = e.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth + 1 || r.top < 0 || r.bottom > innerHeight + 1; }).map((e) => e.textContent));
    assert.deepEqual(out, []);
    const touch = await touching(context, page);
    await touch('touchStart', 200, 500);
    for (let y = 480; y > 200; y -= 40) await touch('touchMove', 200, y);
    await touch('touchEnd');
    assert.equal(await read(page, () => window.scrollY), start);
    await page.locator('#ride-leave').tap();
    assert.equal(await read(page, () => window.__mreza.state.ride), false);
    await context.close();
  });

  await test('without WebGL the ride is hidden, storm and tones stay for the hunt and the sound works', async () => {
    const { page, context } = await open({}, flat);
    assert.equal(await page.isVisible('#journey-ride'), false);
    await openMore(page);
    for (const id of ['#storm', '#play']) assert.equal(await page.isVisible(id), true, id);
    await page.click('#sound');
    await until(page, () => window.__mreza.audio.running && window.__mreza.audio.score.voices > 0);
    await context.close();
  });
}
