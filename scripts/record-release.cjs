'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),cp=require('node:child_process');
const root=path.resolve(__dirname,'..'),stage=JSON.parse(fs.readFileSync(path.join(root,'work/release-stage/stage-info.json'),'utf8'));
function hash(file){return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');}
const config=JSON.parse(fs.readFileSync(path.join(root,'release-version.json'),'utf8'));
const head=cp.execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
if(head!==stage.sourceCommit)throw Error('Source commit changed after staging; prepare and rebuild again.');
if(cp.spawnSync('git',['diff','--quiet','HEAD','--'],{cwd:root}).status!==0)throw Error('Uncommitted tracked source changes.');
const names=[config.windowsZipFilename,config.androidFilename,config.sourceZipFilename];
const verification=JSON.parse(fs.readFileSync(path.join(root,'work/release-stage/verification.json'),'utf8'));
if(verification.status!=='passed'||verification.sourceCommit!==stage.sourceCommit)throw Error('Final release verification is missing or stale.');
if(!/^\d+\.\d+\.\d+$/.test(stage.version))throw Error('Invalid release version');
const file=path.join(root,'releases',stage.version+'.json');
if(fs.existsSync(file))throw Error('Version already released. Increment version/versionCode before a new release.');
for(const name of names)if(!fs.existsSync(path.join(root,'outputs',name)))throw Error('Missing release: '+name);
for(const name of names)if(!verification.artifacts.some(a=>a.filename===name&&a.sha256===hash(path.join(root,'outputs',name))))throw Error('Artifact changed after final QA: '+name);
if(!process.env.DINO_BACKUP_DIR || !path.isAbsolute(process.env.DINO_BACKUP_DIR))throw Error('Set DINO_BACKUP_DIR to a dedicated absolute backup path.');
const backup=path.resolve(process.env.DINO_BACKUP_DIR);
const approval=JSON.parse(fs.readFileSync(path.join(root,'work/release-stage/acceptance.json'),'utf8'));
if(approval.sourceCommit!==head||approval.state!=='qualified'||!approval.evidence?.length||
 !verification.artifacts.every(a=>approval.sha256?.[a.filename]===a.sha256))throw Error('Missing matching acceptance evidence');
if(!fs.statSync(backup).isDirectory()||new Set(names).size!==3||names.some(n=>path.basename(n)!==n))throw Error('Invalid delivery path');
const staged=names.map(name=>{
 const input=path.join(root,'outputs',name), target=path.join(backup,name), sha256=hash(input);
 const scratch=target+'.'+crypto.randomUUID()+'.partial';
 fs.copyFileSync(input,scratch,fs.constants.COPYFILE_EXCL);
 if(hash(scratch)!==sha256)throw Error('Backup staging SHA-256 mismatch');
 return {name,input,target,sha256,scratch};
});
const artifacts=staged.map(({name,input,target,sha256,scratch})=>{
 // Replace only this game's exact latest filenames. Never enumerate/delete backups.
 fs.renameSync(scratch,target);if(hash(target)!==sha256)throw Error('Backup SHA-256 mismatch: '+name);
 return {filename:name,bytes:fs.statSync(input).size,sha256,backupVerified:true};
});
const record={schema:1,game:stage.game,version:stage.version,androidVersionCode:stage.androidVersionCode,sourceCommit:stage.sourceCommit,sourceTag:stage.sourceTag,releasedOn:new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()),assets:stage.assets,verification,artifacts};
fs.mkdirSync(path.join(root,'releases'),{recursive:true});
fs.writeFileSync(file,JSON.stringify(record,null,2)+'\n');
fs.writeFileSync(path.join(root,'outputs','DinoStoryGarden-latest.json'),JSON.stringify(record,null,2)+'\n');
fs.copyFileSync(path.join(root,'outputs','DinoStoryGarden-latest.json'),path.join(backup,'DinoStoryGarden-latest.json'));
if(hash(path.join(backup,'DinoStoryGarden-latest.json'))!==hash(file))throw Error('Backup release manifest mismatch');
console.log(JSON.stringify({version:stage.version,sourceCommit:stage.sourceCommit,artifacts}));
