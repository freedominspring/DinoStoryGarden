/* SafariInput: two local players, zero-based indices; screen aim x/right, y/down.
 * CommonJS export exists for deterministic input tests. No dependencies.
 */
(function (root, factory) {
  'use strict';
  const SafariInput = factory(root);
  root.SafariInput = SafariInput;
  if (typeof module === 'object' && module.exports) module.exports = SafariInput;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const playerState = () => ({ aimX: 0, aimY: 0, fire: false, precision: false, food: 0 });
  const codes = new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight',
    'Space','KeyQ','KeyE','Enter','Escape','KeyI','KeyJ','KeyK','KeyL','KeyN','KeyU','KeyO','ShiftLeft','ShiftRight']);
  const keyboardMaps = [
    {left:['KeyA','ArrowLeft'],right:['KeyD','ArrowRight'],up:['KeyW','ArrowUp'],down:['KeyS','ArrowDown'],fire:['Space']},
    {left:['KeyJ'],right:['KeyL'],up:['KeyI'],down:['KeyK'],fire:['KeyN']}
  ];
  const nav = {ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right',
    KeyW:'up',KeyS:'down',KeyA:'left',KeyD:'right',KeyI:'up',KeyK:'down',KeyJ:'left',KeyL:'right'};
  function down(pad, index) {
    const button = pad && pad.buttons && pad.buttons[index];
    if (typeof button === 'number') return button > (index === 6 || index === 7 ? 0.2 : 0.5);
    return !!button && (button.pressed || Number(button.value) > (index === 6 || index === 7 ? 0.2 : 0.5));
  }
  function axisPair(pad, offset, deadZone) {
    const axes = pad.axes || [];
    let x = Number.isFinite(axes[offset]) ? clamp(axes[offset], -1, 1) : 0;
    let y = Number.isFinite(axes[offset+1]) ? clamp(axes[offset+1], -1, 1) : 0;
    const length = Math.hypot(x, y);
    if (length <= deadZone) return {x:0,y:0};
    const radial = clamp((length - deadZone) / (1 - deadZone), 0, 1);
    const response = 0.65 * radial + 0.35 * radial * radial * radial;
    return {x:x/length*response, y:y/length*response};
  }

  class SafariInput {
    constructor(options = {}) {
      this.onAction = typeof options.onAction === 'function' ? options.onAction : () => {};
      this.onAim = typeof options.onAim === 'function' ? options.onAim : () => {};
      this.canvas = options.canvas || null;
      this.players = [playerState(), playerState()];
      this.slots = [null, null];
      this.keys = new Set();
      this.blockedKeys = new Set();
      this.pointers = new Map();
      this.playing = false;
      this.split = false;
      this.focused = true;
      this.destroyed = false;
      this.epoch = 0;
      this.aimSpeed = 1.45;
      this.deadZone = 0.15;
      this.stickSpeed = 1;
      this.listeners = [];
      this._listen(root, 'keydown', e => this._keyDown(e));
      this._listen(root, 'keyup', e => this._keyUp(e));
      this._listen(root, 'blur', () => this._blur());
      this._listen(root, 'focus', () => { this.focused = true; });
      if (this.canvas) {
        this._listen(this.canvas, 'pointermove', e => this._pointerMove(e));
        this._listen(this.canvas, 'pointerdown', e => this._pointerDown(e));
        this._listen(this.canvas, 'contextmenu', e => e.preventDefault());
      }
      this._listen(root, 'pointerup', e => this._pointerUp(e));
      this._listen(root, 'pointercancel', e => this._pointerUp(e));
    }
    _listen(target, type, fn) {
      if (!target || typeof target.addEventListener !== 'function') return;
      target.addEventListener(type, fn, {passive:false});
      this.listeners.push({target,type,fn});
    }
    _emit(action, player) {
      if (!this.destroyed) this.onAction(action, player);
    }
    _isEditable(target) {
      return !!target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName || ''));
    }
    _held(code) { return this.keys.has(code) && !this.blockedKeys.has(code); }
    _keyDown(e) {
      if (this.destroyed || !codes.has(e.code) || this._isEditable(e.target)) return;
      e.preventDefault();
      if (e.repeat || this.keys.has(e.code)) return;
      this.keys.add(e.code);
      if (!this.focused) { this.blockedKeys.add(e.code); return; }
      const player = ['KeyI','KeyJ','KeyK','KeyL','KeyN','KeyU','KeyO'].includes(e.code) ? 1 : 0;
      if (e.code === 'Escape') return this._emit('pause', player);
      if (e.code === 'Enter') return this._emit('confirm', player);
      if (!this.playing) {
        if (e.code === 'Space' || e.code === 'KeyN') this._emit('confirm', player);
        else if (nav[e.code]) this._emit(nav[e.code], player);
        return;
      }
      if (e.code === 'KeyQ' || e.code === 'KeyU') this._cycle(player, -1);
      if (e.code === 'KeyE' || e.code === 'KeyO') this._cycle(player, 1);
    }
    _keyUp(e) {
      if (!codes.has(e.code)) return;
      this.keys.delete(e.code);
      this.blockedKeys.delete(e.code);
      if (!this._isEditable(e.target)) e.preventDefault();
      this._clearFireIfIdle();
    }
    _blur() {
      if (this.destroyed) return;
      this.focused = false;
      this.keys.clear(); this.blockedKeys.clear(); this.pointers.clear();
      this.players.forEach(p => {p.fire=false;p.precision=false;});
      this.slots.forEach(slot => {if(slot)slot.blocked=new Set(slot.current.map((v,i)=>v?i:-1).filter(i=>i>=0));});
      if (this.playing) this._emit('pause', 0);
    }
    _pointerLocation(e) {
      if (!this.canvas) return null;
      const r = this.canvas.getBoundingClientRect();
      if (!(r.width > 0 && r.height > 0)) return null;
      const localX = clamp(e.clientX-r.left, 0, r.width);
      const localY = clamp(e.clientY-r.top, 0, r.height);
      const player = this.split && localX >= r.width/2 ? 1 : 0;
      const width = this.split ? r.width/2 : r.width;
      const left = this.split ? player*width : 0;
      return {player, x:clamp((localX-left)/width*2-1,-1,1), y:clamp(localY/r.height*2-1,-1,1)};
    }
    _pointerMove(e) {
      if (!this.playing || !this.focused || this.destroyed) return;
      const point = this._pointerLocation(e); if (!point) return;
      this._setAim(point.player, point.x, point.y);
      const held = this.pointers.get(e.pointerId);
      if (held) {
        if (e.pointerType === 'mouse' && typeof e.buttons === 'number' && !(e.buttons & 1)) this.pointers.delete(e.pointerId);
        else held.player = point.player;
      }
      this._clearFireIfIdle();
    }
    _pointerDown(e) {
      if (e.button !== 0 || !this.playing || !this.focused || this.destroyed) return;
      const point = this._pointerLocation(e); if (!point) return;
      e.preventDefault();
      this._setAim(point.player, point.x, point.y);
      this.pointers.set(e.pointerId, {player:point.player});
      if (this.canvas.setPointerCapture) {try {this.canvas.setPointerCapture(e.pointerId);} catch (_) {}}
    }
    _pointerUp(e) {
      this.pointers.delete(e.pointerId);
      this._clearFireIfIdle();
    }
    _clearFireIfIdle() {
      this.players.forEach((player,i) => {
        const keyboard = keyboardMaps[i].fire.some(key => this._held(key));
        const pointer = [...this.pointers.values()].some(p => p.player === i);
        const slot = this.slots[i];
        const pad = slot && [0,7].some(button => slot.current[button] && !slot.blocked.has(button));
        if (!keyboard && !pointer && !pad) player.fire = false;
      });
    }
    _setAim(player, x, y) {
      const p = this.players[player];
      x = clamp(x,-1,1);y=clamp(y,-1,1);
      if (Math.abs(p.aimX-x)<1e-9 && Math.abs(p.aimY-y)<1e-9) return;
      p.aimX=x;p.aimY=y;this.onAim(player,x,y);
    }
    _cycle(player, direction) {
      this.players[player].food=(this.players[player].food+direction+3)%3;
      this._emit('cycleFood',player);
    }
    setFood(player, food) {
      if (!Number.isInteger(player) || player < 0 || player > 1) return;
      if (!Number.isInteger(food) || food < 0 || food > 2) return;
      this.players[player].food=food;
    }
    setSplit(value) {
      this.split=!!value;
      this.pointers.clear();
      this._clearFireIfIdle();
    }
    setPlaying(value) {
      value=!!value;
      if(this.playing===value)return;
      this.playing=value;this.epoch++;
      this.blockedKeys=new Set(this.keys);
      this.pointers.clear();
      this.slots.forEach(slot => {
        if(slot)slot.blocked=new Set(slot.current.map((v,i)=>v?i:-1).filter(i=>i>=0));
      });
      this.players.forEach(p=>{p.fire=false;p.precision=false;});
    }
    _pads() {
      try {
        return root.navigator && typeof root.navigator.getGamepads==='function'
          ? Array.from(root.navigator.getGamepads() || []).filter(p=>p && p.connected!==false) : [];
      } catch (_) {return [];}
    }
    update(dt) {
      if(this.destroyed)return;
      dt=Number.isFinite(dt)?clamp(dt,0,1):0;
      const available=this._pads();
      let disconnected=false;
      // Existing assignments survive changes to pad order and another pad's removal.
      this.slots.forEach((slot,player)=>{
        if(slot && !available.some(p=>p.index===slot.index && p.id===slot.id)) {
          disconnected=true;
          this.slots[player]=null;this.players[player].fire=false;this.players[player].precision=false;
          this._emit('disconnect',player);
        }
      });
      available.sort((a,b)=>a.index-b.index).forEach(pad=>{
        if(this.slots.some(slot=>slot && slot.index===pad.index && slot.id===pad.id))return;
        const player=this.slots.findIndex(slot=>slot===null);if(player<0)return;
        this.slots[player]={index:pad.index,id:pad.id,mapping:pad.mapping||'',current:[],previous:[],blocked:new Set()};
      });
      // Snapshot both controllers before dispatch: a mode change from player 1
      // must fence buttons held by player 2 in this same frame as well.
      this.slots.forEach(slot=>{
        if(!slot)return;
        const pad=available.find(p=>p.index===slot.index && p.id===slot.id);
        slot.previous=slot.current;
        slot.current=Array.from({length:Math.max(17,(pad.buttons||[]).length)},(_,i)=>down(pad,i));
        slot.blocked.forEach(i=>{if(!slot.current[i])slot.blocked.delete(i);});
        if(!this.focused || disconnected)slot.current.forEach((held,i)=>{if(held)slot.blocked.add(i);});
      });
      for(let player=0;player<2;player++) {
        const slot=this.slots[player];
        const pad=slot && available.find(p=>p.index===slot.index && p.id===slot.id);
        let stick={x:0,y:0}, padFire=false, precision=false;
        if(pad) {
          if(!this.focused) {
            slot.current.forEach((held,i)=>{if(held)slot.blocked.add(i);});
          } else {
            const pressed=i=>slot.current[i]&&!slot.previous[i]&&!slot.blocked.has(i);
            const held=i=>slot.current[i]&&!slot.blocked.has(i);
            const before=this.epoch;
            const actions=[[9,'pause'],[1,'back'],[12,'up'],[13,'down'],[14,'left'],[15,'right']];
            for(const [button,action] of actions) {
              if(pressed(button))this._emit(action,player);
              if(this.epoch!==before)break;
            }
            if(this.epoch===before && !this.playing && pressed(0))this._emit('confirm',player);
            if(this.epoch===before && this.playing) {
              for(const [button,direction] of [[2,-1],[3,1],[4,-1],[5,1]]) {
                if(pressed(button))this._cycle(player,direction);
                if(this.epoch!==before)break;
              }
            }
            if(this.playing && this.epoch===before) {
              const right=axisPair(pad,2,this.deadZone),left=axisPair(pad,0,this.deadZone);
              stick=Math.hypot(right.x,right.y)>0?right:left;
              padFire=held(0)||held(7);precision=held(6);
            }
          }
        }
        const p=this.players[player];
        if(!this.playing || !this.focused){p.fire=false;p.precision=false;continue;}
        const map=keyboardMaps[player];
        const any=list=>list.some(key=>this._held(key));
        let kx=Number(any(map.right))-Number(any(map.left));
        let ky=Number(any(map.down))-Number(any(map.up));
        const kl=Math.hypot(kx,ky);if(kl>1){kx/=kl;ky/=kl;}
        let dx=stick.x+kx,dy=stick.y+ky;
        const length=Math.hypot(dx,dy);if(length>1){dx/=length;dy/=length;}
        precision=precision || (player===0 && (this._held('ShiftLeft')||this._held('ShiftRight')));
        p.precision=precision;
        const speed=this.aimSpeed*(precision?.32:1)*((kx||ky)?1:this.stickSpeed);
        this._setAim(player,p.aimX+dx*speed*dt,p.aimY+dy*speed*dt);
        p.fire=padFire||any(map.fire)||[...this.pointers.values()].some(pointer=>pointer.player===player);
      }
    }
    getPlayer(player) {
      const p=this.players[player];
      return p?{aimX:p.aimX,aimY:p.aimY,fire:p.fire,precision:p.precision,food:p.food}:null;
    }
    getPads() {
      return this.slots.map((slot,player)=>({player,connected:!!slot,index:slot?slot.index:null,
        id:slot?slot.id:null,mapping:slot?slot.mapping:null}));
    }
    async rumble(player, strength=.35, duration=100) {
      if(this.destroyed)return false;
      const slot=this.slots[player];if(!slot)return false;
      const pad=this._pads().find(p=>p.index===slot.index && p.id===slot.id);if(!pad)return false;
      strength=Number.isFinite(strength)?clamp(strength,0,1):.35;
      duration=Number.isFinite(duration)?clamp(duration,0,1000):100;
      try {
        if(pad.vibrationActuator && typeof pad.vibrationActuator.playEffect==='function') {
          await pad.vibrationActuator.playEffect('dual-rumble',{startDelay:0,duration,
            weakMagnitude:strength,strongMagnitude:strength*.75});
          return true;
        }
        const actuator=pad.hapticActuators && pad.hapticActuators[0];
        if(actuator && typeof actuator.pulse==='function'){await actuator.pulse(strength,duration);return true;}
      } catch (_) {}
      return false;
    }
    destroy() {
      if(this.destroyed)return;
      this.destroyed=true;
      this.listeners.forEach(({target,type,fn})=>target.removeEventListener(type,fn));
      this.listeners.length=0;this.keys.clear();this.blockedKeys.clear();this.pointers.clear();
      this.slots=[null,null];this.players.forEach(p=>{p.fire=false;p.precision=false;});
    }
  }
  return SafariInput;
});

