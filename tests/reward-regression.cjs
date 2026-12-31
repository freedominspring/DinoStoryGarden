/* Integration checks for faster targets and varied dinosaur victory dances.
 * Each win is produced by a real keyboard projectile; earlier valid hits are
 * prefilled through the test hook to keep the 36-level regression practical.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { launchBrowser, gameUrl, workPath } = require('./helpers.cjs');

const URL = gameUrl();
const checks = [], errors = [], parties = [];
let browser, page;
function passed(name, details) { checks.push({ name, status:'pass', details }); console.log('PASS ' + name + (details ? ': ' + details : '')); }

(async () => {
  browser = await launchBrowser();
  const context = await browser.newContext({viewport:{width:1280,height:720}});
  page = await context.newPage();
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', msg => {if(msg.type()==='error')errors.push('console: ' + msg.text());});
  const state = () => page.evaluate(() => __DINO_TEST.getState());
  await page.goto(URL);
  await page.waitForFunction(() => window.__DINO_TEST?.getState().state==='home');
  const assets = await page.evaluate(async () => {
    const list=['garden','dinosaurs','orbs','trex-party','reward-dinosaurs'];
    return Promise.all(list.map(async name => {const image=new Image();image.src='assets/'+name+'.png';await image.decode();return {name,width:image.naturalWidth,height:image.naturalHeight};}));
  });
  assert.equal(assets.length,5);assert(assets.every(a=>a.width>0&&a.height>0));
  assert((await state()).images.includes('trex-party'));
  assert((await state()).images.includes('reward-dinosaurs'));
  passed('All five local image assets decode, including every dinosaur reward atlas',JSON.stringify(assets));
  const speeds=await page.evaluate(() => DINO_CONTENT.levels.map(l=>l.speed));
  assert.equal(speeds.length,36);assert(speeds[0]>=.8);assert(speeds[35]>1.4);
  assert(speeds.every(n=>Number.isFinite(n)&&n>=.8));
  await page.evaluate(() => __DINO_TEST.startLevel(1));
  assert.equal((await state()).speed,speeds[0]);
  await page.evaluate(() => __DINO_TEST.startLevel(36));
  assert.equal((await state()).speed,speeds[35]);
  passed('Default target rotation is faster throughout all 36 levels',`level 1: ${speeds[0]}, level 36: ${speeds[35]} radians/sec`);

  async function prepareFinalShot(id) {
    return page.evaluate(id => {
      __DINO_TEST.startLevel(id);
      const r=__DINO_TEST.round(),C=DinoCore,angles=[];
      for(let angle=0;angle<C.TAU && angles.length<r.hitsRequired;angle+=.26) {
        if(!C.isBlocked(angle,angles,r.blocked,C.HIT_EXCLUSION+.06))angles.push(angle);
      }
      if(angles.length<r.hitsRequired)throw Error('Not enough valid test angles at level '+id);
      const last=angles.pop();r.hits=angles;r.hitCount=angles.length;r.setSpeed(0);
      r.rotation=C.normalizeAngle(Math.PI/2-last);r._cooldownRemaining=0;
      return {id,hits:r.hitCount,required:r.hitsRequired,safe:!C.isBlocked(r.projectedArrivalAngle,r.hits,r.blocked)};
    },id);
  }

  for(let id=1;id<=36;id++) {
    const setup=await prepareFinalShot(id);assert(setup.safe);assert.equal(setup.hits,setup.required-1);
    await page.keyboard.press('Space');
    await page.waitForFunction(() => __DINO_TEST.getState().party?.active, null, {timeout:2500});
    let s=await state();
    assert.equal(s.hitCount,s.total);assert(s.done);assert(s.completed.includes(id));
    const p=s.party;
    assert.equal(await page.locator('#partyCanvas').isVisible(),true,'Dance overlay is not visible during the celebration');
    assert(Number.isInteger(p.variant)&&p.variant>=0&&p.variant<=2,JSON.stringify(p));
    assert(Number.isInteger(p.dance)&&p.dance>=0&&p.dance<=4,JSON.stringify(p));
    assert(['trex','triceratops','stegosaurus','brontosaurus','parasaurolophus','ankylosaurus','spinosaurus','velociraptor'].includes(p.species),JSON.stringify(p));
    assert.equal(p.audioId,'reward.species.'+p.species);
    assert(p.speciesLabel && p.speciesCue);
    const previous=parties.at(-1);
    if(previous){assert.notDeepEqual([p.variant,p.dance],[previous.variant,previous.dance],'Exact party selection repeated on adjacent wins');assert.notEqual(p.species,previous.species,'Species repeated on adjacent wins');}
    parties.push({level:id,species:p.species,variant:p.variant,dance:p.dance});
    assert.equal(await page.locator('#winPanel').isVisible(),false,'Ordinary win panel appeared before dance finished');
    if(id===1) {
      await page.keyboard.press('Escape');
      const frozen=await state();assert.equal(frozen.state,'pause');assert(frozen.party.active);
      const elapsed=frozen.party.elapsed;
      assert.equal(typeof elapsed,'number','Party exposes elapsed time for pause verification');
      await page.waitForTimeout(450);
      assert.equal((await state()).party.elapsed,elapsed,'Party elapsed while paused');
      assert.equal((await state()).rotation,frozen.rotation,'Target rotated while paused');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(150);
      assert((await state()).party.elapsed>elapsed,'Party did not resume');
      passed('Pause freezes the dinosaur dance timer and target, and Resume continues both');
    }
    // Animations deliberately cap elapsed frame steps. On shared build agents,
    // allow slow rendering without skipping the actual three-second dance.
    await page.waitForFunction(() => __DINO_TEST.getState().state==='win',null,{timeout:15000});
    s=await state();assert.equal(s.party.active,false);
    assert.equal(await page.locator('#partyCanvas').isVisible(),false,'Dance overlay remains visible after the celebration');
    assert.equal(await page.locator('#winPanel').isVisible(),true);
    passed(`Level ${id} triggers a dinosaur dance then hides it for the normal win panel`,`${p.speciesLabel}, variant ${p.variant}, dance ${p.dance}`);
  }
  assert(new Set(parties.map(p=>p.variant+':'+p.dance)).size>=2);
  assert.equal(new Set(parties.slice(0,8).map(p=>p.species)).size,8);
  passed('All 36 victories use valid random choices and avoid immediate species or pair repeats',[...new Set(parties.map(p=>p.species))].join(', '));

  await page.evaluate(() => __DINO_TEST.enterHome());
  await page.locator('#settingsButton').click();
  await page.locator('#motionToggle').check();await page.locator('#soundToggle').uncheck();
  await page.locator('#settingsDone').click();
  await prepareFinalShot(1);await page.keyboard.press('Space');
  await page.waitForFunction(() => __DINO_TEST.getState().party?.active,null,{timeout:2500});
  const reduced=await state();assert.equal(reduced.settings.reducedMotion,true);assert.equal(reduced.settings.sound,false);
  assert.equal(await page.evaluate(() => __DINO_TEST.sound.muted),true);
  await page.waitForFunction(() => __DINO_TEST.getState().state==='win',null,{timeout:15000});
  assert.equal((await state()).party.active,false);
  passed('Reduced motion still shows and completes the victory dance with sound muted');
  assert.deepEqual(errors,[]);
  passed('No console or page errors in the faster-target and dance regression');
  fs.writeFileSync(workPath('party-game-results.json'),JSON.stringify({passed:checks.length,checks,parties,errors},null,2));
  console.log(`ALL ${checks.length} CHECKS PASSED`);
  await browser.close();
})().catch(async error => {
  console.error(error.stack);
  const finalState=page?await page.evaluate(()=>window.__DINO_TEST?.getState()).catch(()=>null):null;
  if(page)await page.screenshot({path:workPath('reward-regression-failure.png')}).catch(()=>{});
  fs.writeFileSync(workPath('party-game-results.json'),JSON.stringify({passed:checks.length,checks,parties,errors,failure:error.stack,finalState},null,2));
  if(browser)await browser.close();process.exitCode=1;
});
