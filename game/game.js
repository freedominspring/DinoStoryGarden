/* Dino Story Garden. Offline canvas game; fixed content and local progress. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const W = 1280, H = 720, CX = 640, CY = 311, R = 145, LAUNCH_Y = 601;
  const TAU = Math.PI * 2, SAVE_KEY = 'dino-story-garden-v1';
  const content = window.DINO_CONTENT, Core = window.DinoCore;
  const canvas = $('world'), ctx = canvas.getContext('2d');
  const storyCanvas = $('storyArt'), sc = storyCanvas.getContext('2d');
  const sound = new window.DinoSound();
  const images = {}, particles = [], rings = [], popups = [];
  const partyCanvas = $('partyCanvas');
  const panels = ['winPanel','pausePanel','settingsPanel','shelfPanel','storyPanel','goodbyePanel','rewardPanel'];
  const androidApp = window.DINO_ANDROID_APP === true || new URLSearchParams(location.search).has('android');
  document.body.classList.toggle('android-app',androidApp);
  const narration = Object.assign({}, content.strings);
  const defaults = () => ({version:1, current:1, completed:[], round:null, pendingStory:null, settings:{mode:'gentle', speed:1, sound:true, reducedMotion:false}});
  let progress = defaults(), saveAvailable = true, saveBlocked = false;
  const previousKey = SAVE_KEY+'-previous';
  function unpackSave(raw){
    if(!raw || raw.length>32768)return null;
    let data;
    try{data=JSON.parse(raw);}catch{return null;}
    if(data?.version!==1 || !Array.isArray(data.completed) || !Number.isInteger(data.current)
        || data.current<1 || data.current>36 || !data.completed.every(id=>Number.isInteger(id)&&id>=1&&id<=36))return null;
    const r=data.round;
    if(r!=null && (r.id!==data.current || !Array.isArray(r.hits) || !r.hits.every(Number.isFinite)
        || r.hits.length>=content.levels[r.id-1].hitsRequired || !Number.isFinite(r.rotation)))return null;
    return data;
  }
  function storageWarning(line){
    saveAvailable=false;$('saveNotice').hidden=false;$('saveNotice').textContent=line;
  }
  try {
    const raw=localStorage.getItem(SAVE_KEY);
    let parsed=unpackSave(raw);
    if(!parsed){
      const last=unpackSave(localStorage.getItem(previousKey));
      if(last){
        parsed=last;
        storageWarning('The last good garden save was restored.');
      }else if(raw!==null){
        saveBlocked=true;
        storageWarning('This save needs help. Play is temporary until a grown-up restores or resets progress.');
      }
    }
    if (parsed && parsed.version === 1) {
      progress.current = Number.isInteger(parsed.current) ? Math.max(1,Math.min(36,parsed.current)) : 1;
      progress.completed = [...new Set((Array.isArray(parsed.completed)?parsed.completed:[]).filter(x=>Number.isInteger(x)&&x>=1&&x<=36))];
      const st = parsed.settings || {};
      progress.settings = {mode:st.mode==='classic'?'classic':'gentle',speed:[.72,1,1.45].includes(st.speed)?st.speed:1,sound:st.sound!==false,reducedMotion:st.reducedMotion===true};
      progress.round = parsed.round || null;
      progress.pendingStory = Number.isInteger(parsed.pendingStory)&&parsed.pendingStory>=0&&parsed.pendingStory<6?parsed.pendingStory:null;
    }
  } catch (_) { saveBlocked=true;storageWarning('Progress cannot be saved in this browser session.'); }
  let state='loading', round=null, level=null, clock=0, lastTime=0, hitTime=-100, missTime=-100, winTime=-100, cheerTime=-100;
  let pendingWin=false, feedbackUntil=0, settingsReturn='home', shelfReturn='home', page=0, storyChapter=0, storyFromWin=false, storyStarted=0;
  let visibleBeforePause='play', voice=null, lastInputType='pointer';
  let streak=0, bestStreak=0, streakTime=-100, nearWinPlayed=false, levelStarted=0, newStamp=false, lifecyclePaused=false;
  const reduced = () => progress.settings.reducedMotion;
  const party = new window.DinoParty(partyCanvas,{getImage:()=>images['trex-party'],getRewardImage:()=>images['reward-dinosaurs'],getFriends:()=>images['picnic-dinosaurs'],getReducedMotion:reduced});
  const text = (id,value,stringId) => { $(id).textContent=value; if(stringId) {narration[stringId]=value;$(id).dataset.audioId=stringId;} };
  function speak(id) {
    // Fixed local files can be supplied later in audio-map.js. No live API call.
    if(voice){voice.pause();voice=null;}
    const path=(window.DINO_AUDIO_MAP||{})[id];
    if(!path || !progress.settings.sound) return;
    voice=new Audio(path);voice.volume=.7;voice.play().catch(()=>{});
  }
  function save() {
    if(saveBlocked)return;
    try {
      const next=JSON.stringify(progress), current=localStorage.getItem(SAVE_KEY);
      if(current===next)return;
      if(!unpackSave(next))throw Error('Invalid save');
      if(unpackSave(current))localStorage.setItem(previousKey,current);
      localStorage.setItem(SAVE_KEY,next);
      saveAvailable=true;
    }catch{storageWarning('Progress cannot be saved in this browser session.');}
  }
  function saveRound() {
    if(state==='picnic')return;
    if(round && level && !round.done) progress.round={id:level.id,hits:round.hits.slice(),rotation:round.rotation,misses:round.misses};
    save();
  }
  function fit() {
    const vw=document.documentElement.clientWidth,vh=document.documentElement.clientHeight;
    const scale=Math.min(vw/W,vh/H);
    document.body.classList.toggle('phone-layout',androidApp || vh<=500 || (vw<=900&&matchMedia('(pointer:coarse)').matches));
    $('game').style.transform=`scale(${scale})`;
    $('game').style.left=`${(vw-W*scale)/2}px`;
    $('game').style.top=`${(vh-H*scale)/2}px`;
    const dpr=Math.min(devicePixelRatio||1,2);
    canvas.width=W*dpr;canvas.height=H*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);
    partyCanvas.width=W*dpr;partyCanvas.height=H*dpr;partyCanvas.getContext('2d').setTransform(dpr,0,0,dpr,0,0);
  }
  window.addEventListener('resize',fit);fit();
  function modal(id) {
    panels.forEach(p=>$(p).hidden=p!==id);
    $('shade').hidden=!id;
    if(id) { const preferred={storyPanel:'storyNext',pausePanel:'resumeButton',winPanel:'nextButton',settingsPanel:'settingsDone',shelfPanel:'shelfClose',goodbyePanel:'goodbyeHome',rewardPanel:'rewardClose'};const first=$(preferred[id])||$(id).querySelector('button:not([disabled])'); if(first) first.focus({preventScroll:true}); }
  }
  function enterHome() {
    state='home';pendingWin=false;party.clear();modal(null);$('home').hidden=false;$('playUI').hidden=true;$('hud').hidden=true;
    text('continueLabel',progress.completed.length ? `${progress.completed.length} adventures made · your garden is saved` : 'Tap, click, or press Space','UI.continue.'+progress.completed.length);
    text('stampHomeCount',`${progress.completed.length} of 36 collected`,'UI.stamps.count.'+progress.completed.length);
    const playVariant=progress.pendingStory!==null?'story':progress.completed.length===36&&!progress.round&&progress.current===1?'replay':progress.completed.length || progress.round?'continue':'start';
    text('playButton',{story:'Read our story  →',replay:'Play again  ▶',continue:'Keep exploring  →',start:'Let’s play  ▶'}[playVariant],'UI.play.'+playVariant);
    sound.stop();if(voice)voice.pause();
    $('playButton').focus({preventScroll:true});
    window.DinoController?.refresh();
  }
  function applySettings() {
    sound.setMuted(!progress.settings.sound);
    document.body.classList.toggle('reduce-motion',reduced());
    $('soundButton').classList.toggle('muted',!progress.settings.sound);
    $('soundButton').setAttribute('aria-label',progress.settings.sound?'Mute sound':'Turn sound on');
    $('modeSelect').value=progress.settings.mode;$('speedSelect').value=String(progress.settings.speed);
    $('soundToggle').checked=progress.settings.sound;$('motionToggle').checked=reduced();
    text('modeLabel',progress.settings.mode==='gentle'?'Gentle play · keep your leaves':'Classic play · a fresh try after a miss','UI.mode.'+progress.settings.mode);
    if(round && level){round.mode=progress.settings.mode;round.setSpeed(level.speed*progress.settings.speed);}
  }
  function startLevel(id,restore=false) {
    level=content.levels[Math.max(0,Math.min(35,id-1))];
    round=new Core.Round({hitsRequired:level.hitsRequired,speed:level.speed*progress.settings.speed,blocked:level.blocked,mode:progress.settings.mode,radius:R,flightDistance:LAUNCH_Y-(CY+R),projectileSpeed:1050});
    // Start with an inviting clear gap; subsequent shots still require timing.
    for(let i=0;i<64;i++){round.rotation=i*TAU/64;if(round.blocked.every(b=>Core.angleDistance(round.projectedArrivalAngle,b.angle)>b.width/2+.5))break;}
    const old=progress.round;
    if(restore && old && old.id===level.id && Array.isArray(old.hits) && old.hits.length<level.hitsRequired && old.hits.every(a=>Number.isFinite(a))) {
      round.hits=old.hits.map(Core.normalizeAngle);round.hitCount=round.hits.length;
      round.rotation=Number.isFinite(old.rotation)?Core.normalizeAngle(old.rotation):0;
      round.misses=Number.isInteger(old.misses)?Math.max(0,old.misses):0;
    }
    progress.current=level.id;progress.round=null;state='play';pendingWin=false;
    streak=0;bestStreak=0;streakTime=-100;nearWinPlayed=false;levelStarted=clock;newStamp=false;
    party.clear();
    particles.length=0;rings.length=0;popups.length=0;hitTime=missTime=winTime=-100;
    modal(null);$('home').hidden=true;$('playUI').hidden=false;$('hud').hidden=false;
    const ch=content.chapters[level.chapter];
    text('chapterLabel',ch.name,'chapter.'+ch.id+'.name');
    text('wordLabel',level.word,'level.'+level.id+'.word');
    text('phraseLabel',level.phrase,'level.'+level.id+'.phrase');
    text('levelLabel',`ADVENTURE ${level.id} OF 36`,'UI.adventure.'+level.id);
    text('goalTitle',level.title,'level.'+level.id+'.title');
    text('goalLabel',level.goal,'level.'+level.id+'.goal');
    $('chapterDots').replaceChildren();
    for(let i=0;i<6;i++) {const s=document.createElement('span');s.className=i===level.index?'current':progress.completed.includes(level.chapter*6+i+1)?'done':'';$('chapterDots').append(s);}
    $('hitDots').replaceChildren();for(let i=0;i<level.hitsRequired;i++)$('hitDots').append(document.createElement('i'));
    text('hitTotal',String(level.hitsRequired),'UI.total.'+level.hitsRequired);
    updateHits();applySettings();saveRound();showFeedback('Find a gap. Tap!',false,3.2);
    speak('level.'+level.id+'.phrase');
  }
  function updateHits(){
    text('hitCount',String(round.hitCount),'UI.number.'+round.hitCount);[...$('hitDots').children].forEach((p,i)=>p.classList.toggle('lit',i<round.hitCount));
    const remaining=round.hitsRequired-round.hitCount,badge=$('streakBadge');
    badge.hidden=round.done || (streak<3 && remaining>3);
    const finishing=remaining<=3;badge.classList.toggle('finishing',finishing);
    const label=finishing?(remaining===1?'One more leaf!':`${remaining} leaves to go!`):`${streak} lovely taps! ★`;
    text('streakBadge',label,'UI.streak.'+(finishing?'remaining.':'combo.')+(finishing?remaining:streak));
  }
  function showFeedback(line,bad=false,duration=1.5){text('feedback',line,'UI.feedback.'+line.toLowerCase().replace(/[^a-z0-9]+/g,'_'));$('feedback').className='feedback show'+(bad?' miss':'');feedbackUntil=clock+duration;}
  async function unlock(){await sound.unlock();}
  function fire() {
    if(state!=='play'||!round||pendingWin)return;
    unlock();
    if(round.fire()){sound.shoot();emit(CX,LAUNCH_Y,reduced()?3:9,['#efffd1','#ffe3a5'],85,.3);}
  }
  function onHit(e) {
    hitTime=clock;cheerTime=clock;streak++;bestStreak=Math.max(bestStreak,streak);sound.hit(streak);
    const milestone=streak>=3&&streak%3===0;
    if(milestone){streakTime=clock;sound.streak(streak);$('streakBadge').classList.remove('pop');void $('streakBadge').offsetWidth;$('streakBadge').classList.add('pop');emit(CX,CY,reduced()?5:32,['#ffe087','#8dccbd','#fff8cc'],230,.9);}
    if(round.hitsRequired-round.hitCount===2&&!nearWinPlayed){nearWinPlayed=true;sound.nearWin();}
    const amount=reduced()?5:24;
    emit(CX,CY+R,amount,['#fbbd59','#fff8cf','#71ba8b','#f5df88'],160,.65);
    rings.push({x:CX,y:CY+R,t:0,max:.48,color:'#fff9d8'});
    popups.push({x:CX+40,y:CY+R+10,t:0,text:milestone?'★ '+streak:'+1',color:milestone?'#b78628':'#3b8660'});
    updateHits();saveRound();
    if(round.hitCount===1) showFeedback('A lovely little tap!');
    else if(round.hitCount===Math.ceil(round.hitsRequired/2)) showFeedback('Look at it grow!');
    else if(round.hitsRequired-round.hitCount===1) showFeedback('One more leaf!');
    else if(round.hitsRequired-round.hitCount===2) showFeedback('Almost there!');
    else if(milestone) showFeedback('Lovely taps! The garden sparkles!');
  }
  function onMiss(e) {
    missTime=clock;streak=0;sound.miss();updateHits();
    emit(CX,CY+R,8,['#ed9c80','#fff1d4'],95,.55);
    popups.push({x:CX,y:CY+R+18,t:0,text:'bounce!',color:'#c47454'});
    showFeedback(e.reset?'A fresh try. Find a gap!':round.assistanceRemaining>0?'A little slower. Find a gap.':'Bounce! Find another gap.',true,2);
    saveRound();
  }
  function onWin() {
    if(pendingWin)return;
    pendingWin=true;winTime=clock;cheerTime=clock;const reward=party.start();sound.win();sound.party(reward.dance);sound.dino(window.DinoParty.species.findIndex(d=>d.id===reward.species));
    partyCanvas.setAttribute('aria-label',reward.speciesCue || 'A dinosaur dances to celebrate your win');
    // VoiceStudio can later supply reviewed local clips for these stable IDs.
    if(reward.audioId)speak(reward.audioId);
    newStamp=!progress.completed.includes(level.id);
    if(newStamp)progress.completed.push(level.id);
    progress.current=Math.min(36,level.id+1);
    if(level.index===5)progress.pendingStory=level.chapter;
    progress.round=null;save();
    emit(CX,CY, reduced()?12:90,['#ffd277','#fff9ce','#8dcca0','#ef9c89'],320,1.7);
    rings.push({x:CX,y:CY,t:0,max:1.05,color:'#ffe7a3'});
    showFeedback('You did it!',false,2);
  }
  function showWin() {
    state='win';$('playUI').hidden=true;
    const ch=content.chapters[level.chapter];
    text('winEyebrow',level.index===5?'A NEW STORY TO SHARE':'A LITTLE DISCOVERY','UI.win.eyebrow.'+(level.index===5?'story':'word'));
    text('winTitle',level.word+'!','level.'+level.id+'.celebration');
    text('winPhrase',level.phrase,'level.'+level.id+'.phrase');
    const rewardContext=$('rewardArt').getContext('2d');drawStamp(rewardContext,level,120);
    text('rewardTitle',newStamp?'A new dinosaur stamp!':'Your dinosaur stamp!','UI.reward.'+(newStamp?'new':'replay'));
    text('rewardDetail',`${progress.completed.length} of 36 collected`,'UI.stamps.count.'+progress.completed.length);
    if(newStamp)sound.bonus();
    text('winBridge','Together: '+level.bridge,'level.'+level.id+'.bridge');
    text('nextButton',level.index===5?'Open our storybook  →':'Next adventure  →','UI.next.'+(level.index===5?'story':'level'));
    $('winProgress').replaceChildren();
    for(let i=0;i<6;i++){const s=document.createElement('span');s.className=progress.completed.includes(level.chapter*6+i+1)?'done':'';s.textContent=s.className?'✓':'';$('winProgress').append(s);}
    modal('winPanel');speak('level.'+level.id+'.phrase');
  }
  function pause() {
    if(state!=='play')return;visibleBeforePause=state;state='pause';saveRound();modal('pausePanel');sound.stop();if(voice)voice.pause();
  }
  function resume(){lifecyclePaused=false;state=visibleBeforePause;modal(null);lastTime=performance.now();unlock();if(voice&&progress.settings.sound)voice.play().catch(()=>{});}
  function showSettings(){settingsReturn=state;if(state==='play')saveRound();state='settings';applySettings();$('resetConfirm').hidden=true;modal('settingsPanel');sound.stop();if(voice)voice.pause();}
  function settingsDone(){applySettings();save();if(settingsReturn==='home')enterHome();else if(settingsReturn==='pause'){state='pause';modal('pausePanel');}else{state='play';modal(null);lastTime=performance.now();if(voice&&progress.settings.sound)voice.play().catch(()=>{});}}
  function goodbye(){if(state==='play'||state==='pause')saveRound();state='goodbye';$('playUI').hidden=true;modal('goodbyePanel');sound.stop();if(voice)voice.pause();}
  function showShelf(){shelfReturn=state;state='shelf';const grid=$('bookGrid');grid.replaceChildren();content.chapters.forEach((ch,i)=>{const b=document.createElement('button');const open=progress.completed.includes((i+1)*6);b.className='book'+(open?'':' locked');b.style.background=ch.accent;b.disabled=!open;b.setAttribute('aria-label',ch.story.title+(open?'':' locked'));const icon=document.createElement('span');icon.className='book-symbol';icon.textContent=['❧','●','⌂','✿','♫','▤'][i];const title=document.createElement('span');title.className='book-title';title.textContent=ch.story.title;b.append(icon,title);b.addEventListener('click',()=>openStory(i,false));grid.append(b);});modal('shelfPanel');}
  function openStory(chapter,fromWin){storyChapter=chapter;storyFromWin=fromWin;page=0;state='story';$('playUI').hidden=true;modal('storyPanel');renderStoryText();sound.page();}
  function renderStoryText(){const ch=content.chapters[storyChapter];text('storyChapter',ch.name,'chapter.'+ch.id+'.name');text('storyTitle',ch.story.title,'chapter.'+ch.id+'.story.title');text('storyLine',ch.story.pages[page].text,'chapter.'+ch.id+'.story.page.'+page);text('storyPageLabel',`${page+1} / 3`,'UI.story.page.'+page);$('storyPrevious').disabled=page===0;text('storyNext',page<2?'Next page  →':storyFromWin?(level.id===36?'All done  ♥':'Next world  →'):'Back to our books','UI.story.next.'+(page<2?'page':storyFromWin?(level.id===36?'end':'world'):'shelf'));storyStarted=clock;speak('chapter.'+ch.id+'.story.page.'+page);}
  function advanceStory(){sound.page();if(page<2){page++;renderStoryText();return;}if(progress.pendingStory===storyChapter){progress.pendingStory=null;if(storyChapter===5)progress.current=1;save();}if(storyFromWin){if(level.id<36)startLevel(level.id+1);else goodbye();}else showShelf();}
  function closeStory(){if(storyFromWin)goodbye();else showShelf();}
  function drawStamp(c,l,size){
    c.clearRect(0,0,size,size);const ch=content.chapters[l.chapter];
    ellipse(c,size/2,size/2,size*.46,size*.46,'#fff4c9');c.strokeStyle=ch.accent;c.lineWidth=size*.025;c.beginPath();c.arc(size/2,size/2,size*.46,0,TAU);c.stroke();
    dino(c,l.character,size*.43,size*.86,size*.72,true,0);concept(c,l.word,size*.75,size*.67,size*.30);
    star(c,size*.75,size*.22,size*.10,0,'#e7aa46');
  }
  function showRewards(){
    state='rewards';const grid=$('stampGrid');grid.replaceChildren();
    for(const l of content.levels){const cell=document.createElement('div'),earned=progress.completed.includes(l.id);cell.className='stamp'+(earned?'':' locked');cell.setAttribute('aria-label',earned?'Collected: '+l.word:'Adventure '+l.id+' stamp not collected');
      if(earned){const art=document.createElement('canvas');art.width=120;art.height=120;drawStamp(art.getContext('2d'),l,120);cell.append(art);}else{const starMark=document.createElement('b');starMark.textContent='☆';cell.append(starMark);}
      const label=document.createElement('span');label.textContent=earned?l.word:String(l.id);cell.append(label);grid.append(cell);
    }
    text('rewardShelfCount',`${progress.completed.length} of 36 adventure stamps collected`,'UI.stamps.shelf.'+progress.completed.length);modal('rewardPanel');sound.page();
  }
  function fullscreen(){if(androidApp)return;const el=document.documentElement;if(document.fullscreenElement){document.exitFullscreen().catch(()=>{});}else if(el.requestFullscreen){el.requestFullscreen().catch(()=>showFeedback('Use F11 for full screen',false,3));}}
  const action=(id,fn)=>$(id).addEventListener('click',e=>{e.stopPropagation();unlock();fn(e);});
  action('playButton',()=>{if(progress.pendingStory!==null){level=content.levels[(progress.pendingStory+1)*6-1];openStory(progress.pendingStory,true);}else startLevel(progress.current,true);fullscreenOnStart();});
  function fullscreenOnStart(){if(!androidApp&&!document.fullscreenElement&&document.documentElement.requestFullscreen)document.documentElement.requestFullscreen().catch(()=>{});}
  const handleTap=e=>{if(e.pointerType!=='touch'&&e.button!==0)return;e.preventDefault();lastInputType=e.pointerType;fire();};
  $('launchButton').addEventListener('pointerdown',handleTap);
  $('launchButton').addEventListener('click',e=>{e.stopPropagation();if(e.detail===0)fire();});
  canvas.addEventListener('pointerdown',handleTap);
  // Resting fingers may coexist with new taps. No zoom gesture may capture them.
  document.addEventListener('touchmove',e=>{if(e.touches.length>1)e.preventDefault();},{passive:false});
  for(const type of ['gesturestart','gesturechange','gestureend'])document.addEventListener(type,e=>e.preventDefault(),{passive:false});
  action('pauseButton',pause);action('homeButton',pause);action('resumeButton',resume);action('endButton',goodbye);action('winHome',goodbye);
  action('nextButton',()=>{if(level.index===5)openStory(level.chapter,true);else startLevel(level.id+1);});
  action('settingsButton',showSettings);action('pauseSettings',showSettings);action('settingsDone',settingsDone);
  action('picnicButton',()=>{
    if(state!=='home')return;
    fullscreenOnStart();
    cancelAnimationFrame(gardenFrame);
    state='picnic';
    $('home').hidden=true;
    sound.stop();
    window.DinoPicnic.start({sound, reducedMotion:reduced, images:{
      friends:images['picnic-dinosaurs'],reward:images['reward-dinosaurs'],trex:images['trex-party']
    },onHome:()=>{ awaitNeutral=true;enterHome();lastTime=performance.now();gardenFrame=requestAnimationFrame(frame); }});
    window.DinoController?.refresh();
  });
  action('safariButton',()=>{saveRound();location.href='safari/index.html';});
  action('soundButton',()=>{progress.settings.sound=!progress.settings.sound;applySettings();save();});action('fullButton',fullscreen);
  action('wordReplay',()=>{cheerTime=clock;showFeedback(level.word+'!',false,1.8);sound.page();speak('level.'+level.id+'.phrase');});
  action('shelfButton',showShelf);action('shelfClose',enterHome);action('storyNext',advanceStory);action('storyClose',closeStory);
  action('rewardButton',showRewards);action('rewardClose',enterHome);
  action('storyPrevious',()=>{if(page>0){page--;renderStoryText();sound.page();}});action('goodbyeHome',enterHome);
  action('resetButton',()=>$('resetConfirm').hidden=false);action('resetNo',()=>$('resetConfirm').hidden=true);
  action('resetYes',()=>{saveBlocked=false;const settings=progress.settings;progress=defaults();progress.settings=settings;round=null;level=null;save();
    if(saveAvailable){try{localStorage.removeItem(previousKey);}catch{}$('saveNotice').hidden=true;}
    enterHome();});
  $('modeSelect').addEventListener('change',()=>{progress.settings.mode=$('modeSelect').value;});
  $('speedSelect').addEventListener('change',()=>{progress.settings.speed=Number($('speedSelect').value);});
  $('soundToggle').addEventListener('change',()=>{progress.settings.sound=$('soundToggle').checked;sound.setMuted(!progress.settings.sound);});
  $('motionToggle').addEventListener('change',()=>{progress.settings.reducedMotion=$('motionToggle').checked;document.body.classList.toggle('reduce-motion',reduced());});
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'){e.preventDefault();if(!e.repeat)handleBack();return;}
    if(state==='picnic')return;
    if(window.DinoBindings(e.code)==='Space'||e.code==='Enter'){
      if(e.repeat){e.preventDefault();return;}
      if(state==='play'){e.preventDefault();lastInputType='keyboard';fire();}
    }
    if(e.key==='Tab' && !$('shade').hidden){const p=panels.map($).find(x=>!x.hidden);if(p){const f=[...p.querySelectorAll('button:not([disabled]),select,input')].filter(x=>x.offsetParent!==null);const first=f[0],last=f[f.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}}
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});window.addEventListener('blur',()=>{if(state==='play')pause();});
  window.addEventListener('beforeunload',()=>{if(state!=='picnic')saveRound();});
  function handleBack(){
    if(state==='picnic'){window.DinoPicnic.back();return true;}
    if(state==='play')pause();else if(state==='pause')resume();else if(state==='settings')settingsDone();else if(state==='story')closeStory();else if(state==='shelf'||state==='rewards')enterHome();else if(state==='win')goodbye();else if(state==='goodbye')enterHome();
    return true;
  }
  window.DINO_ANDROID={
    pause(){lifecyclePaused=true;if(state==='picnic'){window.DinoPicnic.pause();return;}pause();saveRound();sound.stop();if(voice)voice.pause();},
    wake(){lifecyclePaused=false;lastTime=performance.now();},
    back(){return handleBack();},ready(){return state!=='loading';},getState(){return state;}
  };

  // Drawing helpers. Main characters and rotating objects are AI-generated PNG sprites.
  function ellipse(c,x,y,rx,ry,color){c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);c.fill();}
  function rect(c,x,y,w,h,r,color){c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,r);c.fill();}
  function line(c,points,width,color){c.strokeStyle=color;c.lineWidth=width;c.lineCap='round';c.lineJoin='round';c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.stroke();}
  function leaf(c,x,y,size,angle=0,color='#72b47a'){
    c.save();c.translate(x,y);c.rotate(angle);c.fillStyle=color;c.beginPath();c.moveTo(0,-size*.65);c.bezierCurveTo(size*.62,-size*.55,size*.55,size*.42,0,size*.55);c.bezierCurveTo(-size*.53,size*.36,-size*.58,-size*.4,0,-size*.65);c.fill();line(c,[[0,size*.5],[0,-size*.45]],Math.max(1,size*.045),'#f8f5cbb5');c.restore();
  }
  function star(c,x,y,s,angle,color){c.save();c.translate(x,y);c.rotate(angle);c.fillStyle=color;c.beginPath();for(let j=0;j<10;j++){const r=j%2?s*.44:s,a=j*Math.PI/5-Math.PI/2;j?c.lineTo(Math.cos(a)*r,Math.sin(a)*r):c.moveTo(Math.cos(a)*r,Math.sin(a)*r);}c.closePath();c.fill();c.restore();}
  function dino(c,name,x,y,size,cheer=0,bob=0){
    if(!images.dinosaurs)return;
    const col={pip:0,nori:1,roo:2}[name]||0,row=cheer?1:0;
    const sw=images.dinosaurs.width/3,sh=images.dinosaurs.height/2;
    c.save();c.translate(x,y);const a=reduced()?0:Math.sin(bob)*.018;c.rotate(a);c.drawImage(images.dinosaurs,col*sw,row*sh,sw,sh,-size/2,-size,size,size);c.restore();
  }
  function orb(c,type,x,y,r,rotation=0,scale=1){
    const col={egg:0,seed:1,sun:2}[type]||0;
    c.save();c.translate(x,y);c.rotate(rotation);c.scale(scale,2-scale);
    if(images.orbs){const cell=images.orbs.width/3;c.drawImage(images.orbs,col*cell,0,cell,images.orbs.height,-r*1.22,-r*1.22,r*2.44,r*2.44);}else ellipse(c,0,0,r,r,'#b6d8bc');c.restore();
  }
  function ball(c,x,y,r,color='#df8572'){ellipse(c,x,y+3,r,r,'#ba6c5870');ellipse(c,x,y,r,r,color);c.strokeStyle='#ffe7b9';c.lineWidth=r*.23;c.beginPath();c.arc(x,y,r*.64,.4,3.5);c.stroke();ellipse(c,x-r*.25,y-r*.32,r*.16,r*.11,'#fff6db90');}
  function basket(c,x,y,size,open=true){rect(c,x-size*.57,y-size*.18,size*1.14,size*.65,10,'#c3915f');for(let i=0;i<5;i++)line(c,[[x-size*.5,y+i*size*.1],[x+size*.5,y+i*size*.1]],3,'#eac293');for(let i=0;i<5;i++)line(c,[[x-size*.4+i*size*.2,y-size*.1],[x-size*.35+i*size*.18,y+size*.42]],2,'#ab774d');if(open)line(c,[[x-size*.55,y-size*.2],[x-size*.5,y-size*.4],[x+size*.47,y-size*.4],[x+size*.55,y-size*.2]],8,'#cb9864');}
  function cup(c,x,y,s,color='#7bb8bb'){c.fillStyle=color;c.beginPath();c.moveTo(x-s*.42,y-s*.45);c.lineTo(x+s*.42,y-s*.45);c.lineTo(x+s*.32,y+s*.45);c.quadraticCurveTo(x,y+s*.55,x-s*.32,y+s*.45);c.closePath();c.fill();ellipse(c,x,y-s*.45,s*.42,s*.1,'#e6f4e5');line(c,[[x+s*.4,y-s*.2],[x+s*.65,y-s*.13],[x+s*.62,y+s*.15],[x+s*.37,y+s*.23]],s*.1,color);}
  function plant(c,x,y,s,grown=true){rect(c,x-s*.43,y,s*.86,s*.52,7,'#bc865a');ellipse(c,x,y,s*.43,s*.1,'#885d3e');if(grown){line(c,[[x,y],[x,y-s*.75]],s*.06,'#4f9963');leaf(c,x-s*.2,y-s*.38,s*.46,-.8);leaf(c,x+s*.2,y-s*.55,s*.46,.8);leaf(c,x,y-s*.86,s*.42,.15,'#86ba73');}else ellipse(c,x,y-s*.02,s*.13,s*.07,'#dba964');}
  function drum(c,x,y,s){rect(c,x-s*.5,y-s*.2,s,s*.72,8,'#d99272');for(let i=0;i<4;i++)line(c,[[x-s*.4+i*s*.26,y-s*.2],[x-s*.3+i*s*.26,y+s*.48]],3,'#f5d6a6');ellipse(c,x,y-s*.22,s*.52,s*.17,'#fff0bd');line(c,[[x-s*.52,y+s*.47],[x+s*.5,y+s*.47]],s*.07,'#75a292');}
  function book(c,x,y,s){c.fillStyle='#fef3d0';c.strokeStyle='#b58b52';c.lineWidth=3;c.beginPath();c.moveTo(x,y-s*.38);c.quadraticCurveTo(x-s*.35,y-s*.6,x-s*.63,y-s*.37);c.lineTo(x-s*.63,y+s*.38);c.quadraticCurveTo(x-s*.3,y+s*.2,x,y+s*.45);c.quadraticCurveTo(x+s*.3,y+s*.2,x+s*.63,y+s*.38);c.lineTo(x+s*.63,y-s*.37);c.quadraticCurveTo(x+s*.3,y-s*.6,x,y-s*.38);c.fill();c.stroke();line(c,[[x,y-s*.38],[x,y+s*.4]],2,'#ddc493');leaf(c,x-s*.3,y,s*.35,.25);star(c,x+s*.3,y,s*.18,0,'#dfae5c');}
  function concept(c,word,x,y,s){
    c.save();
    if(['leaf','one','hello','help','together'].includes(word)){leaf(c,x,y,s*.65,-.4);if(word==='together'||word==='help')leaf(c,x+s*.5,y+s*.1,s*.5,.5,'#edb665');}
    else if(['two','more'].includes(word)){cup(c,x-(word==='two'?s*.32:0),y,s*.55);if(word==='two')cup(c,x+s*.38,y,s*.55,'#e8b570');if(word==='more'){for(let i=0;i<3;i++)ellipse(c,x-10+i*12,y-s*.48-i*4,3,5,'#74b5cb');}}
    else if(word==='wet'){plant(c,x,y+s*.18,s*.8,false);ellipse(c,x,y+s*.18,s*.34,s*.075,'#634d39');for(let i=0;i<4;i++)ellipse(c,x-18+i*12,y-s*.37+(i%2)*9,3.5,6,'#73b3c8');}
    else if(['open','in','out'].includes(word)){basket(c,x,y+s*.1,s*.8);ball(c,x+(word==='out'?s*.65:0),y-s*.19,s*.22);}
    else if(['roll','big','look','found'].includes(word)){ball(c,x,y,s*.4);if(word==='big')ball(c,x+s*.7,y+s*.16,s*.2,'#8ab6ba');}
    else if(word==='round'){ellipse(c,x,y,s*.42,s*.4,'#91b6b0');ellipse(c,x-s*.1,y-s*.14,s*.15,s*.09,'#d8e4c4');}
    else if(['square','on','blue','rest'].includes(word)){rect(c,x-s*.43,y-s*.43,s*.86,s*.86,7,'#76b3c1');line(c,[[x-s*.28,y-s*.31],[x+s*.28,y-s*.31],[x+s*.28,y+s*.3],[x-s*.28,y+s*.3],[x-s*.28,y-s*.31]],2,'#d8edda');if(word==='on')ball(c,x,y-s*.1,s*.22);}
    else if(['under','rain'].includes(word)){line(c,[[x-s*.5,y+s*.4],[x-s*.5,y-s*.2],[x,y-s*.6],[x+s*.5,y-s*.2],[x+s*.5,y+s*.4]],s*.1,'#bba16c');if(word==='under')leaf(c,x,y+s*.12,s*.35);else for(let i=0;i<4;i++)line(c,[[x-s*.6+i*s*.4,y-s*.8],[x-s*.65+i*s*.4,y-s*.65]],3,'#80b5c7');}
    else if(['seed','later','grow'].includes(word))plant(c,x,y+s*.2,s*.75,word!=='seed');
    else if(word==='wind'){for(let i=0;i<3;i++)line(c,[[x-s*.6,y-s*.3+i*s*.25],[x+s*.35,y-s*.3+i*s*.25]],4,'#9cc4b5');leaf(c,x+s*.3,y,s*.4,.8);}
    else if(['your turn','stop','drum','all done'].includes(word))drum(c,x,y,s*.8);
    else if(['book','first','then','the end','story','bye'].includes(word))book(c,x,y,s*.8);
    else leaf(c,x,y,s*.7);
    c.restore();
  }
  function emit(x,y,n,colors,speed,lifetime){if(reduced())n=Math.min(n,8);for(let i=0;i<n;i++){const a=Math.random()*TAU,v=(.2+Math.random()*.8)*speed;particles.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-30,t:0,life:lifetime*(.6+Math.random()*.5),size:3+Math.random()*7,color:Array.isArray(colors)?colors[i%colors.length]:colors,spin:Math.random()*TAU,kind:i%3});}}
  function drawBackground(){
    if(images.garden)ctx.drawImage(images.garden,0,0,W,H);else{ctx.fillStyle='#e4efda';ctx.fillRect(0,0,W,H);}
    const wash=ctx.createLinearGradient(0,0,0,H);wash.addColorStop(0,'#f9f7de42');wash.addColorStop(.64,'#f2f5df14');wash.addColorStop(1,'#dfedd500');ctx.fillStyle=wash;ctx.fillRect(0,0,W,H);
    if(state==='home'||state==='loading'){const g=ctx.createLinearGradient(0,0,850,0);g.addColorStop(0,'#f9f6dfec');g.addColorStop(.6,'#f8f5dfe0');g.addColorStop(1,'#f8f5df00');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);}
  }
  function drawHome(){
    const bob=reduced()?0:Math.sin(clock*1.7)*7;
    ellipse(ctx,945,609,225,33,'#547f4320');
    orb(ctx,'egg',1031,339+bob*.6,119,-.16+Math.sin(clock*.5)*.04,1);
    dino(ctx,'pip',868,616+bob,410,0,clock*1.4);
    dino(ctx,'nori',1099,638-bob*.35,240,0,clock*1.7+2);
    leaf(ctx,759,217+Math.sin(clock)*6,36,-.8,'#9aba6c');leaf(ctx,1163,183+bob,28,.8,'#7faf76');
    star(ctx,1143,420,15,clock*.2,'#f7cf76');star(ctx,723,401,10,-clock*.2,'#fff4be');
    ellipse(ctx,731,278,4,4,'#eab367');ellipse(ctx,1180,296,6,6,'#eab367');
  }
  function drawPlay(){
    if(!round||!level)return;
    const pulse=Math.exp(-(clock-hitTime)*12)*Math.sin((clock-hitTime)*25);
    const miss=Math.exp(-(clock-missTime)*12)*Math.sin((clock-missTime)*45);
    const won=pendingWin?Math.min(1,(clock-winTime)/1.0):0;
    ctx.save();ctx.translate(reduced()?0:miss*4,0);
    const halo=ctx.createRadialGradient(CX,CY,100,CX,CY,230);halo.addColorStop(0,'#fff9dc99');halo.addColorStop(.8,'#f7f8d533');halo.addColorStop(1,'#f7f8d500');ctx.fillStyle=halo;ctx.fillRect(CX-235,CY-235,470,470);
    // Progress and streak accents sit outside the collision surface.
    const remaining=round.hitsRequired-round.hitCount;
    const excitement=Math.max(0,1-(clock-streakTime)/1.1);
    const opening=Math.max(0,1-(clock-levelStarted)/1.3);
    if(remaining<=3||excitement>0||opening>0){
      ctx.globalAlpha=remaining<=3?.38:Math.max(excitement,opening)*.32;
      ellipse(ctx,CX,CY,R+28,R+28,remaining<=3?'#ffdf8d':'#c7f0d0');ctx.globalAlpha=1;
    }
    if(round.hitCount){ctx.strokeStyle=remaining<=3?'#e9ba50':'#80b984';ctx.lineWidth=5;ctx.lineCap='round';ctx.beginPath();ctx.arc(CX,CY,R+38,-Math.PI/2,-Math.PI/2+TAU*round.hitCount/round.hitsRequired);ctx.stroke();}
    if(!reduced())for(let i=0;i<5;i++){
      const a=clock*.25+i*TAU/5,rr=R+57+Math.sin(clock*1.8+i)*8;
      ellipse(ctx,CX+Math.cos(a)*rr,CY+Math.sin(a)*rr,2.6,2.6,i%2?'#e8ba5d':'#ffffd2');
    }
    ellipse(ctx,CX,CY+R+33,110,15,'#77906c12');
    ctx.strokeStyle='#aacba45a';ctx.lineWidth=2;ctx.setLineDash([3,10]);ctx.beginPath();ctx.arc(CX,CY,R+38,0,TAU);ctx.stroke();ctx.setLineDash([]);
    const squash=reduced()?1:1+pulse*.11+Math.sin(won*Math.PI)*.08;
    const rot=round.rotation;
    ctx.globalAlpha=1-won*.45;orb(ctx,level.target,CX,CY,R,rot,squash);ctx.globalAlpha=1;
    // Coral padded bumpers are the actual forbidden sectors, drawn at collision angles.
    ctx.save();ctx.translate(CX,CY);ctx.rotate(rot);
    round.blocked.forEach(b=>{ctx.strokeStyle='#c66656';ctx.lineWidth=26;ctx.lineCap='butt';ctx.beginPath();ctx.arc(0,0,R+2,b.angle-b.width/2,b.angle+b.width/2);ctx.stroke();ctx.strokeStyle='#ef9e88';ctx.lineWidth=18;ctx.beginPath();ctx.arc(0,0,R,b.angle-b.width/2,b.angle+b.width/2);ctx.stroke();const x=Math.cos(b.angle)*(R+1),y=Math.sin(b.angle)*(R+1);ctx.save();ctx.translate(x,y);ctx.rotate(b.angle);line(ctx,[[-4,-4],[4,4]],2.4,'#fff3d5');line(ctx,[[4,-4],[-4,4]],2.4,'#fff3d5');ctx.restore();});
    round.hits.forEach((a,i)=>{const rr=R+15;line(ctx,[[Math.cos(a)*(R-2),Math.sin(a)*(R-2)],[Math.cos(a)*(R+24),Math.sin(a)*(R+24)]],4,'#467f5c');leaf(ctx,Math.cos(a)*rr,Math.sin(a)*rr,29,a+Math.PI/2,i%2?'#6aa36c':'#a3c77a');});ctx.restore();
    if(!pendingWin){
      // A calm dotted launch line. It does not aim or auto-correct a shot.
      for(let i=0;i<5;i++)ellipse(ctx,CX,CY+R+47+i*21,2.6,2.6,'#8ab08560');
      ellipse(ctx,CX,LAUNCH_Y+12,41,10,'#749a5425');
      if(round.flight){const y=LAUNCH_Y-(LAUNCH_Y-(CY+R))*round.flight.progress;const glow=ctx.createRadialGradient(CX,y,2,CX,y,28);glow.addColorStop(0,'#ffefaeaa');glow.addColorStop(1,'#ffefae00');ctx.fillStyle=glow;ctx.fillRect(CX-28,y-28,56,56);if(!reduced())for(let j=5;j>0;j--){leaf(ctx,CX,y+j*10,20,0,`rgba(153,194,107,${.055*(6-j)})`);star(ctx,CX+(j%2?9:-9),y+j*9,3,clock*4,'#ffe3a5');}leaf(ctx,CX,y,32,0,'#8fbf69');}
      else leaf(ctx,CX,LAUNCH_Y-3+(reduced()?0:Math.sin(clock*3)*2),34,0,'#83b56d');
    }
    ctx.restore();
    const happy=clock-cheerTime<1.1||pendingWin;
    const hop=reduced()?0:happy?-Math.abs(Math.sin((clock-cheerTime)*8))*22:Math.sin(clock*1.8)*3;
    ellipse(ctx,218,636,85,13,'#4369381f');dino(ctx,level.character,215,640+hop,225,happy,clock*1.7);
    // Every focus label also receives a concrete pictured cue near the dinosaur.
    const conceptY=$('streakBadge').hidden?461:545;
    ellipse(ctx,1072,conceptY+26,67,17,'#547a4b13');concept(ctx,level.word,1071,conceptY,86);
    if(round.assistanceRemaining>0){ctx.fillStyle='#6b8d66';ctx.font='13px Trebuchet MS';ctx.textAlign='center';ctx.fillText('A little more time',CX,CY-R-51);}
  }
  function drawEffects(dt){
    for(let i=particles.length-1;i>=0;i--){const p=particles[i];p.t+=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=100*dt;p.vx*=Math.pow(.8,dt);if(p.t>p.life){particles.splice(i,1);continue;}ctx.globalAlpha=Math.max(0,1-p.t/p.life);if(p.kind===0)star(ctx,p.x,p.y,p.size,p.spin+p.t*3,p.color);else if(p.kind===1)ellipse(ctx,p.x,p.y,p.size*.55,p.size*.55,p.color);else leaf(ctx,p.x,p.y,p.size*1.4,p.spin+p.t*2,p.color);}
    ctx.globalAlpha=1;
    for(let i=rings.length-1;i>=0;i--){const r=rings[i];r.t+=dt;if(r.t>r.max){rings.splice(i,1);continue;}ctx.globalAlpha=(1-r.t/r.max)*.75;ctx.strokeStyle=r.color;ctx.lineWidth=4*(1-r.t/r.max)+1;ctx.beginPath();ctx.arc(r.x,r.y,12+r.t*125,0,TAU);ctx.stroke();}ctx.globalAlpha=1;
    for(let i=popups.length-1;i>=0;i--){const p=popups[i];p.t+=dt;if(p.t>1){popups.splice(i,1);continue;}ctx.globalAlpha=1-p.t;ctx.font='bold 23px Trebuchet MS';ctx.textAlign='center';ctx.fillStyle=p.color;ctx.fillText(p.text,p.x,p.y-p.t*55);}ctx.globalAlpha=1;
  }
  function drawStory(){
    const c=sc,w=960,h=340,pg=content.chapters[storyChapter].story.pages[page],t=Math.min(1,(clock-storyStarted)*.9),ease=1-Math.pow(1-t,3);
    c.clearRect(0,0,w,h);const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'#e4efdc');g.addColorStop(1,'#f5edce');c.fillStyle=g;c.fillRect(0,0,w,h);
    ellipse(c,480,322,570,65,'#c5d7a5');ellipse(c,480,302,350,24,'#b5cb952f');
    // The illustration changes with each page so the words have an observable referent.
    if(pg.scene==='picnic'){
      if(page>0)rect(c,350,255,260*ease,48,10,'#dba08b');
      dino(c,'pip',294,305,230,page===2,clock);if(page>0)dino(c,'nori',681,305,210,page===2,clock+1);
      leaf(c,page===0?455:423,220-(page===2?Math.sin(clock*3)*4:0),63,-.4);if(page===2)leaf(c,589,225,54,.35);
    } else if(pg.scene==='ball'){
      dino(c,'pip',260,306,225,page===2,clock);dino(c,'nori',745,308,190,page===2,clock+1);
      basket(c,520,238,125);
      const bx=page===0?520+ease*130:page===1?650-ease*130:520;
      ball(c,bx,page===2?205:page===0?205+ease*67:273-ease*68,37);
      if(page===2)rect(c,454,235,132,42,9,'#c3925f');
    } else if(pg.scene==='rest'){
      rect(c,360,257,250,55,8,'#8cbcc3');
      if(page>0){line(c,[[368,283],[368,115],[500,55],[632,115],[632,282]],12,'#b49767');line(c,[[341,122],[500,46],[654,122]],20,'#a9b77e');}
      dino(c,'pip',491,286,210,0,clock);dino(c,'roo',780,307,190,page===0,clock);
      if(page===2)rect(c,436,244,116,40,12,'#76a9c3');
    } else if(pg.scene==='seed'){
      dino(c,'roo',257,305,200,page===2,clock);dino(c,'pip',741,307,225,page===2,clock);
      plant(c,491,253,126,page===2);
      if(page===1){cup(c,578,155,70,'#7faeb4');for(let j=0;j<6;j++){const dy=reduced()?j*14:((clock*80+j*17)%90);ellipse(c,528-j*4,164+dy,4,7,'#78b9ca');}}
      if(page===2){c.font='bold 20px Trebuchet MS';c.fillStyle='#648468';c.textAlign='center';c.fillText('Later…',485,57);}
    } else if(pg.scene==='turn'){
      dino(c,'nori',272,303,215,page===0,clock);dino(c,'pip',700,309,230,page===1,clock+1);drum(c,page===0?363:page===1?602:480,244,93);
      if(page<2){c.font='33px Trebuchet MS';c.fillStyle='#cb9b5a';c.fillText('♪',455,110+Math.sin(clock*3)*7);c.fillText('♫',523,150+Math.cos(clock*3)*7);}
    } else {
      dino(c,'pip',235,308,214,page===2,clock);dino(c,'nori',726,309,196,page===2,clock+1);dino(c,'roo',535,188,155,0,clock);
      book(c,480,263,170);
      if(page===1){leaf(c,402,237,43,-.3);plant(c,528,243,44,true);drum(c,570,247,34);}
      if(page===2){for(let i=0;i<5;i++)star(c,355+i*65,60+(i%2)*15,9,clock*.2,'#dab369');}
    }
  }
  // One owner polls a controller in each scene. Read edge transitions, so a
  // held A that opened a level cannot spend the first leaf in that level.
  let heldPad = {}, gardenFrame = 0, awaitNeutral = false;
  function pollControls(){
    if(state==='loading'||lifecyclePaused)return;
    let pads=[];
    try {pads=window.DinoController?.pads() ?? navigator.getGamepads?.() ?? [];} catch {return;}
    const live=Array.from(pads).filter(p=>p && p.connected!==false);
    if(!live.length || document.hidden){heldPad={};awaitNeutral=false;return;}
    const key=n=>live.some(p=>p.buttons?.[n]?.pressed || p.buttons?.[n]?.value>.5);
    const axis=(n,dir)=>live.some(p=>dir*(window.DinoController?.calibrateAxis(p.axes?.[n]||0)??0)>.5);
    const next={go:key(0)||key(7),back:key(1),menu:key(9),l:key(14)||axis(0,-1),r:key(15)||axis(0,1),up:key(12)||axis(1,-1),down:key(13)||axis(1,1)};
    const old=heldPad;heldPad=next;
    if(awaitNeutral){awaitNeutral=Object.values(next).some(Boolean);return;}
    const pressed=k=>next[k]&&!old[k];
    if(state==='play'){
      if(pressed('menu')||pressed('back'))pause();
      else if(pressed('go'))fire();
      return;
    }
    if(pressed('back')||pressed('menu')&&state==='pause'){handleBack();return;}
    const menu=panels.map($).find(el=>!el.hidden) || $('home');
    const items=[...menu.querySelectorAll('button,select,input')].filter(el=>!el.disabled&&el.getClientRects().length);
    if(!items.length)return;
    const focus=document.activeElement;
    const i=items.indexOf(focus);
    const dx=Number(pressed('r'))-Number(pressed('l'));
    const dy=Number(pressed('down'))-Number(pressed('up'));
    if(focus?.tagName==='SELECT' && i>=0&&(dx||pressed('go'))){
      focus.selectedIndex=(focus.selectedIndex+(dx||1)+focus.options.length)%focus.options.length;
      focus.dispatchEvent(new Event('change',{bubbles:true}));return;
    }
    if(dx||dy){
      const el=items[i<0?0:(i+(dy||dx)+items.length)%items.length];
      el.focus(); el.scrollIntoView({block:'nearest'});sound.click();
    }else if(pressed('go'))(items[i]||items[0]).click();
  }

  // Keep device preferences out of the child's story progress. Arrows,
  // Enter and Space always work, even if someone configures a duplicate.
  const keys={KeyA:'ArrowLeft',KeyD:'ArrowRight',KeyF:'Space'};
  const binding=$('bindingSelect');
  function loadBindings(){
    try {if(localStorage.getItem('dino-bindings')==='letters')binding.value='letters';}catch{}
  }
  loadBindings();
  binding.addEventListener('change',()=>{try{localStorage.setItem('dino-bindings',binding.value);}catch{}});
  window.DinoBindings=code=>binding.value==='letters'&&keys[code]||code;
  const volume=$('effectVolume');
  try {volume.value=localStorage.getItem('dino-volume')||'65';}catch{}
  sound.setVolume(Number(volume.value)/100);
  volume.addEventListener('change',()=>{
    sound.setVolume(Number(volume.value)/100);
    try{localStorage.setItem('dino-volume',volume.value);}catch{}
    sound.click();
  });

  function frame(now){
    if(state==='picnic')return;
    pollControls();
    if(state==='picnic')return;
    // A queued Android animation frame can predate a resume/wake timestamp.
    let dt=lastTime?Math.max(0,Math.min((now-lastTime)/1000,.05)):0;lastTime=now;
    const active=!lifecyclePaused&&(state==='play'||state==='home'||state==='story'||state==='win'||state==='goodbye');
    if(active)clock+=dt;
    if(active&&state==='play'&&round){if(!pendingWin){for(const e of round.update(dt)){if(e.type==='hit')onHit(e);else if(e.type==='miss')onMiss(e);else if(e.type==='win')onWin();}}else if(!party.getState().active&&clock-winTime>.4)showWin();}
    if(active&&state==='play')party.update(dt);
    partyCanvas.hidden=state!=='play'||!party.getState().active;
    if(!partyCanvas.hidden)party.draw();
    drawBackground();if(state==='home'||state==='loading'||!level)drawHome();else drawPlay();
    drawEffects(active?dt:0);
    if(state==='story')drawStory();
    if(clock>feedbackUntil)$('feedback').classList.remove('show');
    gardenFrame=requestAnimationFrame(frame);
  }
  function loadImage(name){return new Promise(resolve=>{const im=new Image();im.onload=()=>{images[name]=im;resolve();};im.onerror=()=>{console.error('Missing game art: '+name);resolve();};im.src='assets/'+name+'.png';});}
  Promise.all(['garden','dinosaurs','orbs','trex-party','reward-dinosaurs','picnic-dinosaurs'].map(loadImage)).then(()=>{$('loading').hidden=true;applySettings();enterHome();gardenFrame=requestAnimationFrame(frame);});
  // All strings generated by the UI can be exported by the authoring tools.
  window.DINO_NARRATION_STRINGS=narration;
  if(new URLSearchParams(location.search).has('test'))window.__DINO_TEST={
    startLevel,openStory,fire,pause,resume,enterHome,
    getState:()=>({state,level:level?.id,hitCount:round?.hitCount,total:round?.hitsRequired,rotation:round?.rotation,hits:round?.hits.slice(),blocked:round?.blocked,flight:round?.flight&&{...round.flight},done:round?.done,misses:round?.misses,arrival:round?.projectedArrivalAngle,safe:round?!Core.isBlocked(round.projectedArrivalAngle,round.hits,round.blocked):false,speed:round?.effectiveSpeed,completed:progress.completed.slice(),settings:{...progress.settings},page,storyChapter,saved:saveAvailable,images:Object.keys(images),party:party.getState(),streak,bestStreak,nearWinPlayed,lifecyclePaused,stampCount:progress.completed.length}),
    round:()=>round,progress:()=>JSON.parse(JSON.stringify(progress)),sound
  };
})();
