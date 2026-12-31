'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const Party=require('../game/celebration.js');
const sheet={width:1254,height:1254,complete:true};
const canvas=()=>({getContext:()=>({clearRect(){}})});
test('a complete eight-win bag, no adjacent repeat at a bag boundary',()=>{
 const p=new Party(canvas(),{getImage:()=>sheet,getRewardImage:()=>sheet,getFriends:()=>sheet});
 let last;
 for(let run=0;run<24;run++){
  const seen=new Set();
  for(let win=0;win<8;win++){
   const r=p.start();
   assert.notEqual(r.species,last);
   assert.ok(r.speciesCue.endsWith('!'));
   assert.equal(r.audioId,'reward.species.'+r.species);
   seen.add(r.species);last=r.species;p.clear();
  }
  assert.deepEqual(seen,new Set(Party.species.map(d=>d.id)));
 }
});
test('missing friend sheet still supports each legacy reward',()=>{
 const p=new Party(canvas(),{getImage:()=>sheet,getRewardImage:()=>sheet});
 assert.equal(new Set(Array.from({length:4},()=>p.start().species)).size,4);
 const single=new Party(canvas(),{getImage:()=>sheet});
 assert.equal(single.start().species,'trex');
 assert.equal(single.start().species,'trex');
});
test('procedural sounds obey mute, distinct timing and rate limits',()=>{
 require('../game/sound.js');
 const s=new global.DinoSound(),calls=[];
 for(const name of ['tone','swish']) s[name]=(...args)=>calls.push([name,...args]);
 for(const name of ['dino','toss','munch','parade'])s[name]();
 assert.equal(calls.length,0);
 s.context={currentTime:0,state:'running'}; s.master={};
 for(const name of ['dino','toss','munch','parade']){
  const n=calls.length; s[name](3);const played=calls.length;
  assert.ok(played>n);s[name](3);assert.equal(calls.length,played);
 }
 s.muted=true;s.context.currentTime=1;
 const n=calls.length;s.dino(5);assert.equal(calls.length,n);
});
