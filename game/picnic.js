/* Dino Picnic • one short, cooperative-with-a-grown-up feeding game.
 * Garden owns the 1280×720 stage, audio, loaded atlases, zoom guard and Android
 * lifecycle. This module owns its canvases and a single loop only while open.
 * Run the deterministic rules with node --test tests/picnic.test.cjs.
 */
(function (root, factory) {
  'use strict';
  const picnic = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = picnic;
  else root.DinoPicnic = picnic;
})(typeof window === 'undefined' ? globalThis : window, function (root) {
  'use strict';
  const W = 1280, H = 720, TAU = Math.PI * 2;
  const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
  const mix = (a, b, p) => a + (b - a) * p;
  const WAVES = [
    {fruit:'Apples', name:'Apple', cols:3, step:205, speed:92,  prompt:'One red apple. Can you say “apple”?', sky:'#86d8fa', light:'#fff7ce', hills:'#84c594'},
    {fruit:'Oranges',name:'Orange',cols:4, step:185, speed:114, prompt:'Round and orange. Can you say “more”?', sky:'#ffc794', light:'#fff4c8', hills:'#94bc80'},
    {fruit:'Pears',  name:'Pear',  cols:5, step:168, speed:132, prompt:'A green pear. Who else is hungry?', sky:'#73dccc', light:'#fff6b6', hills:'#78b890'},
    {fruit:'Blueberries', name:'Blueberry',cols:6, step:150, speed:150, prompt:'Full tummies! What fruit did we share?', sky:'#b4b7f4', light:'#ffdfbb', hills:'#80aea0'}
  ];
  // Keep every child-facing string discoverable by the narration manifest tool.
  const labels = {
    name:'Dino Picnic', hint:'Tap a dinosaur or hold to feed', pad:'Move with the stick • A or RT to feed • Menu to pause',
    keys:'← → Move  •  Space to feed  •  P to pause', letters:'A / D Move • F to feed • P to pause',
    pause:'Pause picnic', paused:'Picnic break', home:'Back to the garden',
    resume:'Keep playing', retry:'Try this round again', again:'Play again', next:'Next picnic', done:'Everyone is full!',
    waiting:'Your friends will wait.', endCount:WAVES.reduce((n,w)=>n+w.cols*2,0)+' happy dinosaurs', field:'Move the cart and toss fruit to your dinosaur friends.'
  };
  const narration = {};
  for (const [k,v] of Object.entries(labels)) narration['picnic.'+k] = v;
  WAVES.forEach((w,i) => {
    const p = 'picnic.' + i + '.';
    narration[p+'wave'] = 'Round ' + (i+1) + ' of ' + WAVES.length;
    narration[p+'fruit'] = w.fruit;
    narration[p+'name'] = w.name;
    narration[p+'prompt'] = w.prompt;
    narration[p+'cheer'] = w.fruit + ' for everyone!';
    for (let count=0; count<=2*w.cols; count++) narration[p+'fed.'+count] = count+' of '+(2*w.cols)+' fed';
  });
  for (let n=1;n<=12;n++) narration['picnic.count.'+n] = String(n);

  // Center of each sprite is the target. A reserved friend keeps marching until
  // their fruit actually arrives. No two fruit can claim the same friend.
  class Round {
    constructor(index = 0, motion = true) {
      this.index = index;
      this.wave = WAVES[index];
      this.motion = motion;
      this.time = 0;
      this.fed = 0;
      this.count = this.wave.cols * 2;
      this.cart = this.goal = W / 2;
      this.slide = this.descent = this.drop = 0;
      this.sign = index % 2 ? -1 : 1;
      this.limit = W / 2 - 120 - (this.wave.cols-1) * this.wave.step / 2;
      this.friends = Array.from({length:this.count}, (_,i) => ({
        id:i, species:(i+index*3)%8, state:'hungry',
        x:0, y:0, baseX:W/2 + ((i%this.wave.cols)-(this.wave.cols-1)/2) * this.wave.step,
        baseY:i < this.wave.cols ? 184 : 345,
        size:Math.min(152, this.wave.step-15), flash:0
      }));
      this.shots = [];
      this.kick = 0;
      this.place();
    }

    place() {
      for (const f of this.friends) {
        f.x = f.baseX + this.slide;
        f.y = f.baseY + this.descent + (this.motion ? Math.sin(this.time*4+f.id*1.5)*5 : 0);
      }
    }

    aim(x) { this.goal = clamp(x, 100, W - 100); }

    // Selecting a dino directly always wins over an indirect shot from below.
    // Aiming in the grass picks the nearest hungry column, nearest row first.
    // This assist also lets a toddler play through with just one held finger.
    target(x, y) {
      let best = null, distance = Infinity;
      for (const f of this.friends) {
        if (f.state !== 'hungry') continue;
        const dx = f.x - x, dy = f.y - y;
        const score = dx*dx + dy*dy*(y>525 ? .055 : 1);
        if (score < distance) { best = f; distance = score; }
      }
      return best;
    }

    feed(x = this.goal, y = H) {
      const f = this.target(x,y);
      if (!f) return false;
      f.state = 'waiting';
      const duration = .27 + Math.hypot(this.cart-f.x, 548-f.y) / 2150;
      this.shots.push({friend:f, start:this.cart, duration, age:0});
      this.kick = 1;
      return true;
    }

    // The flock steps down at the edges and parks above the cart at a safe
    // distance. There's no clock or penalty for pausing to talk about fruit.
    tick(dt, steer = 0) {
      this.time += dt;
      const speed = this.wave.speed * (this.motion ? 1 : .65);
      this.slide += this.sign * dt * speed;
      if (Math.abs(this.slide) >= this.limit) {
        this.slide = this.sign * this.limit;
        this.sign *= -1;
        this.drop = Math.min(84, this.drop + 21);
      }
      this.descent = Math.min(this.drop, this.descent + dt * 65);
      this.place();
      if (steer) this.aim(this.cart+steer*dt*635);
      this.cart += clamp(this.goal-this.cart, -dt*1900, dt*1900);
      this.kick = Math.max(0, this.kick-dt*5.4);
      const arrivals = [];
      for (const f of this.friends) f.flash = Math.max(0,f.flash-dt*1.7);
      this.shots = this.shots.filter(s => {
        s.age += dt;
        if (s.age < s.duration) return true;
        s.friend.state = 'fed';
        s.friend.flash = 1;
        this.fed++;
        arrivals.push({friend:s.friend, count:this.fed});
        return false;
      });
      return arrivals;
    }

    get done() { return this.fed === this.count; }
  }

  // Canvas helpers. Cache the static watercolor landscape per round, not per
  // frame. Every painted detail comes from the same small seeded palette.
  function oval(c,x,y,w,h,color,rotation=0) {
    c.beginPath(); c.ellipse(x,y,w,h,rotation,0,TAU);
    c.fillStyle=color; c.fill();
  }
  function line(c,x,y,x2,y2,color,width) {
    c.beginPath(); c.moveTo(x,y); c.lineTo(x2,y2);
    c.lineWidth=width; c.strokeStyle=color; c.lineCap='round'; c.stroke();
  }
  const paths = new Map();
  function path(c,d,fill,stroke,width=3) {
    if (!paths.has(d)) paths.set(d,new Path2D(d));
    const p = paths.get(d);
    if (fill) { c.fillStyle=fill; c.fill(p); }
    if (stroke) { c.strokeStyle=stroke; c.lineWidth=width; c.stroke(p); }
  }
  function print(c,text,x,y,size,fill='#17463c',outline=null) {
    c.font='900 '+size+'px "Trebuchet MS", "Segoe UI", sans-serif';
    c.textAlign='center'; c.textBaseline='middle'; c.lineJoin='round';
    if (outline) { c.lineWidth=6; c.strokeStyle=outline; c.strokeText(text,x,y); }
    c.fillStyle=fill; c.fillText(text,x,y);
  }
  function star(c,x,y,size,spin,color) {
    c.save(); c.translate(x,y); c.rotate(spin); c.scale(size,size);
    path(c,'M0 -1 Q.1 -.12 .83 0 Q.1 .12 0 1 Q-.1 .12 -.83 0 Q-.1 -.12 0 -1',color);
    c.restore();
  }
  function heart(c,x,y,size) {
    c.save(); c.translate(x,y); c.scale(size/20,size/20);
    path(c,'M0 17 Q-26 -2 -14 -13 Q-6 -18 0 -9 Q8 -18 15 -11 Q25 0 0 17','#fd6c79','#fff6da',3);
    oval(c,-9,-7,3,2,'#ffdadd',-.5); c.restore();
  }

  function landscape(canvas,index) {
    const c = canvas.getContext('2d'), wave=WAVES[index];
    let seed = 173 + index;
    const rand = () => (seed=seed*16807%2147483647)/2147483647;
    const gradient = c.createLinearGradient(0,0,0,535);
    gradient.addColorStop(0,wave.sky); gradient.addColorStop(.79,wave.light);
    c.fillStyle=gradient; c.fillRect(0,0,W,H);
    for (const r of [137,101,78,60]) oval(c,1043,175,r,r,r===60?'#fff9c7':'#fff9bd36');
    for (const [x,y,s] of [[109,184,1.3],[390,110,.65],[790,211,.98],[1117,230,1.35]]) {
      c.save(); c.translate(x,y); c.scale(s,s);
      path(c,'M-102 9 Q-107 -23 -58 -16 C-56 -65 13 -74 27 -35 Q69 -43 72 -8 Q113 -14 118 8 Q84 23 -102 9','#fffef6cf');
      c.restore();
    }
    path(c,'M0 360 Q105 187 175 279 Q286 396 350 317 Q436 209 514 301 Q578 358 639 379 Q770 205 847 293 Q915 343 986 323 Q1126 173 1280 328 V606 H0Z','#55988b46');
    path(c,'M0 323 Q58 245 131 363 T397 392 Q523 415 656 366 Q775 310 880 371 Q984 420 1087 340 T1280 315 V665 H0Z',wave.hills);
    for (let i=0;i<52;i++) {
      const x=rand()*W,y=435+Math.sin(x/99)*29;
      oval(c,x,y,20+rand()*45,46+rand()*35,i%2?'#548e67':'#5d9c73');
    }
    path(c,'M0 444 Q230 390 438 421 T863 420 Q1020 383 1280 422 V721 H0Z','#add979');
    path(c,'M0 477 Q295 398 609 456 T1280 464 V721 H0Z','#c6e88d');
    for(let i=0;i<260;i++){
      const x=rand()*W,y=456+rand()*258;
      if(i%3===0) {
        line(c,x,y,x-4,y-8,'#77ae586b',3);
        line(c,x,y,x+5,y-11,'#77ae586b',3);
      } else oval(c,x,y,rand()*15+3,2,'#fbf2ac99');
    }
    // Cart track and dense ferns at the outer margins frame the play area.
    path(c,'M0 588 Q186 570 400 585 T818 583 Q1077 560 1280 584 L1280 689 Q1032 665 802 681 T320 683 Q150 673 0 687Z','#f4d890');
    for (let i=0;i<100;i++) oval(c,rand()*W,591+rand()*83,rand()*11+2,2,i%3?'#e7b67083':'#ffedafaa');
    function fern(x,y,s,angle,color) {
      c.save();c.translate(x,y);c.rotate(angle);c.scale(s,s);
      path(c,'M0 0 Q-69 -57 0 -162 Q42 -79 23 -62 L5 -69 L21 -53 Q20 -19 0 0',color);
      path(c,'M0 0 Q-14 -65 0 -141',null,'#d2f4965e',4);c.restore();
    }
    for(const side of [0,1]){
      c.save();if(side){c.translate(W,0);c.scale(-1,1);}
      path(c,'M-40 473 Q39 253 7 105 L56 91 Q64 257 16 482Z','#957459');
      for(let i=0;i<7;i++)fern(17,103,.85+rand()*.7,i*.62-.85,i%2?'#267963':'#469463');
      for(let i=0;i<6;i++)fern(5,551,.47+rand()*.56,i*.35-.45,i%2?'#2a8865':'#68ad55');
      for(let i=0;i<9;i++)fern(58,769,.53+rand()*.57,i*.41-1.68,i%2?'#237c58':'#579f4e');
      for(let i=0;i<7;i++){
        const x=45+rand()*190,y=695+rand()*38;
        for(let j=0;j<5;j++)oval(c,x+Math.sin(j*TAU/5)*8,y+Math.cos(j*TAU/5)*8,6,7,i%2?'#ff9180':'#fffde4');
        oval(c,x,y,5,5,'#ffbf41');
      }
      c.restore();
    }
  }

  // All fruit fit the same 56 px box. Color is secondary to shape, leaves,
  // dimples and the blueberry calyx, so children can match without color.
  function fruit(c,index,x,y,scale,turn=0) {
    c.save(); c.translate(x,y); c.rotate(turn); c.scale(scale,scale);
    c.lineJoin='round';
    if (index===0) {
      path(c,'M0 -16 C-21 -27 -32 -8 -20 11 Q-12 26 0 21 Q16 28 23 6 C29 -15 17 -24 0 -16','#f4514b','#ac3934');
      path(c,'M-19 7 Q6 24 22 0 Q16 22 0 20 Q-12 24 -19 7','#cc3739');
    } else if (index===1) {
      oval(c,0,1,25,24,'#d77724');oval(c,0,-1,23,23,'#ffa633');
      for (const [a,b] of [[13,7],[7,12],[2,6],[14,-1],[1,17]]) oval(c,a,b,1.6,1.6,'#e9832c');
    } else if (index===2) {
      path(c,'M0 -23 Q-9 -23 -13 -9 C-37 24 -9 25 0 24 C24 26 31 7 14 -9 Q10 -24 0 -23','#b9d23f','#658940');
      path(c,'M-19 11 Q-4 25 19 6 Q19 22 0 22 Q-14 23 -19 11','#85bb31');
    } else {
      oval(c,0,0,25,24,'#404580'); oval(c,0,-2,22,21,'#6e82e6');
      path(c,'M6 -18 L10 -11 L18 -12 L14 -5 L17 2 L9 0 L3 4 L3 -4 L-3 -9 L4 -11Z','#354b9d');
    }
    if (index<3) {
      path(c,'M0 -17 Q0 -27 7 -32',null,'#6c422b',4);
      path(c,'M0 -21 Q-17 -17 -22 -34 Q-3 -36 0 -21','#55ac53','#31784a',2);
    }
    oval(c,-12,index===2?0:-8,4,7,'#ffffe3bf',.59);c.restore();
  }
  function cart(c,r) {
    const bounce = r.motion ? Math.sin(r.time*6)*1.4 + 9*r.kick : 0;
    c.save(); c.translate(r.cart,594);
    c.scale(.88,.88); // Wheels stay above the large phone-sized Feed control.
    oval(c,0,35,101,13,'#66502233');
    for (const side of [-1,1]) {
      c.save();c.translate(side*48,20);c.rotate(r.motion?r.cart*.04:0);
      oval(c,0,0,23,23,'#553b44');oval(c,0,0,18,18,'#db7d38');
      for(let i=0;i<4;i++){ c.rotate(Math.PI/4);line(c,-14,0,14,0,'#ffcc61',4); }
      oval(c,0,0,7,7,'#fff1b9');c.restore();
    }
    c.translate(0,bounce); c.lineJoin='round';
    path(c,'M-79 -52 H79 L64 12 Q0 23 -64 12Z','#d78942','#74472d',4);
    for (const side of [-1,1]) {
      fruit(c,r.index,side*57,-49,.75,side*.39);
      fruit(c,r.index,side*31,-62,.89,side*.19);
    }
    fruit(c,r.index,0,-61,1.06);
    path(c,'M-82 -49 H82 L78 -22 C72 -14 59 -15 53 -23 Q43 -11 28 -23 Q14 -11 1 -23 Q-11 -11 -26 -23 Q-40 -11 -53 -23 Q-65 -11 -77 -22Z','#fff4d4','#9e5728',3);
    for (let i=-2;i<3;i+=2) {
      c.save();c.translate(i*27,0);
      path(c,'M-13 -47 H13 L12 -24 Q0 -13 -13 -24Z','#f06f57');c.restore();
    }
    for (const side of [-1,1]){
      oval(c,side*22,-6,4,6,'#512f36'); oval(c,side*34,0,6,3,'#f69b75');
    }
    path(c,'M-8 -3 Q0 9 8 -3',null,'#512f36',3);c.restore();
  }

  // Atlas bounds, in source pixels. See ART_NOTES.md. The 2×2 friends sheet
  // contains unequal silhouettes so draw them at natural aspect ratio.
  const FRAMES = [
    ['friends',0,0,530,615], ['friends',634,62,620,526],
    ['friends',0,637,607,617], ['friends',627,633,627,621],
    ['reward',76,53,297,381], ['reward',432,80,360,353],
    ['reward',856,17,341,414], ['trex',0,0,418,418]
  ];
  function dinosaur(c,images,id,size) {
    const [key,x,y,w,h] = FRAMES[id];
    const img=images[key];
    if (!img || !img.width || img.complete===false) {
      // Remain playable while decoding or on a damaged image.
      oval(c,0,0,size*.41,size*.35,'#57ae7a');
      for (const side of [-1,1]) oval(c,side*size*.14,-size*.07,size*.035,size*.048,'#325343');
      c.lineWidth=size*.027; c.strokeStyle='#325343';
      c.beginPath(); c.arc(0,size*.03,size*.11,.17,Math.PI-.17); c.stroke();
      return;
    }
    const sx = (img.naturalWidth||img.width)/1254, sy = (img.naturalHeight||img.height)/1254;
    const wx=w*size/Math.max(w,h), hy=h*size/Math.max(w,h);
    c.drawImage(img,x*sx,y*sy,w*sx,h*sy,-wx/2,-hy/2,wx,hy);
  }
  function drawFriend(c,r,f,images) {
    if (f.state==='fed' && !f.flash) return;
    const pop=1-f.flash;
    const tipsy=r.motion ? Math.sin(r.time*4.3+f.id)*.04 : 0;
    c.save();c.translate(f.x,f.y);
    if (f.state==='fed') {
      c.globalAlpha=f.flash;
      if (r.motion) {
        c.translate(0,-Math.sin(Math.PI*pop)*45);
        const s=1+.18*Math.sin(pop*TAU)-pop*pop*.6;
        c.scale(s,s);
      }
    }
    oval(c,0,f.size*.455,f.size*.4,8,'#1c5f5220');
    if (f.state==='waiting') {
      oval(c,0,0,f.size*.49,f.size*.49,'#fff9a28a');
      star(c,52,-46,17,0,'#fffbd0');
    }
    c.rotate(tipsy);
    dinosaur(c,images,f.species,f.size);
    c.restore();
  }

  function drawField(s) {
    const c = s.ctx, r = s.round;
    c.drawImage(s.backdrop,0,0);
    if (r.motion) {
      for (let i=0;i<12;i++){
        const phase=i*29+r.time;
        star(c,(i*373+100)%W,174+(i*175)%314+Math.sin(phase)*12,6+4*Math.sin(phase),i*.8,'#fffbd49e');
      }
    }
    for (const f of r.friends) drawFriend(c,r,f,s.images);
    // Draw an aiming trail above the cart, fading to keep the sprites clear.
    if(s.phase==='play' && !r.done){
      for(let i=0;i<4;i++) {
        const rise = r.motion ? r.time*2 % 1 : 0;
        oval(c,r.cart,511-(i+rise)*23,5-i*.5,5-i*.5,'#fffde4b3');
      }
    }
    cart(c,r);
    for (const shot of r.shots) {
      const k=shot.age/shot.duration, f=shot.friend;
      const X = n=>mix(shot.start,f.x,n);
      const Y = n=>mix(545,f.y,n)-(r.motion ? Math.sin(Math.PI*n)*43 : 0);
      if (r.motion) {
        for(let i=3;i>=1;i--) {
          const p=Math.max(0,k-.04*i);
          oval(c,X(p),Y(p),21-i*4,21-i*4,'#fff7aaac');
        }
      }
      fruit(c,r.index,X(k),Y(k),1.1,r.motion ? k*TAU : 0);
    }
    for(const p of s.bursts) {
      const a=p.age/.82, h=r.motion ? 58 : 0;
      c.save(); c.translate(p.x,p.y); c.globalAlpha=Math.min(1,3*(1-a));
      if (r.motion) for(let j=0;j<7;j++) {
        const theta=TAU*j/7+p.count;
        const radius=30+Math.sin(a*1.96)*59;
        star(c,Math.cos(theta)*radius,Math.sin(theta)*radius+30*a*a,(1-a)*19,a*3,j%2?'#fff7b8':'#ffb735');
      }
      c.translate(0,-a*h);
      heart(c,0,-43,22);
      print(c,p.count,0,0,43,'#225644','#fff9db');
      c.restore();
    }
  }
  function drawDance(s) {
    const c=s.dance;
    const t = s.round.motion ? s.danceTime : 0;
    c.clearRect(0,0,320,204);
    for(let i=0;i<16;i++) {
      const u=i*5.3+t, x=160+(100+i%4*14)*Math.cos(u), y=106+80*Math.sin(u);
      star(c,x,y,9+Math.sin(t*4+i)*3,u,i%3?'#ffbe45':'#fc7e72');
    }
    oval(c,160,189,70,10,'#afce9977');
    c.save(); c.translate(160,102-17*Math.abs(Math.sin(t*5)));
    c.rotate(Math.sin(6*t)*.14);
    const pulse=Math.sin(t*10)*.065;
    c.scale(1+pulse,1-pulse);
    dinosaur(c,s.images,s.dancer,167);
    c.restore();
  }

  // One session per trip out of Garden. No localStorage writes: it is safe to
  // leave a picnic at any time, including with an unfinished egg in Garden.
  let current = null, touchVisible = true;
  function mount() {
    const region=document.createElement('section');
    region.id='picnic';
    region.setAttribute('aria-label',labels.name);
    region.innerHTML=`
      <canvas id="picnicField" width="1280" height="720" aria-label="${labels.field}"></canvas>
      <div class="picnic-name"><span>${labels.name}</span><small id="picnicWave"></small></div>
      <div class="picnic-food" role="status" aria-live="polite">
        <canvas id="picnicFruit" width="82" height="82" aria-hidden="true"></canvas>
        <div><div class="picnic-count"><strong id="picnicFruitName"></strong><span id="picnicCount"></span></div><div id="picnicDots" aria-hidden="true"></div></div>
      </div>
      <button id="picnicPause" aria-label="${labels.pause}"><i></i><i></i></button>
      <button id="picnicFeed">${labels.hint}</button>
      <div id="picnicHint" hidden></div>
      <div id="picnicCover" hidden>
        <section role="dialog" aria-modal="true" aria-labelledby="picnicTitle" aria-describedby="picnicPrompt">
          <canvas width="320" height="204" id="picnicDance" aria-hidden="true" hidden></canvas>
          <strong id="picnicCaption"></strong>
          <h2 id="picnicTitle"></h2><p id="picnicPrompt"></p>
          <button id="picnicResume" class="primary"></button>
          <button id="picnicRestart" class="secondary">${labels.retry}</button>
          <button id="picnicHome">${labels.home}</button>
        </section>
      </div>`;
    document.getElementById('game').append(region);
    return region;
  }
  function listen(s,target,name,fn,capture=false) {
    target.addEventListener(name,fn,capture);
    s.remove.push(()=>target.removeEventListener(name,fn,capture));
  }
  function updateCount(s){
    const r=s.round;
    s.ui.Count.textContent=narration['picnic.'+r.index+'.fed.'+r.fed];
    const dots=s.ui.Dots;
    while(dots.childElementCount<r.count) dots.append(document.createElement('i'));
    while(dots.childElementCount>r.count) dots.lastChild.remove();
    for(let i=0;i<r.count;i++) dots.children[i].classList.toggle('picnic-got',i<r.fed);
  }

  // Holding one input across transitions must never spend the next round or
  // dismiss a choice. Re-arm only when the gamepad returns to neutral.
  function clearControls(s) {
    if(s.pointer && s.pointer.on.hasPointerCapture?.(s.pointer.id)) {
      s.pointer.on.releasePointerCapture(s.pointer.id);
    }
    s.pointer=null; s.keys.clear();
    s.padReady=false; s.padBefore={};s.padFeed=false;s.axis=0;
    s.cooldown=0;s.previous=0;
  }
  function setInput(s,type){
    s.input=type;
    const hint=s.ui.Hint;
    // An Android player who reopens touch controls while using a controller
    // keeps that choice. Changing the current input type must not undo it.
    const showTouch=touchVisible && (s.android || type==='touch');
    s.ui.Feed.hidden=!showTouch;
    hint.hidden=showTouch || type==='touch';
    const phrase=type==='pad'?labels.pad:root.DinoBindings?.('KeyF')==='Space'?labels.letters:labels.keys;
    if(hint.textContent!==phrase) hint.textContent=phrase;
  }
  function next(s,index) {
    s.round = new Round(index,!s.reduced);
    s.bursts.length=0; s.danceTime=0;
    const r=s.round, ui=s.ui;
    landscape(s.backdrop,index);
    ui.Wave.textContent=narration['picnic.'+index+'.wave'];
    ui.FruitName.textContent=r.wave.fruit;
    const icon=ui.Fruit.getContext('2d');
    icon.clearRect(0,0,82,82); fruit(icon,index,41,46,1.14);
    updateCount(s);
    resume(s);
    s.sound?.dino?.(index);
  }
  function resume(s) {
    clearControls(s);
    s.phase='play';
    s.ui.Cover.hidden=true; s.ui.Pause.hidden=false;
    setInput(s,s.input);
    if(s.region.contains(document.activeElement)) document.activeElement.blur();
    root.DinoController?.refresh?.();
  }
  function showCover(s,won) {
    clearControls(s);
    const r=s.round, ui=s.ui;
    const final=r.index===WAVES.length-1;
    s.phase=won?'reward':'pause';
    if(won) {
      s.dancer=(r.index*2+Math.floor(Math.random()*2))%8;
      s.danceTime=0;
      drawDance(s);
      s.sound?.parade?.();
    } else s.sound?.stop?.();
    ui.Cover.hidden=false; ui.Pause.hidden=true; ui.Hint.hidden=true; ui.Feed.hidden=true;
    ui.Dance.hidden=!won;
    ui.Caption.textContent=won && final ? labels.endCount : ui.Wave.textContent;
    ui.Title.textContent=won ? (final ? labels.done : narration['picnic.'+r.index+'.cheer']) : labels.paused;
    ui.Prompt.textContent=won ? r.wave.prompt : labels.waiting;
    ui.Restart.hidden=won;
    ui.Resume.textContent=won ? (final ? labels.again : labels.next) : labels.resume;
    ui.Resume.focus({preventScroll:true});
    root.DinoController?.refresh?.();
  }
  function primary(s) {
    s.sound?.unlock?.();
    if (s.phase==='pause') resume(s);
    else if (s.phase==='reward') next(s,(s.round.index+1)%WAVES.length);
  }
  function leave(s) {
    if (s!==current) return;
    clearControls(s);
    current=null;
    root.cancelAnimationFrame(s.frame);
    for(const remove of s.remove) remove();
    s.region.remove(); s.sound?.stop?.();
    s.onHome?.();
    root.DinoController?.refresh?.();
  }
  function pause(){
    if(current?.phase==='play') showCover(current,false);
  }
  function back(){
    const s=current;
    if(!s) return false;
    if(s.phase==='reward') leave(s);
    else if(s.phase==='pause') primary(s);
    else pause();
    return true;
  }
  function fire(s) {
    if(s.phase!=='play') return;
    const p=s.pointer;
    if(s.round.feed(p?.x,p?.y)) {
      s.cooldown=.52;
      s.sound?.toss?.();
    }
  }
  function menuMove(s,dir) {
    const options=[s.ui.Resume,s.ui.Restart,s.ui.Home].filter(b=>!b.hidden);
    const i=options.indexOf(document.activeElement);
    options[(i+dir+options.length)%options.length].focus({preventScroll:true});
  }

  function bind(s) {
    const ui=s.ui;
    listen(s,ui.Pause,'click',pause);
    listen(s,ui.Resume,'click',()=>primary(s));
    listen(s,ui.Restart,'click',()=>next(s,s.round.index));
    listen(s,ui.Home,'click',()=>leave(s));
    listen(s,document,'visibilitychange',()=>{if(document.hidden) pause();});
    listen(s,root,'blur',pause);
    listen(s,root,'gamepaddisconnected',()=>{if(s.input==='pad') pause();});
    const point=e=>{
      const bounds=ui.Field.getBoundingClientRect();
      return {id:e.pointerId,on:e.currentTarget,x:clamp((e.clientX-bounds.left)*W/bounds.width,0,W),
              y:clamp((e.clientY-bounds.top)*H/bounds.height,0,H)};
    };
    const aimAndFeed=e=>{
      if(s.phase!=='play'||(e.pointerType!=='touch' && e.button!==0)) return;
      e.preventDefault();
      setInput(s,'touch');s.sound?.unlock?.();
      // The newest finger wins, including while an earlier finger rests.
      // An older pointerup or drag cannot reset this newer aim.
      const on=e.currentTarget;
      s.pointer=on===ui.Feed ? {id:e.pointerId,on,x:s.round.cart,y:H} : point(e);
      if(on.setPointerCapture && e.isTrusted) {
        try { on.setPointerCapture(e.pointerId); } catch (_) { /* Pointer already ended. */ }
      }
      s.round.aim(s.pointer.x);
      fire(s);
    };
    const drag=e=>{
      if(s.phase!=='play'||s.pointer?.id!==e.pointerId) return;
      e.preventDefault();
      s.pointer=point(e);s.round.aim(s.pointer.x);
    };
    for(const control of [ui.Field,ui.Feed]) {
      listen(s,control,'contextmenu',e=>e.preventDefault());
      listen(s,control,'pointerdown',aimAndFeed);
      listen(s,control,'pointermove',drag);
      for(const event of ['pointerup','pointercancel','lostpointercapture']) {
        listen(s,control,event,e=>{ if(s.pointer?.id===e.pointerId) s.pointer=null; });
      }
    }
    // Screen readers activate buttons with click, bypassing pointerdown.
    listen(s,ui.Feed,'click',e=>{if(e.detail===0){s.sound?.unlock?.();fire(s);}});
    listen(s,document,'keydown',e=>{
      if(e.altKey||e.ctrlKey||e.metaKey) return;
      if(s.phase!=='play'){
        if(['Tab','ArrowDown','ArrowRight','ArrowUp','ArrowLeft'].includes(e.code)){
          e.preventDefault();
          menuMove(s,e.shiftKey||e.code==='ArrowLeft'||e.code==='ArrowUp'?-1:1);
        }
        if(e.repeat && (e.code==='Enter'||e.code==='Space')) e.preventDefault();
        return;
      }
      const code=root.DinoBindings?.(e.code) || e.code;
      if(code==='KeyP'){e.preventDefault();if(!e.repeat)pause();return;}
      if(!['Space','Enter','ArrowLeft','ArrowRight','KeyA','KeyD'].includes(code)) return;
      if(document.activeElement?.tagName==='BUTTON' && ['Space','Enter'].includes(e.code))return;
      e.preventDefault();
      if(e.repeat) return;
      setInput(s,'keys');s.pointer=null; s.keys.add(code);
      if(code==='Space'||code==='Enter') {s.sound?.unlock?.(); fire(s);}
    });
    listen(s,document,'keyup',e=>s.keys.delete(root.DinoBindings?.(e.code)||e.code));
  }

  function samplePad() {
    let pads;
    try { pads=root.DinoController?.pads?.() ?? root.navigator?.getGamepads?.() ?? []; }
    catch (_) { return null; }
    const pad=Array.from(pads).find(p=>p && p.connected!==false);
    if(!pad) return null;
    const held=n=>{
      const b=pad.buttons?.[n];
      return !!b?.pressed || (typeof b==='number'?b:b?.value)>.28;
    };
    const axis=pad.axes?.[0]||0, y=pad.axes?.[1]||0;
    const left=held(14),right=held(15);
    const horizontal=left || right ? Number(right)-Number(left)
      : root.DinoController?.calibrateAxis?.(axis) ?? Math.sign(axis)*clamp((Math.abs(axis)-.19)/.81,0,1);
    return {axis:horizontal, fire:held(0)||held(7), back:held(1), menu:held(9),
      prev:held(12)||left||y<-.55||axis<-.55,
      next:held(13)||right||y>.55||axis>.55};
  }
  function padInput(s) {
    const p=samplePad();
    if (!p) {
      if (s.hadPad && s.input==='pad') pause();
      s.hadPad=false;s.padReady=false;s.axis=0;s.padFeed=false;
      return;
    }
    s.hadPad=true;
    if(!s.padReady) {
      if(!Object.values(p).some(Boolean)) s.padReady=true;
      return;
    }
    const before=s.padBefore;
    s.padBefore=p;
    if((p.back&&!before.back)||(p.menu&&!before.menu)) { back(); return; }
    if(s.phase!=='play') {
      if(p.next&&!before.next) menuMove(s,1);
      if(p.prev&&!before.prev) menuMove(s,-1);
      if(p.fire&&!before.fire) {
        if(s.ui.Cover.contains(document.activeElement)) document.activeElement.click();
        else primary(s);
      }
      return;
    }
    if(p.axis || p.fire) {
      if(s.input!=='pad') setInput(s,'pad');
      s.pointer=null;
    }
    s.axis=p.axis;s.padFeed=p.fire;
    if(p.fire&&!before.fire) {s.sound?.unlock?.();fire(s);}
  }

  function frame(s,stamp) {
    if(s!==current) return;
    const dt=s.previous?clamp((stamp-s.previous)/1000,0,.05):0;
    s.previous=stamp;
    padInput(s);
    if(s!==current) return;
    if(s.phase==='play') {
      const k=s.keys;
      const steer=Number(k.has('KeyD')||k.has('ArrowRight'))-Number(k.has('KeyA')||k.has('ArrowLeft'));
      s.cooldown-=dt;
      if((s.pointer || s.padFeed || k.has('Space') || k.has('Enter')) && s.cooldown<=0) fire(s);
      const events=s.round.tick(dt,steer || s.axis);
      for(const p of s.bursts) p.age+=dt;
      s.bursts=s.bursts.filter(p=>p.age<.82);
      for(const {friend,count} of events) {
        s.bursts.push({x:friend.x,y:friend.y,count,age:0});
        s.sound?.munch?.(friend.species);
      }
      if(events.length) updateCount(s);
      drawField(s);
      if(s.round.done&&!s.bursts.length) showCover(s,true);
    } else if (s.phase==='reward'&&!s.reduced) {
      s.danceTime+=dt;
      drawDance(s);
    }
    s.frame=root.requestAnimationFrame(t=>frame(s,t));
  }

  function start({sound,reducedMotion=false,onHome,images={}}={}) {
    if(current) return false;
    const region=mount(), ui={};
    for(const element of region.querySelectorAll('[id]')) ui[element.id.slice(6)]=element;
    const backdrop=document.createElement('canvas');
    backdrop.width=W;backdrop.height=H;
    const s=current={
      sound,reduced:typeof reducedMotion==='function'?reducedMotion():!!reducedMotion,
      android:document.body?.classList.contains('android-app'),
      onHome,images,region,ui,ctx:ui.Field.getContext('2d'),dance:ui.Dance.getContext('2d'),
      backdrop,remove:[],keys:new Set(),bursts:[],input:touchVisible?'touch':'pad'
    };
    bind(s);next(s,0);drawField(s);
    s.frame=root.requestAnimationFrame(t=>frame(s,t));
    return true;
  }
  function setTouchVisible(visible) {
    if(touchVisible===!!visible)return;
    touchVisible=!!visible;
    if(current){
      current.input=touchVisible?'touch':'pad';
      if(current.phase==='play') setInput(current,current.input);
    }
  }
  function snapshot(){
    if(!current) return {active:false};
    const {phase,round:r}=current;
    return {active:true,phase,wave:r.index+1,fruit:r.wave.name,
      fed:r.fed,count:r.count,cart:r.cart,shots:r.shots.length,
      friends:r.friends.map(({id,x,y,species,state})=>({id,x,y,species,state}))};
  }
  return Object.freeze({start,back,pause,snapshot,setTouchVisible,narration,
    isActive:()=>!!current,isPaused:()=>!!current&&current.phase!=='play',
    ...(typeof module==='object'&&module.exports?{Round,WAVES}:{})});
});
