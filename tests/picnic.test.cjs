'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {Round,WAVES,narration} = require('../game/picnic.js');

test('four picnics introduce all eight dinosaurs, four fruits and a total of 36 friends', () => {
  const species = new Set();
  const counts = WAVES.map((wave,i) => {
    const r = new Round(i);
    for (const f of r.friends) species.add(f.species);
    assert.equal(narration['picnic.'+i+'.prompt'],wave.prompt);
    for(let fed=0;fed<=r.count;fed++) assert.ok(narration['picnic.'+i+'.fed.'+fed]);
    return r.count;
  });
  assert.equal(species.size,8);
  assert.equal(new Set(WAVES.map(w=>w.fruit)).size,4);
  assert.deepEqual(counts,[6,8,10,12]);
  assert.equal(narration['picnic.endCount'],counts.reduce((n,k)=>n+k,0)+' happy dinosaurs');
});

test('touching a friend in the high row bypasses the row below, with a moving target', () => {
  const r = new Round(1);
  const f = r.friends[2];
  const start = f.x;
  assert.ok(r.feed(f.x,f.y));
  assert.equal(r.shots[0].friend,f);
  assert.equal(f.state,'waiting');
  assert.equal(r.fed,0);
  const got=[];
  for(let t=0;t<60;t++) got.push(...r.tick(1/60));
  assert.notEqual(f.x,start);
  assert.equal(got.length,1);
  assert.equal(got[0].friend,f);
  assert.equal(f.state,'fed');
});

test('rapid taps reserve at most one fruit per friend and count every arrival once', () => {
  for(let index=0;index<WAVES.length;index++){
    const r=new Round(index);
    for(let n=0;n<r.count;n++) assert.ok(r.feed(0,0));
    assert.equal(r.feed(0,0),false);
    assert.equal(r.shots.length,r.count);
    assert.equal(new Set(r.shots.map(s=>s.friend.id)).size,r.count);
    const eaten=[];
    for(let t=0;t<120;t++) eaten.push(...r.tick(1/60));
    assert.equal(eaten.length,r.count);
    assert.equal(r.shots.length,0);
    assert.ok(r.done);
    assert.equal(r.feed(),false);
    assert.ok(r.friends.every(f=>f.state==='fed'));
  }
});

test('every formation turns and steps down, stays in reach and waits indefinitely', () => {
  for(const motion of [false,true]) for(let i=0;i<WAVES.length;i++){
    const r=new Round(i,motion);
    let turns=0;
    for(let t=0;t<60*35;t++){
      const before=r.sign;
      r.tick(1/35,t%150<75?1:-1);
      if(before!==r.sign)turns++;
      assert.ok(r.cart>=100 && r.cart<=1180);
      for (const f of r.friends) {
        assert.ok(f.x>=120 && f.x<=1160);
        assert.ok(f.y>175 && f.y<465);
      }
    }
    assert.ok(turns>=4);
    assert.equal(r.descent,84);
    assert.equal(r.fed,0);
    assert.ok(r.feed());
  }
});

// Lightweight integration harness. It exercises actual browser-mode event
// handlers and frame timing without launching browsers or emulating hardware.
// Canvas draws are stubs. Pixel, device and sound QA must be performed separately.
function harness(android=false){
  const scene = fs.readFileSync(require.resolve('../game/picnic.js'),'utf8');
  const elements = {};
  const gfx = new Proxy({}, {get(o,k){
    if(k==='createLinearGradient') return ()=>({addColorStop(){}});
    return o[k] || (()=>{});
  }});
  class Element extends EventTarget {
    constructor(tag='') {
      super();
      this.tagName=tag.toUpperCase();
      this.children=[];
      this.hidden=false;
      this.classList={toggle(){}};
    }
    set innerHTML(html){
      for(const m of html.matchAll(/<(\w+)[^>]*\bid="([^"]+)"[^>]*>/g)){
        const el = new Element(m[1]);
        el.id=m[2];
        el.hidden=m[0].includes(' hidden');
        elements[el.id]=el;
      }
    }
    setAttribute(){}
    append(child){this.children.push(child);child.parent=this;}
    get childElementCount(){return this.children.length;}
    get lastChild(){return this.children.at(-1);}
    contains(o){return !!o && o.id?.startsWith('picnic');}
    remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);}
    querySelectorAll(){return Object.values(elements);}
    getContext(){return gfx;}
    getBoundingClientRect(){return {left:83,top:60,width:640,height:360};}
    focus(){doc.activeElement=this;}
    blur(){doc.activeElement=null;}
    click(){this.dispatchEvent(new Event('click'));}
    send(type,props){this.dispatchEvent(Object.assign(new Event(type),props));}
  }
  const game=new Element(),doc=new Element();
  doc.body={classList:{contains:key=>android&&key==='android-app'}};
  doc.getElementById=()=>game;
  doc.createElement=tag=>new Element(tag);
  let next, stamp=0, inGarden=false;
  const pad={axes:[0,0],buttons:Array.from({length:17},()=>({pressed:false}))};
  const win=Object.assign(new Element(),{
    DinoController:{pads:()=>[pad],refresh(){},calibrateAxis:x=>x},
    DinoBindings:code=>({KeyJ:'ArrowLeft',KeyL:'ArrowRight',KeyF:'Space'})[code],
    requestAnimationFrame(cb){next=cb;return 1;},
    cancelAnimationFrame(){next=null;}
  });
  vm.runInNewContext(scene,{window:win,document:doc,Path2D:class {}});
  const api=win.DinoPicnic;
  const sound=[];
  const start=()=>api.start({images:{friends:{width:1254,height:1254}},onHome:()=>{inGarden=true;},
    sound:{toss(){sound.push('toss');},munch(){sound.push('munch');},parade(){sound.push('dance');}}});
  function step(n=1){for(let i=0; i<n; i++) {stamp+=1000/30;next?.(stamp);}}
  function touch(type,id,{x,y}){
    elements.picnicField.send('pointer'+type,{pointerType:'touch',pointerId:id,clientX:83+x/2,clientY:60+y/2});
  }
  return {api,start,step,pad,elements,game,doc,sound,touch,home:()=>inGarden};
}

