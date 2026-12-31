const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const base = path.resolve(__dirname,'../game');
const content = require(path.join(base, 'content.js'));
const game = fs.readFileSync(path.join(base, 'game.js'), 'utf8');
const html = fs.readFileSync(path.join(base, 'index.html'), 'utf8');
const rewardSpecies = require(path.join(base, 'celebration.js')).species;
const entries = [];
const byId = new Map();
const sourceAudit = [];
function add(id, text, type, context, automatic = false, runtime = false) {
  assert.equal(typeof text, 'string');
  if (byId.has(id)) {
    assert.equal(byId.get(id).text, text, 'Conflicting text for ' + id);
    return byId.get(id);
  }
  const entry = { id, text, type, context, status: 'pending', audio_file: null,
    playback: automatic ? 'existing_narration_hook' : 'inventory_only',
    runtime_id: runtime, aliases: [] };
  entries.push(entry); byId.set(id, entry); return entry;
}
function inventory(id, text, type, context) {
  const match = entries.find(e => e.text === text);
  if (match) {
    if (match.id !== id && !match.aliases.includes(id)) match.aliases.push(id);
    sourceAudit.push({source: context, id: match.id, text});
    return match;
  }
  const e = add(id, text, type, context);
  sourceAudit.push({source: context, id, text});
  return e;
}
for (const level of content.levels) {
  const p = 'level.' + level.id + '.';
  for (const [field,type] of [['title','level_title'],['word','focus_word'],['phrase','level_phrase'],['goal','level_goal']]) {
    add(p+field,level[field],type,'Level '+level.id+'; '+field,field==='phrase',true);
  }
  add(p+'celebration',level.word+'!','celebration','Level '+level.id+' completion heading',false,true);
  add(p+'bridge','Together: '+level.bridge,'parent_bridge','Level '+level.id+' completion parent prompt',false,true);
  add('UI.adventure.'+level.id,'ADVENTURE '+level.id+' OF 36','counter','Level '+level.id+' adventure label',false,true);
}
for (const chapter of content.chapters) {
  const p = 'chapter.'+chapter.id+'.';
  add(p+'name',chapter.name,'chapter_name','HUD and story heading',false,true);
  add(p+'story.title',chapter.story.title,'story_title','Story title and library cover',false,true);
  add(p+'story.locked',chapter.story.title+' locked','accessibility','Disabled library cover aria-label');
  chapter.story.pages.forEach((page,index)=>{
    add(p+'story.page.'+index,page.text,'story_page','Story '+chapter.story.title+'; page '+(index+1),true,true);
  });
}
const fixed = {
  'UI.play.story':'Read our story  →',
  'UI.play.replay':'Play again  ▶',
  'UI.play.continue':'Keep exploring  →',
  'UI.play.start':'Let’s play  ▶',
  'UI.mode.gentle':'Gentle play · keep your leaves',
  'UI.mode.classic':'Classic play · a fresh try after a miss',
  'UI.win.eyebrow.story':'A NEW STORY TO SHARE',
  'UI.win.eyebrow.word':'A LITTLE DISCOVERY',
  'UI.next.story':'Open our storybook  →',
  'UI.next.level':'Next adventure  →',
  'UI.story.next.page':'Next page  →',
  'UI.story.next.end':'All done  ♥',
  'UI.story.next.world':'Next world  →',
  'UI.story.next.shelf':'Back to our books'
};
for(const [id,value] of Object.entries(fixed))add(id,value,'ui_label','Dynamic game.js text',false,true);
for(const species of rewardSpecies){
  add(species.audioId,species.cue,'reward_species','Reward dinosaur appears; future VoiceStudio local recording',true,true);
  add('reward.label.'+species.id,species.label,'reward_species_label','Dancing dinosaur name on screen',false,true);
}
for(let n=0;n<=36;n++)add('UI.continue.'+n,n ? n+' adventures made · your garden is saved' : 'Tap, click, or press Space','counter','Home saved-adventure note',false,true);
for(let n=0;n<=36;n++){
  add('UI.stamps.count.'+n,`${n} of 36 collected`,'counter','Home stamp collection count',false,true);
  add('UI.stamps.shelf.'+n,`${n} of 36 adventure stamps collected`,'counter','Stamp scrapbook count',false,true);
}
add('UI.reward.new','A new dinosaur stamp!','reward','New adventure stamp on win',false,true);
add('UI.reward.replay','Your dinosaur stamp!','reward','Previously collected adventure stamp on replay',false,true);
for(let n=0;n<=12;n++)add('UI.streak.combo.'+n,`${n} lovely taps! ★`,'feedback','Consecutive successful hits badge',false,true);
for(let n=0;n<=12;n++)add('UI.streak.remaining.'+n,n===1?'One more leaf!':`${n} leaves to go!`,'feedback','Final leaves countdown badge',false,true);
for(let n=0;n<=12;n++)add('UI.number.'+n,String(n),'counter','Successful-hit count',false,true);
for(const n of [10,12])add('UI.total.'+n,String(n),'counter','Required successful-hit total',false,true);
for(let n=0;n<3;n++)add('UI.story.page.'+n,(n+1)+' / 3','counter','Story page indicator',false,true);
const feedback = [
  'Find a gap. Tap!', 'A lovely little tap!', 'Look at it grow!', 'Almost there!', 'One more leaf!', 'Lovely taps! The garden sparkles!',
  'A fresh try. Find a gap!', 'A little slower. Find a gap.', 'Bounce! Find another gap.',
  'You did it!', 'Use F11 for full screen', ...content.levels.map(l=>l.word+'!')
];
for(const line of feedback)add('UI.feedback.'+line.toLowerCase().replace(/[^a-z0-9]+/g,'_'),line,'feedback','Brief on-screen gameplay or replay feedback',false,true);
add('UI.recovered','The last good garden save was restored.','save','Recovered from the backup slot');
add('UI.damaged','This save needs help. Play is temporary until a grown-up restores or resets progress.','save','Preserve corrupted data');
add('UI.accessibility.sound.on','Turn sound on','accessibility','Sound button when muted');
for(const [id,value,context] of [
  ['canvas.assistance','A little more time','Temporary gentle-mode slowing label'],
  ['canvas.popup.hit','+1','Successful-hit floating popup'],
  ['canvas.popup.miss','bounce!','Miss floating popup'],
  ['canvas.story.later','Later…','Seed story final page'],
  ['canvas.story.note.single','♪','Turn story musical decoration'],
  ['canvas.story.note.pair','♫','Turn story musical decoration'],
  ['UI.progress.complete','✓','Completed adventure marker'],
  ['UI.library.symbol.0','❧','Picnic book cover decoration'],
  ['UI.library.symbol.1','●','Ball book cover decoration'],
  ['UI.library.symbol.2','⌂','Rest book cover decoration'],
  ['UI.library.symbol.3','✿','Seed book cover decoration'],
  ['UI.library.symbol.4','♫','Turn book cover decoration'],
  ['UI.library.symbol.5','▤','Garden book cover decoration']
])add(id,value,/^[^\p{L}\p{N}]+$/u.test(value)?'decorative_symbol':'canvas_text',context);

