/* Real Chromium touch injection: resting fingers, fresh second/third fingers,
 * and two-finger pinches. No synthetic DOM PointerEvents replace the input path.
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { launchBrowser, gameUrl, workPath, repoRoot } = require('./helpers.cjs');

const checks = [], errors = [];
let browser;
function pass(name, details) {
  checks.push({ name, status: 'pass', details });
  console.log('PASS ' + name);
}

(async () => {
  browser = await launchBrowser();
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1
  });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push('pageerror: ' + error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push('console: ' + message.text()); });
  await page.addInitScript(() => {
    window.__touchEvents = [];
    window.__touchActive = [];
    for (const type of ['pointerdown', 'pointerup', 'pointercancel']) {
      document.addEventListener(type, event => {
        if (event.pointerType !== 'touch') return;
        const target = event.target.closest && event.target.closest('#launchButton');
        window.__touchEvents.push({ type, id: event.pointerId, primary: event.isPrimary,
          trusted: event.isTrusted, target: target ? 'launchButton' : event.target.id });
      }, true);
    }
    for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) {
      document.addEventListener(type, event => {
        window.__touchActive = Array.from(event.touches, touch => touch.identifier);
      }, { capture: true, passive: true });
    }
  });
  await page.goto(gameUrl());
  await page.waitForFunction(() => window.__DINO_TEST?.getState().state === 'home');
  const state = () => page.evaluate(() => __DINO_TEST.getState());
  assert.equal((await state()).settings.mode, 'gentle');
  assert.equal((await state()).settings.speed, 1);
  pass('A fresh garden defaults to Gentle play at the normal selected pace');

  const levels = await page.evaluate(() => DINO_CONTENT.levels.map(level => ({
    id: level.id, chapter: level.chapter, index: level.index, target: level.target,
    speed: level.speed, hitsRequired: level.hitsRequired
  })));
  const originalChapterSpeeds = [.90, 1.02, 1.14, 1.26, 1.38, 1.50];
  const originalSpeed = level => Number((originalChapterSpeeds[level.chapter] + level.index * .016).toFixed(3));
  const eggs = levels.filter(level => level.target === 'egg');
  assert.equal(eggs.length, 18);
  for (const level of eggs) assert.equal(level.speed, Number((originalSpeed(level) * 1.15).toFixed(3)), 'Egg level ' + level.id);
  pass('All 18 egg stages rotate 15 percent faster than their previous base speeds');
  const otherTargets = levels.filter(level => level.target !== 'egg');
  assert.equal(otherTargets.length, 18);
  assert.deepEqual([...new Set(otherTargets.map(level => level.target))].sort(), ['seed', 'sun']);
  for (const level of otherTargets) assert.equal(level.speed, originalSpeed(level), 'Non-egg level ' + level.id);
  pass('All sun and seed stage speeds remain unchanged');
  assert.equal(levels.length, 36);
  for (const level of levels) assert.equal(level.hitsRequired, level.id <= 6 ? 10 : 12);
  pass('All 36 stages retain their original ten or twelve successful-hit goals');

  await page.evaluate(() => __DINO_TEST.startLevel(7));
  const client = await context.newCDPSession(page);
  const point = (id, x, y) => ({ id, x, y, radiusX: 7, radiusY: 7, force: .7 });
  const touch = (type, points) => client.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  // Press/move sends active contacts. Chromium touchEnd with explicit IDs
  // releases only those contacts; an empty touchEnd releases every contact.
  // The assertions below verify that the first finger really remains down.
  const settle = () => page.waitForFunction(() => {
    const round = __DINO_TEST.round();
    return !round.flight && round._cooldownRemaining < .00001;
  });
  async function ready() {
    await settle();
    await page.evaluate(() => {
      const round = __DINO_TEST.round(); round.setSpeed(0);
      for (let i = 0; i < 720; i++) {
        const angle = i * DinoCore.TAU / 720;
        if (!DinoCore.isBlocked(angle, round.hits, round.blocked, DinoCore.HIT_EXCLUSION + .035)) {
          round.rotation = DinoCore.normalizeAngle(DinoCore.TARGET_ANGLE - angle);
          return;
        }
      }
      throw new Error('Test fixture could not find an unoccupied launch gap.');
    });
  }
  async function expectHit(points, name) {
    await ready();
    const before = await state();
    await touch('touchStart', points);
    await settle();
    const after = await state();
    assert.equal(after.hitCount, before.hitCount + 1, name);
    assert.equal(after.misses, before.misses, name);
    pass(name, { contacts: points.length, hits: after.hitCount });
  }

  const button = await page.locator('#launchButton').boundingBox();
  const a = point(11, 520, 510), b = point(22, 710, 505);
  const bButton = point(22, button.x + button.width / 2, button.y + button.height / 2);
  const c = point(33, 765, 505), cButton = { ...bButton, id: 33 };
  assert.equal(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y).id, a), 'world');
  await expectHit([a], 'First finger launches one real canvas shot on contact');
  const resting = await page.evaluate(() => ({ touch: __touchActive[0], pointer: __touchEvents[0].id }));
  const heldCount = (await state()).hitCount;
  await page.waitForTimeout(350);
  assert.equal((await state()).hitCount, heldCount);
  pass('Leaving that first finger resting does not auto-fire');

  async function retainsFirst(expectedContacts) {
    const observation = await page.evaluate(() => ({ active: __touchActive, events: __touchEvents }));
    assert.equal(observation.active.length, expectedContacts);
    assert(observation.active.includes(resting.touch), 'The first contact must remain physically down.');
    assert(!observation.events.some(event => event.id === resting.pointer && event.type !== 'pointerdown'),
      'The resting finger was released or cancelled unexpectedly.');
  }
  await expectHit([a, b], 'A new second finger on the canvas launches while the first keeps resting');
  await retainsFirst(2);
  await touch('touchEnd', [b]);
  await retainsFirst(1);
  await expectHit([a, bButton], 'A new second finger on Tap launches while the first keeps resting');
  await retainsFirst(2);
  await touch('touchEnd', [bButton]);
  await retainsFirst(1);

  await expectHit([a, b], 'A previously lifted second finger can tap the canvas again');
  await expectHit([a, b, c], 'A new third finger on the canvas launches while two fingers keep resting');
  await retainsFirst(3);
  await touch('touchEnd', [c]);
  await retainsFirst(2);
  await expectHit([a, b, cButton], 'A new third finger on Tap launches while two fingers keep resting');
  await retainsFirst(3);
  await touch('touchEnd', [cButton]);
  await touch('touchEnd', [b]);
  await retainsFirst(1);
  const beforeRelease = (await state()).hitCount;
  await touch('touchEnd', []);
  await page.waitForTimeout(250);
  assert.equal((await state()).hitCount, beforeRelease);
  assert.deepEqual(await page.evaluate(() => __touchActive), []);
  pass('Lifting any resting fingers generates no duplicate shot');

  const metrics = () => page.evaluate(() => {
    const box = document.getElementById('game').getBoundingClientRect();
    return { scale: visualViewport.scale, clientWidth: document.documentElement.clientWidth,
      innerWidth, innerHeight, game: { x: box.x, y: box.y, width: box.width, height: box.height } };
  });
  async function pinch(name, x, y, startDistance, endDistance) {
    await page.evaluate(() => __DINO_TEST.startLevel(7));
    await ready();
    const before = await metrics();
    const left = point(41, x - startDistance, y), right = point(42, x + startDistance, y);
    await touch('touchStart', [left, right]);
    assert.equal((await page.evaluate(() => __touchActive)).length, 2);
    for (let step = 1; step <= 8; step++) {
      const gap = startDistance + (endDistance - startDistance) * step / 8;
      await touch('touchMove', [{ ...left, x: x - gap }, { ...right, x: x + gap }]);
      await page.waitForTimeout(18);
    }
    await touch('touchEnd', []);
    await page.waitForTimeout(140);
    assert.deepEqual(await metrics(), before, name + ' changed the game viewport.');
    assert.equal((await state()).state, 'play');
    pass(name + ' keeps visualViewport.scale, client width, and game bounds unchanged', before);
  }
  await pinch('Canvas two-finger pinch', 640, 390, 35, 130);
  await pinch('Tap button two-finger pinch', button.x + button.width / 2, button.y + button.height / 2, 15, 75);

  const events = await page.evaluate(() => __touchEvents);
  assert(events.every(event => event.trusted));
  assert(events.some(event => event.type === 'pointerdown' && !event.primary && event.target === 'world'));
  assert(events.some(event => event.type === 'pointerdown' && !event.primary && event.target === 'launchButton'));
  assert(!events.some(event => event.type === 'pointercancel'));
  pass('Browser-trusted non-primary contacts reach both launch surfaces without pointer cancellation');
  assert.deepEqual(errors, []);
  pass('No browser errors during speed, multi-touch, or pinch checks');
  const previewDirectory = path.join(repoRoot, 'outputs');
  fs.mkdirSync(previewDirectory, { recursive: true });
  await page.screenshot({ path: path.join(previewDirectory, 'DinoStoryGarden-toddler-preview.png') });
  fs.writeFileSync(workPath('toddler-input-results.json'), JSON.stringify({ passed: checks.length, checks, errors, pointerEvents: events }, null, 2));
  console.log('ALL ' + checks.length + ' CHECKS PASSED');
  await browser.close();
})().catch(async error => {
  console.error(error.stack);
  fs.writeFileSync(workPath('toddler-input-results.json'), JSON.stringify({ passed: checks.length, checks, errors, failure: error.stack }, null, 2));
  if (browser) await browser.close();
  process.exitCode = 1;
});