test('second finger on a scaled canvas stays in control as the first lifts, pause clears holds',()=>{
  const h=harness();
  h.start();
  const friends=h.api.snapshot().friends;
  h.touch('down',7,friends[0]);
  h.touch('down',9,friends[2]);
  h.touch('up',7,friends[0]);
  h.step(20);
  const state=h.api.snapshot();
  assert.equal(state.friends[0].state,'fed');
  assert.equal(state.friends[2].state,'fed');
  assert.equal(state.cart,friends[2].x);
  assert.equal(state.shots,1);
  h.api.pause();
  assert.equal(h.api.isPaused(),true);
  const frozen=h.api.snapshot();
  h.step(60);
  assert.deepEqual(h.api.snapshot(),frozen);
  h.api.back();
  h.step(60);
  assert.equal(h.api.snapshot().fed,3);
  h.api.pause();
  h.elements.picnicRestart.click();
  assert.equal(h.api.snapshot().fed,0);
  h.api.pause();
  h.elements.picnicHome.click();
  assert.ok(h.home());
  assert.equal(h.api.isActive(),false);
  assert.equal(h.game.children.length,0);
});

test('a held pad button cannot play on entry or skip reward, menu focus returns home',()=>{
  const h=harness(),a=h.pad.buttons[0];
  a.pressed=true;
  h.start();
  h.step(40);
  assert.equal(h.api.snapshot().fed,0);
  a.pressed=false;h.step();
  a.pressed=true;h.step(180);
  assert.equal(h.api.snapshot().phase,'reward');
  assert.equal(h.api.snapshot().fed,6);
  assert.equal(h.api.snapshot().wave,1);
  a.pressed=false;h.step();
  a.pressed=true;h.step(60);
  assert.equal(h.api.snapshot().wave,2);
  assert.equal(h.api.snapshot().fed,0);
  a.pressed=false;h.step();
  h.pad.buttons[9].pressed=true;h.step();
  h.pad.buttons[9].pressed=false;h.step();
  assert.equal(h.api.snapshot().phase,'pause');
  h.pad.buttons[12].pressed=true;h.step();
  h.pad.buttons[12].pressed=false;h.step();
  assert.equal(h.doc.activeElement.id,'picnicHome');
  a.pressed=true;h.step();
  assert.ok(h.home());
});

test('keyboard and one-finger feeding can finish all waves without changing garden state',()=>{
  const h=harness();
  h.start();
  for(let i=0;i<4;i++){
    if(i===0) {
      h.doc.send('keydown',{code:'ArrowLeft'});
      h.step(20);
      assert.ok(h.api.snapshot().cart<640);
      h.doc.send('keyup',{code:'ArrowLeft'});
      h.doc.send('keydown',{code:'Space'});
    } else h.touch('down',i,{x:645,y:520});
    h.step(320);
    assert.equal(h.api.snapshot().phase,'reward');
    assert.equal(h.api.snapshot().fed,WAVES[i].cols*2);
    assert.ok(h.elements.picnicRestart.hidden);
    h.doc.send('keyup',{code:'Space'});
    h.elements.picnicResume.click();
  }
  assert.equal(h.api.snapshot().wave,1);
  assert.equal(h.sound.filter(x=>x==='toss').length,36);
  assert.equal(h.sound.filter(x=>x==='munch').length,36);
  assert.equal(h.sound.filter(x=>x==='dance').length,4);
});

test('overlay minimizes and restores, remapped keys and the accessible Feed control work',()=>{
  const h=harness();
  h.start();
  h.api.setTouchVisible(false);
  assert.ok(h.elements.picnicFeed.hidden);
  h.api.setTouchVisible(true);
  assert.equal(h.elements.picnicFeed.hidden,false);
  h.elements.picnicFeed.send('click',{detail:0});
  h.step(35);
  assert.equal(h.api.snapshot().fed,1);
  h.doc.send('keydown',{code:'KeyL'});
  assert.match(h.elements.picnicHint.textContent,/F to feed/);
  h.step(10);
  h.doc.send('keyup',{code:'KeyL'});
  assert.ok(h.api.snapshot().cart>640);
  h.doc.send('keydown',{code:'KeyF'});
  h.doc.send('keyup',{code:'KeyF'});
  h.step(35);
  assert.equal(h.api.snapshot().fed,2);
  h.doc.send('keydown',{code:'KeyP'});
  assert.ok(h.api.isPaused());
  h.api.back();
  assert.equal(h.api.isPaused(),false);
});

test('Android manual Show survives pad use and restoring touch while paused works',()=>{
  const h=harness(true);
  h.start();
  h.step();
  h.api.setTouchVisible(false);
  h.pad.axes[0]=1;h.step();
  assert.ok(h.elements.picnicFeed.hidden);
  h.api.setTouchVisible(true);
  h.step(4);
  assert.equal(h.elements.picnicFeed.hidden,false);
  h.api.setTouchVisible(false);
  h.api.pause();
  h.api.setTouchVisible(true);
  assert.ok(h.elements.picnicFeed.hidden);
  h.api.back();
  assert.equal(h.elements.picnicFeed.hidden,false);
});