// Collect every literal visible HTML text fragment and accessibility/title label.
// Text-node whitespace is collapsed as the browser does; runtime text preserves exact spaces.
const stack=[{tag:'root',key:'document',counts:{},textCount:0}];
const voids=new Set(['meta','link','br','hr','img','input','source','area','base','col','embed','param','track','wbr']);
const tokens=html.match(/<!--[\s\S]*?-->|<![^>]*>|<[^>]+>|[^<]+/g)||[];
function decode(s) { return s.replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&nbsp;/g,' '); }
for(const token of tokens) {
  if(token.startsWith('<!')) continue;
  if(token.startsWith('</')) { const tag=token.match(/^<\/\s*([\w-]+)/)[1].toLowerCase();for(let n=stack.length-1;n>0;n--){if(stack[n].tag===tag){stack.length=n;break;}} continue; }
  if(token.startsWith('<')) {
    const m=token.match(/^<\s*([\w-]+)/);if(!m)continue;
    const tag=m[1].toLowerCase(), attrs={};
    for(const attr of token.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g))attrs[attr[1]]=decode(attr[2]??attr[3]);
    const parent=stack[stack.length-1];parent.counts[tag]=(parent.counts[tag]||0)+1;
    const key=attrs.id||parent.key+'.'+tag+parent.counts[tag];
    const node={tag,key,counts:{},textCount:0};
    for(const attr of ['aria-label','title'])if(attrs[attr])inventory('UI.static.'+key+'.'+attr,attrs[attr],'accessibility','index.html '+key+' '+attr);
    if(!voids.has(tag)&&!token.endsWith('/>'))stack.push(node);
    continue;
  }
  const parent=stack[stack.length-1];
  if(['script','style'].includes(parent.tag))continue;
  const txt=decode(token).replace(/\s+/g,' ').trim();if(!txt)continue;
  parent.textCount++;
  inventory('UI.static.'+parent.key+'.text'+parent.textCount,txt,/^[^\p{L}\p{N}]+$/u.test(txt)?'decorative_symbol':'static_ui','index.html '+parent.key+' text '+parent.textCount);
}
for (const [id,line] of Object.entries(require(path.join(base,'picnic.js')).narration))
  add(id,line,'picnic','Dino Picnic interface and wave rewards');
