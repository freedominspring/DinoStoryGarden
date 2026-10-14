'use strict';
// Run once to record the pre-Git release imported as source-v1.0.0.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),file=path.join(root,'releases/1.0.0.json');
if(fs.existsSync(file))throw Error('Baseline already recorded');
const commit=cp.execFileSync('git',['rev-parse','source-v1.0.0^{commit}'],{cwd:root,encoding:'utf8'}).trim();
const files=cp.execFileSync('git',['ls-tree','-r','--name-only','-z',commit],{cwd:root,encoding:'utf8'}).split('\0').filter(p=>p.startsWith('game/')&&/\.(png|glb|ogg)$/.test(p));
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const assets=files.map(file=>({file,sha256:hash(cp.execFileSync('git',['show',commit+':'+file],{cwd:root,maxBuffer:16*1024*1024}))}));
const artifacts=['DinoStoryGarden-Android.apk','DinoStoryGarden.zip'].filter(name=>fs.existsSync(path.join(root,'outputs',name))).map(filename=>({filename,sha256:hash(fs.readFileSync(path.join(root,'outputs',filename))),bytes:fs.statSync(path.join(root,'outputs',filename)).size}));
fs.mkdirSync(path.dirname(file),{recursive:true});
fs.writeFileSync(file,JSON.stringify({schema:1,game:'Dino Story Garden',version:'1.0.0',androidVersionCode:1,sourceCommit:commit,sourceTag:'source-v1.0.0',releasedOn:'2026-10-11',importedOn:'2026-10-14',note:'Imported previously shipped portable Windows game and Android source; no Windows setup existed. No old package/media duplicate is retained in Git.',assets,artifacts},null,2)+'\n');
console.log(JSON.stringify({commit,assets:assets.length,artifacts:artifacts.length}));
