// Deterministic release layout. All published paths are relative to the ZIP.
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),cp=require('node:child_process');
const root=path.resolve(__dirname,'..'),out=path.join(root,'outputs'),stage=path.join(root,'work/release-stage');
const info=JSON.parse(fs.readFileSync(path.join(stage,'stage-info.json')));
const config=JSON.parse(fs.readFileSync(path.join(info.sourceDir,'release-version.json')));
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const meta=(b)=>({bytes:b.length,sha256:sha(b)});
const exe=config.windowsSetupFilename,apk=config.androidFilename;
const entries={};
const run=(app,args,options={})=>cp.execFileSync(app,args,{cwd:root,maxBuffer:64*1024*1024,...options});
const seven=process.env.SEVENZIP || path.join(process.env.ProgramFiles||'C:/Program Files','7-Zip/7z.exe');
const file=(...parts)=>fs.readFileSync(path.join(...parts));
const eq=(ok,reason)=>{if(!ok)throw Error(reason)};
const assertName=name=>eq(!/[:\\]|(^|\/)(?:\.{1,2}|\.git|\.gradle|\.env|work|outputs|node_modules|signing\.properties|local\.properties)(\/|$)|\.(jks|pfx|keystore|p12|pem|lnk|sqlite|db)$/i.test(name)&&!name.startsWith('/'),'Unsafe path '+name);
function tree(dir,prefix='',result={}){
 for(const e of fs.readdirSync(dir,{withFileTypes:true})){
  const name=prefix+e.name;assertName(name);
  if(e.isDirectory())tree(path.join(dir,e.name),name+'/',result);
  else {eq(e.isFile(),'Refusing linked item '+name);result[name]=file(dir,e.name);}
 }
 return result;
}
const manifest=files=>Object.fromEntries(Object.entries(files).map(([k,b])=>[k,meta(b)]));
const json=data=>Buffer.from(JSON.stringify(data,null,2)+'\n');
const prefix=fs.mkdtempSync(path.join(stage,'package-'));
function zip(name,files) {
 const target=path.join(prefix,name);
 const dir=fs.mkdtempSync(path.join(prefix,'input-'));
 for(const [key,b] of Object.entries(files)){
  assertName(key); const f=path.join(dir,key); fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,b,{flag:'wx'});
 }
 run(seven,['a','-tzip','-mx=5','-mmt=1',target,'.\\*'],{cwd:dir});
 run(seven,['t',target]);
 const dest=fs.mkdtempSync(path.join(prefix,'check-'));
 run(seven,['x','-y','-o'+dest,'--',target]);
 const check=tree(dest);
 eq(Object.keys(check).length===Object.keys(files).length,'extra ZIP entries');
 for(const [k,b] of Object.entries(files))eq(check[k]?.equals(b),'ZIP failed readback '+k);
 entries[name]=meta(fs.readFileSync(target));
 return target;
}
eq(config.version===info.version,'Source package version mismatch');
const setup=JSON.parse(file(out,exe+'.json').toString().replace(/^\uFEFF/,''));
eq(setup.sourceCommit===info.sourceCommit && setup.sha256.toLowerCase()===sha(file(out,exe)),'Unverified setup identity');
const source=tree(info.sourceDir),runtime=tree(info.gameDir);
const tracked=run('git',['ls-tree','-r','--name-only','-z',info.sourceCommit]).toString().split('\0').filter(Boolean);
eq(Object.keys(source).length===tracked.length+1 && tracked.every(f=>Object.hasOwn(source,f)),'Unexpected source list');
for (const k of ['android/app/build.gradle','installer/DinoStoryGarden.nsi','game/picnic.js','game/assets/picnic-dinosaurs.png','LICENSE','SOURCE_RELEASE.json'])eq(source[k],k);
const unpack=fs.mkdtempSync(path.join(prefix,'installer-'));
run(seven,['x','-y','-o'+unpack,'--',path.join(out,exe)]);
const plugin=path.join(unpack,'$PLUGINSDIR');
const inventory=JSON.parse(file(plugin,'package.json').toString().replace(/^\uFEFF/,''));
eq(inventory.sourceCommit===info.sourceCommit,'Installer provenance mismatch');
for(const group of ['payload','source']){
 const check=tree(path.join(plugin,group));
 eq(Object.keys(check).length===inventory[group].length,'Installer inventory length');
 for(const item of inventory[group]){
  const k=item.path.replace(/\\/g,'/');
  eq(check[k]?.length===item.bytes&&sha(check[k])===item.sha256,'Installer hash '+k);
 }
 if(group==='source')for(const [k,b] of Object.entries(source))eq(check[k]?.equals(b),'Installer source mismatch '+k);
 else for(const [k,b] of Object.entries(runtime)){
  // Setup intentionally rewrites the portable launcher pair to VBS delegates.
  if(!k.endsWith('.cmd'))eq(check['Game/'+k]?.equals(b),'Windows payload mismatch '+k);
 }
}
run(seven,['t',path.join(out,apk)]);
const android=fs.mkdtempSync(path.join(prefix,'android-'));
run(seven,['x','-y','-o'+android,'--',path.join(out,apk),'assets/game/*','-r']);
const packaged=tree(path.join(android,'assets/game'));
const expected=Object.keys(runtime).filter(k=>k.startsWith('assets/')||/^(?:[^/]+\.(js|css|html)|audio-manifest\.json|release-info\.json|ART_NOTES\.md|LICENSE\.txt)$/.test(k));
eq(expected.length===Object.keys(packaged).length,'APK file list changed');
for(const k of expected)eq(runtime[k].equals(packaged[k]),'APK asset mismatch '+k);
const payload={ [exe]:file(out,exe),['Android/'+apk]:file(out,apk),'LICENSE.txt':source.LICENSE,
 'READ ME.txt':Buffer.from('Dino Story Garden '+info.version+'\r\n\r\nChoose Extract all in Windows. Run '+exe+' from the extracted folder. Choose a new empty folder, or select an existing copy to upgrade. Progress lives outside the installation. The installer includes the complete editable Android and Windows source. Source-only extraction is available. For Android, install the APK in Android. See the release page and DEVELOPER.md for rebuilding and verification.\r\n') };
payload['manifest.json']=json({version:info.version,sourceCommit:info.sourceCommit,files:manifest(payload),windows:inventory.payload,source:inventory.source,android:manifest(packaged)});
const paths=[zip(config.windowsZipFilename,payload),zip(config.sourceZipFilename,{...source,'SOURCE-SHA256.json':json(manifest(source))})];
entries[apk]=meta(file(out,apk));entries[exe]=meta(file(out,exe));
for(const p of paths)fs.copyFileSync(p,path.join(out,path.basename(p)));
for(const [k,m] of Object.entries(entries))eq(sha(file(out,k))===m.sha256,'Artifact readback '+k);
fs.writeFileSync(path.join(stage,'packages.json'),json({sourceCommit:info.sourceCommit,entries}));
console.log(JSON.stringify(entries,null,2));
