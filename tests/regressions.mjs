// One test per defect found in review, plus checks of the reworked scenes.
import assert from 'node:assert/strict';
import { read, until, settle, frames, scrollTo, phone, flat, openMore } from './harness.mjs';

const yaw = (page) => read(page, () => window.__mreza.three.view.yaw);
const touchOn = async (context, page) => {
  const cdp = await context.newCDPSession(page);
  return (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y }] });
};
// A memory that is well inside the visible part of the screen, in viewport coordinates.
const memoryOnScreen = (page) => page.evaluate(() => {
  const box = document.getElementById('web').getBoundingClientRect();
  const all = window.__mreza.memory.positions().map((p, index) => ({ index, x: box.left + p.x, y: box.top + p.y }));
  return all.find((p) => p.x > 80 && p.x < innerWidth - 80 && p.y > 250 && p.y < innerHeight - 100);
});

/** Mouse, touch and planting. */
export async function inputFixes({ open, test }) {
  let { page, context } = await open({ reducedMotion: 'reduce' }); // no idle drift of the brain
  await until(page, () => window.__mreza.three.uniforms.uIntro.value === 1);

  await test('1: releasing the mouse outside the section ends the drag', async () => {
    await page.mouse.move(1000, 420); await page.mouse.down();
    await page.mouse.move(1100, 420, { steps: 4 });
    const sound = await page.locator('#sound').boundingBox();
    await page.mouse.move(sound.x + 20, sound.y + 20, { steps: 4 });
    await page.mouse.up();
    const after = await yaw(page);
    await page.mouse.move(900, 420, { steps: 6 });
    assert.equal(await yaw(page), after, 'the brain still turns with no button pressed');
  });

  await test('1: a release that never arrives is noticed on the next move', async () => {
    await page.evaluate(() => document.getElementById('brain').dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1, clientX: 900, clientY: 420 })));
    const before = await yaw(page);
    await page.mouse.move(1150, 430, { steps: 5 });
    assert.equal(await yaw(page), before);
  });

  await test('11, 16: tooltip grammar; a right click starts nothing', async () => {
    await page.mouse.move(5, 300);
    const point = await read(page, () => window.__mreza.three.neuronOnScreen());
    await page.mouse.move(point.x, point.y);
    await page.waitForSelector('#tip:not([hidden])');
    assert.doesNotMatch(await page.textContent('#tip'), /območju (sanje|spomin|strah|jezik|gibanje),/);
    const waves = () => read(page, () => window.__mreza.three.stats.waves);
    await scrollTo(page, 'regions');
    await scrollTo(page, 'brain');
    const spot = await read(page, () => window.__mreza.three.neuronOnScreen());
    // Spontaneous waves count too, so look at what the visitor's click announces.
    await page.evaluate(() => { document.getElementById('signal-status').textContent = ''; });
    await page.mouse.click(spot.x, spot.y, { button: 'right' });
    await frames(page, 2);
    assert.equal(await page.textContent('#signal-status'), '');
    await page.mouse.click(spot.x, spot.y);
    await until(page, () => document.getElementById('signal-status').textContent.includes('Signal teče'));
    assert.ok(await waves() > 0);
  });

  await test('17: no skip link while exploring', async () => {
    await openMore(page);
    await page.click('#explore');
    assert.equal(await page.locator('.skip').isVisible(), false);
    await page.keyboard.press('Escape');
  });

  await context.close();
  ({ page, context } = await open({}, flat));

  await test('4: signals in the garden run only one way', async () => {
    await scrollTo(page, 'grow');
    await until(page, () => window.__mreza.grow.neurons > 0);
    await page.click('#grow-clear');
    const box = await page.locator('#garden').boundingBox();
    await page.mouse.click(box.x + 900, box.y + 300);
    await page.mouse.click(box.x + 1000, box.y + 360);
    const [link] = await read(page, () => window.__mreza.grow.links);
    const fire = (i) => page.evaluate((i) => { const g = window.__mreza.grow; g.quiet(); g.fire(i, 3); return g.signals; }, i);
    assert.deepEqual(await fire(link[1]), [], 'the receiving neuron sent a signal back');
    assert.deepEqual(await fire(link[0]), [link]);
  });

  await test('4 (resize): planted neurons stay in view after the window narrows', async () => {
    await page.click('#grow-clear');
    for (let i = 0; i < 8; i++) await page.evaluate(() => document.getElementById('plant').click());
    await frames(page, 2);
    const fractions = () => page.evaluate(() => {
      const c = document.getElementById('garden');
      return window.__mreza.grow.positions().map((p) => [p.x / c.clientWidth, p.y / c.clientHeight]);
    });
    const before = await fractions();
    await page.setViewportSize({ width: 700, height: 900 });
    await scrollTo(page, 'grow');
    await frames(page, 4);
    const after = await fractions();
    assert.equal(after.length, 8);
    after.forEach(([x, y], i) => {
      assert.ok(x > 0 && x < 1 && y > 0 && y < 1, `neuron ${i} is outside: ${x}, ${y}`);
      assert.ok(Math.abs(x - before[i][0]) < 0.01 && Math.abs(y - before[i][1]) < 0.01);
    });
    // And it is really painted there.
    assert.ok(await page.evaluate(() => {
      const c = document.getElementById('garden'), k = c.width / c.clientWidth;
      return window.__mreza.grow.positions().every((p) => c.getContext('2d').getImageData(p.x * k, p.y * k, 1, 1).data[3] > 0);
    }));
    await page.setViewportSize({ width: 1440, height: 900 });
  });

  await test('18: the newest memory of a chain is scrolled into view', async () => {
    await scrollTo(page, 'memory');
    await page.getByRole('button', { name: 'Katran', exact: true }).click();
    await until(page, () => document.querySelectorAll('#trail p').length === 4);
    await until(page, () => {
      const trail = document.getElementById('trail');
      return trail.lastElementChild.getBoundingClientRect().bottom <= trail.getBoundingClientRect().bottom + 2;
    });
    await page.keyboard.press('Escape');
  });

  await test('19: dragging a memory past the edge does not make the others jump', async () => {
    await settle(page, 1500);
    const box = await page.locator('#web').boundingBox();
    const node = await memoryOnScreen(page);
    await page.mouse.move(node.x, node.y); await page.mouse.down();
    await page.mouse.move(box.x + box.width - 2, node.y, { steps: 6 });
    await frames(page, 2);
    const held = await read(page, () => window.__mreza.memory.positions());
    assert.ok(held[node.index].x <= box.width, 'left the canvas');
    await page.mouse.up();
    await frames(page, 1);
    const released = await read(page, () => window.__mreza.memory.positions());
    const jump = Math.max(...held.map((p, i) => (i === node.index ? 0 : Math.hypot(p.x - released[i].x, p.y - released[i].y))));
    assert.ok(jump < 25, `jumped ${jump.toFixed(0)} px`);
  });

  await test('21: switched off, the sound engine stops', async () => {
    await page.click('#sound');
    await until(page, () => window.__mreza.audio.running);
    await page.click('#sound');
    await until(page, () => !window.__mreza.audio.running);
    await page.click('#sound');
    await until(page, () => window.__mreza.audio.running);
    await page.click('#sound');
  });
  await context.close();

  await test('3: a full garden is cheap to draw', async () => {
    const { page, context } = await open({ reducedMotion: 'reduce' }, flat);
    await scrollTo(page, 'grow');
    await until(page, () => window.__mreza.grow.neurons > 0);
    for (let i = 0; i < 60; i++) await page.evaluate(() => document.getElementById('plant').click());
    await settle(page, 2000);
    const calls = await page.evaluate(() => new Promise((done) => {
      const ctx = document.getElementById('garden').getContext('2d');
      let count = 0;
      for (const name of ['stroke', 'drawImage']) {
        const original = ctx[name].bind(ctx);
        ctx[name] = (...args) => { count++; original(...args); };
      }
      window.__mreza.grow.quiet();
      // Let the last flashes fade, then count one frame.
      setTimeout(() => requestAnimationFrame(() => { count = 0; requestAnimationFrame(() => requestAnimationFrame(() => done(count / 2))); }), 1500);
    }));
    assert.equal(await read(page, () => window.__mreza.grow.neurons), 60);
    assert.ok(calls < 100, `${calls} draw calls in a quiet frame`);
    await context.close();
  });

  await test('6: a swipe starting on a memory scrolls; holding first drags it', async () => {
    const { page, context } = await open(phone, flat);
    await page.evaluate(() => document.getElementById('web').scrollIntoView({ block: 'center', behavior: 'instant' }));
    await settle(page, 2000);
    const touch = await touchOn(context, page);
    let node = await memoryOnScreen(page);
    const start = await read(page, () => window.scrollY);
    await touch('touchStart', node.x, node.y);
    for (let k = 1; k <= 8; k++) await touch('touchMove', node.x, node.y - k * 30);
    await touch('touchEnd');
    await until(page, `window.scrollY > ${start} + 100`);
    await settle(page, 1500);

    await page.evaluate(() => document.getElementById('web').scrollIntoView({ block: 'center', behavior: 'instant' }));
    await settle(page, 500);
    // The fling of the first swipe can still be creeping; measure only once the page rests.
    await page.waitForFunction(() => {
      if (window.__rest?.y !== window.scrollY) window.__rest = { y: window.scrollY, at: performance.now() };
      return performance.now() - window.__rest.at > 800;
    });
    node = await memoryOnScreen(page);
    const still = await read(page, () => window.scrollY);
    await touch('touchStart', node.x, node.y);
    await settle(page, 600);
    const dx = node.x > 195 ? -60 : 60;
    for (let k = 1; k <= 4; k++) await touch('touchMove', node.x + dx * k / 4, node.y - 15 * k);
    await frames(page, 2);
    const moved = await page.evaluate((i) => {
      const box = document.getElementById('web').getBoundingClientRect();
      const p = window.__mreza.memory.positions()[i];
      return { x: box.left + p.x, y: box.top + p.y };
    }, node.index);
    await touch('touchEnd');
    assert.ok(Math.hypot(moved.x - node.x, moved.y - node.y) > 30, 'the held memory did not follow the finger');
    assert.equal(await read(page, () => window.scrollY), still, 'the page scrolled during the drag');
    await context.close();
  });

  await test('10a: dragging before the web is first drawn breaks nothing', async () => {
    const { page, context } = await open({}, flat);
    await page.evaluate(() => {
      const canvas = document.getElementById('web');
      canvas.setPointerCapture = () => {};
      const box = canvas.getBoundingClientRect();
      const p = window.__mreza.memory.positions()[0];
      window.__send = (type, dx) => canvas.dispatchEvent(new PointerEvent(type, {
        bubbles: true, pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1, clientX: box.left + p.x + dx, clientY: box.top + p.y + dx,
      }));
      window.__send('pointerdown', 0); window.__send('pointermove', 60);
    });
    // The button is still down when the web is drawn for the first time.
    await scrollTo(page, 'memory');
    await frames(page, 4);
    await page.evaluate(() => window.__send('pointermove', 90));
    await frames(page, 2);
    await page.evaluate(() => window.__send('pointerup', 90));
    await frames(page, 2);
    assert.ok(await read(page, () => window.__mreza.memory.positions().every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))));
    const time = await read(page, () => window.__mreza.state.time);
    await until(page, `window.__mreza.state.time > ${time}`);
    await context.close();
  });

  await test('main loop: one failing part does not stop the others', async () => {
    const { page, context } = await open({ viewport: { width: 1000, height: 700 } }, { tolerate: /memory failed|test failure/ });
    await page.evaluate(() => { window.__mreza.memory.frame = () => { throw new Error('test failure'); }; });
    await scrollTo(page, 'grow');
    await until(page, () => window.__mreza.grow.neurons > 0);
    const uTime = await read(page, () => window.__mreza.three.uniforms.uTime.value);
    await until(page, `window.__mreza.three.uniforms.uTime.value > ${uTime} + 0.1`);
    await context.close();
  });
}

