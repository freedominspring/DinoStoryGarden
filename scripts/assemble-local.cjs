// Offline preview from an editable checkout or source-only ZIP. No Git,
 // signing properties, installation or writes to the source tree required.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const work=path.join(root,'work');
fs.mkdirSync(work,{recursive:true});
const dest=fs.mkdtempSync(path.join(work,'preview-'));
const source=path.join(root,'game');
fs.cpSync(source,dest,{recursive:true,errorOnExist:true,filter:name=>{
  if(fs.lstatSync(name).isSymbolicLink())throw Error('Refusing link '+name);
  return !name.endsWith('model-data.js');
}});
const model={};
for(const [id,f] of Object.entries({trex:'Trex',triceratops:'Triceratops',ankylosaurus:'Ankylosaurus'})){
 model[id]=fs.readFileSync(path.join(dest,'safari/assets/models',f+'.glb')).toString('base64');
}
fs.writeFileSync(path.join(dest,'safari/assets/model-data.js'),'window.SAFARI_MODEL_DATA=Object.freeze('+JSON.stringify(model)+');\n');
fs.copyFileSync(path.join(root,'LICENSE'),path.join(dest,'LICENSE.txt'));
console.log(path.join(dest,'index.html'));
