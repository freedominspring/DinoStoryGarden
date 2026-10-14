const assert = require('node:assert/strict');
const fs = require('node:fs');
const {launchBrowser,gameUrl,workPath}=require('./helpers.cjs');
const checks=[],errors=[];let browser;
const pass=(name)=>{checks.push(name);console.log('PASS '+name);};
(async()=>{
 browser=await launchBrowser();
 const page=await browser.newPage({viewport:{width:1280,height:720},hasTouch:true});page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.goto(gameUrl());
 await page.waitForFunction(()=>__DINO_TEST?.getState().state==='home');
 await page.click('#playButton');
 // Arrange an empty safe gap without replacing the actual launch/update path.
 const ready=()=>page.evaluate(()=>{const r=__DINO_TEST.round();r.setSpeed(0);for(let i=0;i<720;i++){const a=i*Math.PI*2/720;if(!DinoCore.isBlocked(a,r.hits,r.blocked,DinoCore.HIT_EXCLUSION+.025)){r.rotation=DinoCore.normalizeAngle(DinoCore.TARGET_ANGLE-a);return true;}}throw Error('No gap');});
 const settle=()=>page.waitForFunction(()=>!__DINO_TEST.getState().flight);
 async function hit(){await ready();await page.locator('#launchButton').tap();await settle();await page.waitForTimeout(50);}
 await ready();const bounds=await page.locator('#launchButton').boundingBox();await page.mouse.move(bounds.x+bounds.width/2,bounds.y+bounds.height/2);await page.mouse.down();
 assert(await page.evaluate(()=>Boolean(__DINO_TEST.getState().flight)));pass('Tap button launches on pointer press before release');
 await settle();await page.waitForTimeout(220);await page.mouse.up();await page.waitForTimeout(220);assert.equal(await page.evaluate(()=>__DINO_TEST.getState().hitCount),1);pass('Pointer release and generated click do not fire a duplicate');
 await hit();await hit();assert.equal(await page.evaluate(()=>__DINO_TEST.getState().streak),3);assert(await page.locator('#streakBadge').isVisible());assert.match(await page.locator('#streakBadge').innerText(),/3 lovely taps/);pass('Three consecutive real touch hits show streak reward');
 await page.screenshot({path:workPath('excitement-streak.png')});
 await page.evaluate(()=>{const r=__DINO_TEST.round();r.rotation=DinoCore.normalizeAngle(DinoCore.TARGET_ANGLE-r.blocked[0].angle);});
 await page.locator('#launchButton').tap();await settle();await page.waitForTimeout(50);
 assert.equal(await page.evaluate(()=>__DINO_TEST.getState().streak),0);assert.equal(await page.evaluate(()=>__DINO_TEST.getState().hitCount),3);pass('Gentle bounce resets streak while keeping successful leaves');
 for(let i=3;i<8;i++)await hit();assert(await page.evaluate(()=>__DINO_TEST.getState().nearWinPlayed));assert.match(await page.locator('#streakBadge').innerText(),/2 leaves/);pass('Final two leaves trigger countdown and near-win sound cue');
 await hit();assert.match(await page.locator('#streakBadge').innerText(),/One more/);pass('Final leaf has a clear one-more cue');
 await hit();assert(await page.evaluate(()=>__DINO_TEST.getState().party.active));pass('Actual final touch hit starts a random dancing dinosaur');
 await page.evaluate(()=>DINO_ANDROID.pause());let freeze=await page.evaluate(()=>__DINO_TEST.getState());await page.waitForTimeout(300);let frozen=await page.evaluate(()=>__DINO_TEST.getState());assert.equal(frozen.state,'pause');assert.equal(frozen.party.elapsed,freeze.party.elapsed);pass('Native background hook pauses a victory celebration and saves');
 await page.evaluate(()=>DINO_ANDROID.wake());assert.equal(await page.evaluate(()=>DINO_ANDROID.getState()),'pause');pass('Returning from background waits for supervised resume');
 await page.click('#resumeButton');await page.waitForFunction(()=>__DINO_TEST.getState().state==='win',null,{timeout:5000});
 assert.equal(await page.evaluate(()=>__DINO_TEST.getState().stampCount),1);assert.match(await page.locator('#rewardTitle').innerText(),/new dinosaur stamp/);pass('Winning awards one persistent adventure stamp');
 await page.screenshot({path:workPath('excitement-win.png')});
 await page.evaluate(()=>__DINO_TEST.enterHome());await page.click('#rewardButton');assert.equal(await page.locator('.stamp:not(.locked)').count(),1);assert.equal(await page.locator('.stamp').count(),36);pass('Scrapbook shows all 36 goals and the earned illustrated stamp');
 await page.evaluate(()=>DINO_ANDROID.back());assert.equal(await page.evaluate(()=>DINO_ANDROID.getState()),'home');pass('Android Back closes the scrapbook');
 await page.reload();await page.waitForFunction(()=>__DINO_TEST?.getState().state==='home');assert.equal(await page.evaluate(()=>__DINO_TEST.getState().stampCount),1);pass('Stamp collection survives a page/app-style restart');
 await page.evaluate(()=>__DINO_TEST.startLevel(1));for(let i=0;i<10;i++)await hit();await page.waitForFunction(()=>__DINO_TEST.getState().state==='win',null,{timeout:5000});assert.equal(await page.evaluate(()=>__DINO_TEST.getState().stampCount),1);assert.match(await page.locator('#rewardTitle').innerText(),/^Your/);pass('Replaying an earned adventure does not duplicate its stamp');
 await page.evaluate(()=>{__DINO_TEST.startLevel(3);__DINO_TEST.progress();});await page.waitForTimeout(100);await page.evaluate(()=>DINO_ANDROID.back());assert.equal(await page.evaluate(()=>DINO_ANDROID.getState()),'pause');pass('Android Back pauses live play instead of exiting');
 await page.evaluate(()=>{DINO_ANDROID.back();__DINO_TEST.pause();});assert.equal(await page.evaluate(()=>DINO_ANDROID.getState()),'pause');
 await page.evaluate(()=>{const s=__DINO_TEST.sound;s.setMuted(true);return [s.streak(3),s.nearWin(),s.bonus()];}).then(a=>assert.deepEqual(a,[false,false,false]));pass('All new sound cues respect mute');
 await page.evaluate(()=>{
   __DINO_TEST.startLevel(3);DINO_ANDROID.pause();
   const original=window.requestAnimationFrame.bind(window);
   window.requestAnimationFrame=callback=>{window.requestAnimationFrame=original;return original(time=>callback(time-2000));};
   // A real explicit resume must work even if the native wake arrives late.
   document.getElementById('resumeButton').click();
 });
 const beforeStale=await page.evaluate(()=>__DINO_TEST.getState());await page.waitForTimeout(300);
 const afterStale=await page.evaluate(()=>__DINO_TEST.getState());assert.equal(afterStale.state,'play');assert.equal(afterStale.lifecyclePaused,false);assert.notEqual(afterStale.rotation,beforeStale.rotation);pass('Resume survives an older queued animation timestamp and a late native wake');
 assert.deepEqual(errors,[]);pass('No browser errors');
 fs.writeFileSync(workPath('excitement-game-results.json'),JSON.stringify({passed:checks.length,checks,errors},null,2));await browser.close();
})().catch(async e=>{console.error(e);fs.writeFileSync(workPath('excitement-game-results.json'),JSON.stringify({passed:checks.length,checks,errors,failure:e.stack},null,2));if(browser)await browser.close();process.exitCode=1;});