/** Where things end up on screens of different sizes. */
export async function layoutFixes({ open, test }) {
  const onScreen = (page, selector) => page.evaluate((selector) => [...document.querySelectorAll(selector)].map((el) => {
    const r = el.getBoundingClientRect();
    return { what: el.id || el.tagName, top: r.top, bottom: r.bottom, ok: r.top >= -1 && r.bottom <= innerHeight + 1 };
  }).filter((r) => !r.ok), selector);

  for (const [label, viewport] of [['phone', phone.viewport], ['tablet', { width: 820, height: 1180 }]]) {
    await test(`5, visual 2: ${label} shows the atlas list on arrival and the card of a place on screen`, async () => {
      const { page, context } = await open({ ...phone, viewport });
      await scrollTo(page, 'regions');
      await frames(page, 2);
      assert.deepEqual(await onScreen(page, '#regions-title, #depth, #atlas-search'), []);
      assert.ok(await read(page, () => document.getElementById('regions').offsetHeight <= innerHeight + 1), 'taller than one screen');
      for (const name of ['Amigdala', 'Primarna motorična skorja']) {
        await page.locator('.structure', { hasText: name }).tap();
        await page.waitForSelector('#card h3');
        await settle(page, 800);
        assert.deepEqual(await onScreen(page, '#card, #card .close, .card-actions'), [], `${name}: the card is cut off`);
        await page.locator('#card .close').tap();
      }
      await context.close();
    });
  }

  await test('5, 10, 12: on desktop the list stays put when a card opens; Slovenian is right', async () => {
    const { page, context } = await open();
    await scrollTo(page, 'regions');
    const top = () => page.evaluate(() => document.getElementById('atlas-search').getBoundingClientRect().top + scrollY);
    const before = await top();
    await page.locator('.structure', { hasText: 'Zatilni reženj' }).click();
    await page.locator('#card .story-open').click();
    await settle(page, 800);
    assert.equal(await top(), before);
    assert.deepEqual(await onScreen(page, '#card'), []);
    assert.match(await page.textContent('#card .story-place'), /^Sanje niso v enem kraju/);
    await context.close();
  });

  for (const viewport of [{ width: 844, height: 390 }, { width: 320, height: 568 }]) {
    await test(`7, 14: synapse fits ${viewport.width}×${viewport.height}`, async () => {
      const { page, context } = await open({ ...phone, viewport });
      await scrollTo(page, 'synapse', 0.6);
      await frames(page, 3);
      assert.deepEqual(await onScreen(page, '#synapse-title, #strength, #synapse dl, #trace, #verdict'), []);
      assert.match(await page.textContent('#potential'), /^−\d+ mV$/);
      await context.close();
    });
  }

  await test('22: the chosen brain-wave button is readable in every state', async () => {
    const { page, context } = await open();
    await scrollTo(page, 'waves');
    for (const name of ['Delta', 'Theta', 'Alfa', 'Beta', 'Gama']) {
      await page.getByRole('radio', { name: new RegExp(`^${name}`) }).check();
      await settle(page, 600);
      const worst = await page.evaluate(() => {
        const style = getComputedStyle(document.querySelector('.modes input:checked + .band'));
        const luminance = (rgb) => rgb.match(/\d+/g).slice(0, 3).map((v) => v / 255)
          .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
          .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
        const ink = luminance(style.color);
        return Math.min(...style.backgroundImage.match(/rgb\([^)]+\)/g).map((c) => (luminance(c) + 0.05) / (ink + 0.05)));
      });
      assert.ok(worst >= 4.5, `${name}: ${worst.toFixed(2)}:1`);
    }
    await context.close();
  });
}

