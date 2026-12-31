const assert = require('node:assert/strict');
const fs = require('node:fs');
const { launchBrowser, gameUrl, workPath } = require('./helpers.cjs');

const URL = gameUrl();
const checks = [];
const errors = [];
let browser;
function passed(name, details) { checks.push({ name, status: 'pass', details }); console.log('PASS ' + name + (details ? ': ' + details : '')); }

(async () => {
  browser = await launchBrowser();
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, hasTouch: true });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push('pageerror: ' + error.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push('console: ' + msg.text()); });
  const state = () => page.evaluate(() => window.__DINO_TEST.getState());
  const settle = () => page.waitForFunction(() => !window.__DINO_TEST.getState().flight);
  const safe = () => page.waitForFunction(() => {
    const r = window.__DINO_TEST.round(), C = window.DinoCore;
    return window.__DINO_TEST.getState().state === 'play' && !r.flight && !r.done && r._cooldownRemaining <= 0.00001 &&
      !C.isBlocked(r.projectedArrivalAngle, r.hits, r.blocked.map(b => ({angle:b.angle,width:b.width+.12})), C.HIT_EXCLUSION + .06);
  }, null, { timeout: 15000 });
  async function finishCurrent(label) {
    await page.evaluate(() => window.__DINO_TEST.round().setSpeed(1));
    const initial = await state();
    const start = Date.now();
    let count = 0;
    while (!(await state()).done) {
      if (Date.now() - start > 60000) throw Error('Round completion timed out: ' + JSON.stringify(await state()));
      await safe();
      await page.keyboard.press('Space');
      await page.waitForTimeout(190);
      await settle();
      count++;
    }
    await page.waitForFunction(() => window.__DINO_TEST.getState().state === 'win', null, { timeout: 5000 });
    const done = await state();
    assert.equal(done.hitCount, done.total);
    assert(done.completed.includes(initial.level));
    assert.equal(await page.locator('#winPanel').isVisible(), true);
    passed(label, `${done.hitCount}/${done.total} hits from real keyboard shots; ${count} new attempts`);
  }

  await page.goto(URL);
  await page.waitForFunction(() => window.__DINO_TEST?.getState().state === 'home');
  const startup = await page.evaluate(async () => {
    const decoded = await Promise.all(['garden','dinosaurs','orbs','trex-party','reward-dinosaurs'].map(async name => {
      const im = new Image(); im.src = 'assets/' + name + '.png'; await im.decode(); return { name, width:im.naturalWidth, height:im.naturalHeight };
    }));
    return { levels:DINO_CONTENT.levels.length, chapters:DINO_CONTENT.chapters.length, images:__DINO_TEST.getState().images, decoded };
  });
  assert.equal(startup.levels,36); assert.equal(startup.chapters,6); assert.equal(startup.images.length,6);
  assert(startup.decoded.every(i=>i.width>0&&i.height>0));
  passed('Offline startup and all five image assets decode', JSON.stringify(startup));

  assert.equal(await page.evaluate(() => document.activeElement?.id),'playButton');
  await page.keyboard.press('Space');
  await page.waitForFunction(() => window.__DINO_TEST.getState().state === 'play');
  assert.equal((await state()).level,1);
  passed('Home focuses Play and Space starts level 1 without a pointer');
  await safe();
  let before = await state();
  await page.mouse.click(640,500);
  await page.waitForTimeout(250); await settle();
  let after = await state();
  assert.equal(after.hitCount + after.misses - before.hitCount - before.misses,1);
  passed('One mouse click launches exactly one projectile');

  await safe(); before = await state();
  await page.keyboard.down('Space');
  for(let i=0;i<4;i++){ await page.waitForTimeout(110); await page.keyboard.down('Space'); }
  await page.waitForTimeout(250); await page.keyboard.up('Space'); await settle();
  after = await state();
  assert.equal(after.hitCount + after.misses - before.hitCount - before.misses,1);
  passed('Holding Space, including repeated keydown events, launches only once');

  await safe(); before = await state();
  await page.touchscreen.tap(640,500);
  await page.waitForTimeout(250); await settle();
  after = await state();
  assert.equal(after.hitCount + after.misses - before.hitCount - before.misses,1);
  passed('One touchscreen tap launches exactly one projectile');

  // Orient a real blocker under the launch path. The actual UI input and
  // normal animation loop still create, fly, and resolve the projectile.
  before = await state();
  await page.evaluate(() => { const r=__DINO_TEST.round(); r.setSpeed(0); r.rotation=DinoCore.normalizeAngle(Math.PI/2-r.blocked[0].angle); });
  await page.keyboard.press('Space'); await page.waitForTimeout(250); await settle();
  after = await state();
  assert.equal(after.misses,before.misses+1); assert.equal(after.hitCount,before.hitCount);
  passed('Coral collision bounces and Gentle mode retains earlier hits', `${after.hitCount} retained hits`);

  await page.evaluate(() => { const r=__DINO_TEST.round(); r.rotation=DinoCore.normalizeAngle(Math.PI/2-r.hits[0]); });
  before = await state(); await page.keyboard.press('Space'); await page.waitForTimeout(250); await settle(); after = await state();
  assert.equal(after.misses,before.misses+1); assert.equal(after.hitCount,before.hitCount);
  passed('Collision with an attached leaf also bounces without awarding a hit');

  await page.evaluate(() => __DINO_TEST.round().setSpeed(.7));
  await page.locator('#pauseButton').click();
  before = await state(); assert.equal(before.state,'pause');
  await page.waitForTimeout(450); after = await state(); assert.equal(after.rotation,before.rotation);
  await page.locator('#resumeButton').click(); await page.waitForTimeout(150);
  assert.notEqual((await state()).rotation,before.rotation);
  passed('Pause freezes rotation and Resume restarts it');

  await page.locator('#pauseButton').click();
  const saved = await state();
  await page.reload(); await page.waitForFunction(() => window.__DINO_TEST?.getState().state==='home');
  await page.locator('#playButton').click();
  after = await state();
  assert.equal(after.level,saved.level); assert.equal(after.hitCount,saved.hitCount); assert.deepEqual(after.hits,saved.hits);
  passed('Reload restores the partially completed orb', `${after.hitCount} attached leaves restored`);

  await finishCurrent('Level 1 completes at its exact hit goal and shows the win panel');
  assert.equal(await page.evaluate(() => __DINO_TEST.progress().current),2);
  await page.reload(); await page.waitForFunction(() => window.__DINO_TEST?.getState().state==='home');
  assert.equal(await page.evaluate(() => document.activeElement?.id),'playButton');
  await page.keyboard.press('Space');
  assert.equal((await state()).level,2); assert.equal((await state()).hitCount,0);
  passed('Reload immediately after an ordinary win resumes at the next level on Play');
  await finishCurrent('Level 2 completes through real keyboard shots');
  await page.locator('#nextButton').click(); assert.equal((await state()).level,3); assert.equal((await state()).hitCount,0);
  passed('Next adventure advances to a fresh level 3 orb');

  await page.evaluate(() => __DINO_TEST.startLevel(6));
  await finishCurrent('Chapter-ending level 6 completes through real tapping');
  assert.equal(await page.evaluate(() => __DINO_TEST.progress().pendingStory),0);
  assert.equal(await page.evaluate(() => __DINO_TEST.progress().current),7);
  await page.reload(); await page.waitForFunction(() => window.__DINO_TEST?.getState().state==='home');
  assert.match(await page.locator('#playButton').innerText(),/Read our story/);
  await page.keyboard.press('Space');
  assert.equal((await state()).state,'story'); assert.equal((await state()).page,0);
  assert.equal((await state()).storyChapter,0);
  passed('Reload after a chapter win preserves and opens the pending story on Play');
  const firstText=await page.locator('#storyLine').innerText();
  assert.equal(await page.evaluate(() => document.activeElement?.id),'storyNext');
  await page.keyboard.press('Space'); assert.equal((await state()).page,1);
  assert.equal((await state()).state,'story');
  assert.notEqual(await page.locator('#storyLine').innerText(),firstText);
  await page.keyboard.press('Space'); assert.equal((await state()).page,2);
  assert.equal((await state()).state,'story');
  passed('Space advances both story pages instead of activating Close story');
  await page.locator('#storyPrevious').click(); assert.equal((await state()).page,1);
  await page.locator('#storyNext').click(); await page.locator('#storyNext').click();
  assert.equal((await state()).level,7); assert.equal((await state()).state,'play');
  assert.equal(await page.evaluate(() => __DINO_TEST.progress().pendingStory),null);
  passed('Chapter story has three distinct pages, backward navigation, and advances to level 7');

  await page.evaluate(() => __DINO_TEST.startLevel(36));
  await finishCurrent('Final level 36 completes with its 12-hit target');
  await page.locator('#nextButton').click();
  await page.locator('#storyNext').click(); await page.locator('#storyNext').click();
  assert.match(await page.locator('#storyNext').innerText(),/All done/);
  await page.locator('#storyNext').click(); assert.equal((await state()).state,'goodbye');
  assert.equal(await page.locator('#goodbyePanel').isVisible(),true);
  passed('Final story ends at the goodbye screen rather than an invalid level 37');
  assert.equal(await page.evaluate(() => __DINO_TEST.progress().current),1);
  assert.equal(await page.evaluate(() => __DINO_TEST.progress().pendingStory),null);
  await page.locator('#goodbyeHome').click(); await page.locator('#playButton').click();
  assert.equal((await state()).level,1); assert.equal((await state()).hitCount,0);
  passed('Finishing the final pending story clears it and Play starts a new level 1 replay');
  await page.locator('#pauseButton').click(); await page.locator('#endButton').click();

  await page.locator('#goodbyeHome').click(); await page.locator('#settingsButton').click();
  await page.locator('#soundToggle').uncheck(); await page.locator('#motionToggle').check();
  await page.locator('#speedSelect').selectOption('0.72'); await page.locator('#settingsDone').click();
  await page.reload(); await page.waitForFunction(() => window.__DINO_TEST?.getState().state==='home');
  const settings=(await state()).settings;
  assert.equal(settings.sound,false); assert.equal(settings.reducedMotion,true); assert.equal(settings.speed,.72);
  assert.equal(await page.evaluate(() => document.body.classList.contains('reduce-motion')),true);
  assert.equal(await page.evaluate(() => __DINO_TEST.sound.muted),true);
  passed('Mute, reduced motion, and selected turning speed survive reload');

  async function seedSave(seed, key) {
    // Navigate away first so the old page's beforeunload save cannot overwrite
    // the fixture. Seed once on a fresh document, then exercise a normal reload.
    await page.goto('about:blank');
    await page.addInitScript(({seed,key}) => {
      if(location.protocol==='file:' && !sessionStorage.getItem(key)) {
        localStorage.setItem('dino-story-garden-v1',JSON.stringify(seed));
        sessionStorage.setItem(key,'seeded');
      }
    }, {seed,key});
    await page.goto(URL); await page.waitForFunction(() => window.__DINO_TEST?.getState().state==='home');
    await page.reload(); await page.waitForFunction(() => window.__DINO_TEST?.getState().state==='home');
  }
  const validHits = await page.evaluate(() => {
    const hits=[],blocked=DINO_CONTENT.levels[1].blocked;
    for(let a=0;a<Math.PI*2 && hits.length<2;a+=.5)if(!DinoCore.isBlocked(a,hits,blocked))hits.push(a);
    return hits;
  });
  assert.equal(validHits.length,2);
  await seedSave({version:1,current:2,completed:Array.from({length:36},(_,i)=>i+1),pendingStory:null,
    round:{id:2,hits:validHits,rotation:.3,misses:0},settings:{mode:'gentle',speed:1,sound:false,reducedMotion:true}},'test-seed-complete-replay');
  await page.locator('#playButton').click();
  assert.equal((await state()).level,2); assert.equal((await state()).hitCount,2); assert.deepEqual((await state()).hits,validHits);
  passed('A fully completed garden still resumes a saved partial level 2 replay and its two hits');

  await seedSave({version:1,current:7,completed:[1,2,3,4,5,6],pendingStory:0,round:null,
    settings:{mode:'gentle',speed:1,sound:false,reducedMotion:true}},'test-seed-pending-shelf');
  await page.locator('#shelfButton').click();
  await page.locator('#bookGrid button').first().click();
  assert.equal((await state()).state,'story'); assert.equal((await state()).storyChapter,0);
  await page.locator('#storyNext').click(); await page.locator('#storyNext').click(); await page.locator('#storyNext').click();
  assert.equal((await state()).state,'shelf');
  assert.equal(await page.evaluate(() => __DINO_TEST.progress().pendingStory),null);
  await page.locator('#shelfClose').click();
  assert.doesNotMatch(await page.locator('#playButton').innerText(),/Read our story/);
  await page.locator('#playButton').click(); assert.equal((await state()).level,7);
  passed('Finishing a pending story through the library clears it and Home Play continues at level 7');

  assert.deepEqual(errors,[]);
  passed('No page errors or console errors during the full browser integration run');
  fs.writeFileSync(workPath('game-integration-results.json'),JSON.stringify({passed:checks.length,checks,errors},null,2));
  console.log(`ALL ${checks.length} CHECKS PASSED`);
  await browser.close();
})().catch(async error=>{
  console.error(error.stack);
  fs.writeFileSync(workPath('game-integration-results.json'),JSON.stringify({passed:checks.length,checks,errors,failure:error.stack},null,2));
  if(browser)await browser.close();
  process.exitCode=1;
});
