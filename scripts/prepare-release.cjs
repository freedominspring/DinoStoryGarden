'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),cp=require('node:child_process');
const root=path.resolve(__dirname,'..');
function git(args,options={}){return cp.execFileSync('git',args,{cwd:root,maxBuffer:64*1024*1024,...options});}
const requested=process.argv[2]||'HEAD';
const commit=git(['rev-parse','--verify',requested+'^{commit}'],{encoding:'utf8'}).trim();
const version=JSON.parse(git(['show',commit+':release-version.json'],{encoding:'utf8'}));
const stage=path.join(root,'work','release-stage'),source=path.join(stage,'source'),game=path.join(stage,'game');
// Only replace this tool's generated staging tree, never user folders or assets.
if(path.resolve(stage)!==path.join(root,'work','release-stage'))throw Error('Unsafe staging path');
if(fs.existsSync(stage)){
 const resolved=fs.realpathSync(stage);
 if(resolved.toLowerCase()!==stage.toLowerCase()||fs.lstatSync(stage).isSymbolicLink())throw Error('Refusing redirected stage');
 // Preserve past test results and failed builds. This is always a new leaf.
 const previous=stage+'-retained-'+Date.now();
 fs.renameSync(stage,previous);
 console.log('Retained prior generated stage at '+previous);
}
fs.mkdirSync(source,{recursive:true});
const tar=path.join(stage,'source.tar');git(['archive','--format=tar','--output='+tar,commit]);
cp.execFileSync('tar',['-xf',tar,'-C',source],{cwd:root});fs.unlinkSync(tar);
fs.cpSync(path.join(source,'game'),game,{recursive:true});
fs.copyFileSync(path.join(source,'LICENSE'),path.join(game,'LICENSE.txt'));
const models={trex:'Trex.glb',triceratops:'Triceratops.glb',ankylosaurus:'Ankylosaurus.glb'};
const modelData={};for(const [id,file]of Object.entries(models))modelData[id]=fs.readFileSync(path.join(game,'safari/assets/models',file)).toString('base64');
fs.writeFileSync(path.join(game,'safari/assets/model-data.js'),'/* Generated from canonical Gobkit CC0 GLBs. See models/LICENSE-AND-SOURCES.txt. */\nwindow.SAFARI_MODEL_DATA = Object.freeze('+JSON.stringify(modelData)+');\n');
const tracked=git(['ls-tree','-r','--name-only','-z',commit],{encoding:'utf8'}).split('\0').filter(Boolean);
const assets=tracked.filter(p=>(p.startsWith('game/')&&/\.(png|glb|ogg)$/.test(p))||p==='installer/DinoStoryGarden.ico').map(file=>({file,sha256:crypto.createHash('sha256').update(fs.readFileSync(path.join(source,file))).digest('hex')}));
const info={schema:1,game:version.game,version:version.version,androidVersionCode:version.androidVersionCode,sourceCommit:commit,sourceTag:'source-v'+version.version,assets};
fs.writeFileSync(path.join(game,'release-info.json'),JSON.stringify(info,null,2)+'\n');
fs.writeFileSync(path.join(source,'SOURCE_RELEASE.json'),JSON.stringify(info,null,2)+'\n');
fs.writeFileSync(path.join(stage,'stage-info.json'),JSON.stringify({...info,gameDir:game,sourceDir:source},null,2)+'\n');
console.log(JSON.stringify({commit,version:version.version,gameDir:game,sourceDir:source,assets:assets.length}));
