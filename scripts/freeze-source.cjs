'use strict';
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const root=path.resolve(__dirname,'..');
const extensions=new Set(['.js','.cjs','.json','.md','.css','.html','.java','.gradle','.xml','.properties','.txt','.nsi']);
function normalize(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const file=path.join(dir,e.name);if(e.isDirectory()){if(!['build','.gradle','node_modules'].includes(e.name))normalize(file);}else if(extensions.has(path.extname(file))){const old=fs.readFileSync(file,'utf8'),next=old.replace(/\r\n/g,'\n');if(next!==old)fs.writeFileSync(file,next);}}}
for(const directory of ['game','android','installer','scripts','tests'])normalize(path.join(root,directory));
const provenance=JSON.parse(fs.readFileSync(path.join(root,'work/reward-dinosaurs-generation.json'),'utf8'));
delete provenance.generatedSource;
provenance.generatedOn='2026-10-14';
fs.writeFileSync(path.join(root,'game/assets/reward-dinosaurs.provenance.json'),JSON.stringify(provenance,null,2)+'\n');
cp.execFileSync(process.execPath,[path.join(root,'scripts/build-audio-manifest.cjs')],{cwd:root,stdio:'inherit'});
console.log('Canonical text normalized and narration inventory refreshed. Review Git changes before committing.');