for (const [id,line] of Object.entries({'touch.show':'Show Touch Controls','touch.hide':'Hide Touch Controls','pad.sensitivity':'Stick sensitivity','pad.deadZone':'Stick dead zone','pad.gentle':'Gentle','pad.normal':'Normal','pad.fast':'Fast','pad.small':'Small','pad.medium':'Medium','pad.large':'Large'}))
  add('UI.'+id,line,'controller','Controller options and touch overlay');
// Validate all required runtime families against the current implementation and content.
assert.equal(content.levels.length,36);
assert.equal(content.chapters.length,6);
assert.equal(entries.filter(e=>e.type==='story_page').length,18);
assert.equal(entries.filter(e=>e.type==='level_phrase').length,36);
assert.equal(entries.filter(e=>e.playback==='existing_narration_hook').length,54+rewardSpecies.length);
assert(game.includes("'UI.play.'+playVariant"));
assert(game.includes("'UI.continue.'+progress.completed.length"));
for(const e of entries){assert.equal(e.status,'pending');assert.equal(e.audio_file,null);}
const manifest={
  schema_version:1,
  title:'Dino Story Garden future narration inventory',
  locale:'en-US',
  generated_on:'2026-12-30',
  status:'No narration recordings generated or included; synthesized sound effects are present',
  scope:'Actual implemented runtime strings, all visible literal HTML text fragments, accessibility labels, canvas words, counters, and decorative text glyphs. Unused content.strings proposals are not imported.',
  text_policy:'Runtime strings preserve exact text, punctuation, case, and spaces. Literal HTML text-node whitespace is collapsed as in browser layout. Decorative glyphs are inventoried for completeness; production should choose their spoken meaning or use the associated control label.',
  current_hooks:{
    level_phrases:'level.<1..36>.phrase on level entry, completion, and Again',
    story_pages:'chapter.<chapter-id>.story.page.<0..2> on page entry, including previous/next navigation',
    reward_species:'reward.species.<species-id> when the dancing reward appears; VoiceStudio recordings deferred',
    other_entries:'Inventory only. Recording these does not wire playback into the current game. Add deliberate on-demand or state-entry playback later.',
    map:'audio-map.js: window.DINO_AUDIO_MAP[id] = local relative file path',
    current_sound_behavior:'Narration hooks obey the existing sound toggle and replace any currently playing voice clip.'
  },
  counts:{entries:entries.length,chapters:6,levels:36,story_pages:18,existing_narration_hooks:54+rewardSpecies.length,html_fragments_or_attributes:sourceAudit.length},
  sources:['content.js','game.js','index.html','celebration.js','controller.js','picnic.js'].map(file=>({file,sha256:crypto.createHash('sha256').update(fs.readFileSync(path.join(base,file))).digest('hex')})),
  entries,
  html_coverage:sourceAudit
};
fs.writeFileSync(path.join(base,'audio-manifest.json'),JSON.stringify(manifest,null,2)+'\n','utf8');
console.log(JSON.stringify(manifest.counts));