/** Missing, lost and slow graphics. */
export async function graphicsFixes({ open, test }) {
  await test('2: quality steps down, draws half the points, and comes back', async () => {
    const { page, context } = await open({ viewport: { width: 700, height: 460 } }, { query: '' });
    const result = await page.evaluate(() => {
      const three = window.__mreza.three;
      const all = three.cloudDrawn();
      three.tune(600, 200);
      const low = [three.quality.level, three.cloudDrawn()];
      three.tune(16, 4000);
      return { all, low, high: [three.quality.level, three.cloudDrawn()] };
    });
    assert.equal(result.low[0], 3);
    assert.ok(result.low[1] < result.high[1] * 0.6, JSON.stringify(result));
    assert.equal(result.high[0], 0);
    await context.close();
  });

  await test('8: without WebGL no button promises a brain, and the notice closes', async () => {
    const { page, context } = await open(phone, flat);
    await page.waitForSelector('#no-webgl:not([hidden])');
    assert.equal(await page.locator('[data-fire]:visible').count(), 0);
    assert.equal(await page.locator('#explore').isVisible(), false);
    await page.locator('#no-webgl-close').tap();
    assert.equal(await page.locator('#no-webgl').isVisible(), false);
    await scrollTo(page, 'grow');
    await until(page, () => window.__mreza.grow.neurons > 0);
    await scrollTo(page, 'synapse', 1);
    await until(page, () => window.__mreza.sim.released > 0);
    await context.close();
  });

  await test('9: the brain returns after the graphics context is lost and restored', async () => {
    const { page, context } = await open({ viewport: { width: 1000, height: 700 } }, { tolerate: /context/i });
    await until(page, () => window.__mreza.three.uniforms.uIntro.value === 1);
    // A picture full of glowing points compresses far worse than the plain background.
    const detail = async () => (await page.screenshot({ clip: { x: 450, y: 150, width: 450, height: 350 } })).length;
    const before = await detail();
    await page.evaluate(() => {
      window.__loser = document.getElementById('scene').getContext('webgl2').getExtension('WEBGL_lose_context');
      window.__loser.loseContext();
    });
    await page.waitForSelector('#no-webgl:not([hidden])');
    assert.equal(await read(page, () => window.__mreza.state.webgl), false);
    const lost = await detail();
    await page.evaluate(() => window.__loser.restoreContext());
    await page.waitForSelector('#no-webgl', { state: 'hidden' });
    assert.equal(await read(page, () => window.__mreza.state.webgl), true);
    await settle(page, 2000);
    const after = await detail();
    assert.ok(after > lost * 1.5 && after > before * 0.6, `before ${before}, lost ${lost}, after ${after}`);
    await context.close();
  });
}

/** The three reworked scenes. */
export async function visuals({ open, test }) {
  await test('brain waves leave the outline of a brain and run into the landscape', async () => {
    const { page, context } = await open();
    await scrollTo(page, 'waves');
    await until(page, () => window.__mreza.waves.layout);
    const { centre, radius, starts, ends, height } = await read(page, () => ({ ...window.__mreza.waves.layout, height: document.getElementById('eeg').clientHeight }));
    for (const [x, y] of starts) assert.ok(Math.hypot(x - centre[0], y - centre[1]) < radius * 1.2, 'a line does not start at the brain');
    for (const [, y] of ends) assert.ok(y > height * 0.8, 'a line does not reach the foreground');
    await context.close();
  });

  for (const [label, options] of [['desktop', {}], ['phone', phone]]) {
    await test(`ending on ${label}: brain centred above the words, then it wakes and scatters`, async () => {
      const { page, context } = await open(options);
      await until(page, () => window.__mreza.three.uniforms.uIntro.value === 1);
      await scrollTo(page, 'end');
      await until(page, () => window.__mreza.three.uniforms.uWake.value > 0);
      // Past the flash and the scattering.
      await until(page, () => window.__mreza.three.uniforms.uWake.value > 6 && window.__mreza.three.weights.end > 0.98);
      const at = await page.evaluate(() => {
        const project = window.__mreza.three.project;
        return {
          middle: project(0, 0, 0).x / innerWidth,
          stem: project(0, -1.55, -0.56).y,
          words: document.getElementById('end-title').getBoundingClientRect().top,
        };
      });
      assert.ok(Math.abs(at.middle - 0.5) < 0.05, `brain at ${at.middle} of the width`);
      assert.ok(at.stem < at.words, `stem ${at.stem} reaches the words at ${at.words}`);
      await scrollTo(page, 'brain');
      await until(page, () => window.__mreza.three.uniforms.uWake.value === -1);
      await context.close();
    });
  }
}
