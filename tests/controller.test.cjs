'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const createController = require('../game/controller.js');

// Minimal local event targets test the actual UI module without requiring
// Chromium. These are software simulations, never physical controller tests.
function fixture(pads = [], android = true, saved = null) {
  function element() {
    const handlers = new Map(), classes = new Set();
    return {
      hidden: false,
      dataset: {},
      append(...children) { this.child = children.at(-1); },
      addEventListener(type, cb) { handlers.set(type, cb); },
      send(type, opts) {
        handlers.get(type)?.({stopPropagation(){}, preventDefault(){}, stopImmediatePropagation(){}, ...opts});
      },
      setAttribute(attr, value) { this[attr] = value; },
      classList: {
        toggle(name, on) { if (on) classes.add(name); else classes.delete(name); },
        contains(name) { return classes.has(name); }
      }
    };
  }
  const game = element();
  const settings = {rows:[], querySelector: () => null, insertBefore(row) { this.rows.push(row); }};
  const document = Object.assign(element(), {
    head:element(), body:element(), getElementById: id => id === 'game' ? game : id === 'settingsPanel' ? settings : null, createElement:element
  });
  let state = 'play', picnic = false, paused = false, picnicVisible;
  const win = Object.assign(element(), {
    navigator:{getGamepads: () => pads}, document,
    localStorage:{getItem(){return saved;}, setItem(k,v){assert.equal(k,'dino-controller-v1'); saved=v;}},
    MutationObserver: class {observe(){}},
    DINO_ANDROID:{getState:() => state},
    DinoPicnic:{
      isActive:() => picnic, isPaused:() => paused,
      setTouchVisible(value) {picnicVisible = value;}
    }
  });
  const api = createController(win, android);
  return {
    api, win, toggle:game.child, settings, saved:()=>saved,
    minimized:()=>document.body.classList.contains('dino-no-launch'),
    state(value){state = value; api.refresh();},
    picnic(play, pause = false){picnic = play; paused = pause; api.refresh(); return picnicVisible;}
  };
}

test('launch-connected Xbox auto-minimizes, touch or keyboard choice survives repeat detection and wake', () => {
  const xbox = {index:1, id:'Xbox Wireless Controller', connected:true, buttons:[]};
  const {toggle, win, api, minimized} = fixture([null, xbox]);
  assert.equal(minimized(), true);
  assert.equal(toggle.hidden, false);
  assert.equal(toggle.textContent, 'Show Touch Controls');
  toggle.send('click');
  assert.equal(toggle.textContent, 'Hide Touch Controls');
  win.send('gamepadconnected');
  win.send('blur');
  win.send('focus');
  win.document.send('visibilitychange');
  api.pads();
  assert.equal(minimized(), false);
  win.send('keydown', {code:'KeyT'});
  win.send('keydown', {code:'KeyT', repeat:true});
  assert.equal(minimized(), true);
  win.send('keydown', {code:'Enter', target:toggle});
  assert.equal(minimized(), false);
  xbox.connected = false;
  win.send('gamepaddisconnected');
  assert.equal(toggle.hidden, true);
  xbox.connected = true;
  win.send('gamepadconnected');
  assert.equal(minimized(), true);
});

test('native sessions persist across wake, survive unrelated hotplug and end on last Xbox removal', () => {
  const {api, toggle, minimized, win} = fixture();
  api.sync([[5,false]]);
  assert.equal(minimized(), false);
  api.sync([[5,false],[7,true]]);
  assert.equal(minimized(), true);
  toggle.send('click');
  api.sync([[7,true],[9,true]]);
  win.send('blur'); api.clear(); api.sync([[7,true],[9,true]]);
  api.sync([[9,true]]);
  assert.equal(minimized(), false);
  api.sync([[13,true]]);
  assert.equal(minimized(), true);
  api.sync([]);
  assert.equal(minimized(), false);
  assert.equal(toggle.hidden, true);
  assert.deepEqual(api.pads(), []);
});

test('View has a single activation per press and only during active play', () => {
  const {api, toggle, state, minimized, picnic} = fixture();
  api.sync([[4,true]]);
  api.key(4, 8, true);
  api.pads(); api.pads();
  assert.equal(minimized(), false);
  api.key(4, 8, false); api.pads();
  state('pause');
  assert.equal(toggle.hidden, true);
  api.key(4, 8, true); api.pads();
  state('play'); api.pads();
  assert.equal(minimized(), false);
  api.key(4, 8, false); api.pads();
  api.key(4, 8, true); api.key(4, 8, false); api.pads();
  assert.equal(minimized(), true);
  assert.equal(picnic(true), false);
  assert.equal(toggle.classList.contains('in-picnic'), true);
  assert.equal(minimized(), false);
  picnic(true,true);
  assert.equal(toggle.hidden, true);
  picnic(true);
  toggle.send('click');
  assert.equal(picnic(true), true);
  toggle.send('click');
  api.sync([]);
  assert.equal(picnic(true), true);
  assert.equal(toggle.hidden, true);
});

test('native adapter normalizes buttons, trigger and HAT axes, latches quick taps and clears sticky motion', () => {
  const {api, win} = fixture();
  api.sync([[7,true]]);
  api.key(7, 0, true);
  api.key(7, 0, false);
  assert.equal(api.pads()[0].buttons[0].pressed, true);
  assert.equal(api.pads()[0].buttons[0].pressed, false);
  api.move(7, [.6, -.8, 0, 0, 1, -1, 0, .85]);
  api.key(7, 15, true);
  const pad = api.pads()[0];
  assert.deepEqual(pad.axes, [.6,-.8,0,0]);
  assert.equal(pad.buttons[12].pressed && pad.buttons[15].pressed && pad.buttons[7].pressed, true);
  api.move(7,[0,0,0,0,0,0,0,0]);
  assert.equal(api.pads()[0].buttons[15].pressed, true);
  assert.equal(api.pads()[0].buttons[7].pressed, false);
  api.key(7, 1, true);
  win.send('blur');
  assert.equal(api.pads()[0].buttons.some(button => button.pressed), false);
  assert.deepEqual(api.pads()[0].axes,[0,0,0,0]);
});

test('native snapshot is authoritative and browsers without a Gamepad API retain touch', () => {
  const {api, minimized, win} = fixture([{index: 5, id:'045e-02fd', buttons:[]}]);
  assert.equal(minimized(), true);
  api.sync([]);
  assert.equal(minimized(), false);
  assert.deepEqual(api.pads(), []);
  const fresh = fixture();
  fresh.win.navigator.getGamepads = () => {throw new Error('blocked')};
  assert.deepEqual(fresh.api.pads(),[]);
  assert.equal(fresh.minimized(),false);
});

test('Windows keeps overlay intact and tuning persists independently of Garden progress', () => {
  const {api, toggle, settings, saved} = fixture([{index:1,id:'Xbox',buttons:[]}],false);
  assert.equal(api.pads().length, 1);
  assert.equal(toggle, undefined);
  assert.equal(api.calibrateAxis(-.19), 0);
  assert.equal(api.calibrateAxis(-1), -1);
  assert.equal(api.calibrateAxis(NaN), 0);
  const [sens, zone] = settings.rows.map(row => row.child);
  sens.value = '1.35'; sens.send('change');
  zone.value = '0.32'; zone.send('change');
  assert.equal(api.calibrateAxis(.31),0);
  assert.equal(api.calibrateAxis(.99),1);
  assert.equal(api.calibrateAxis(-.99),-1);
  const fresh = fixture([], true, saved());
  assert.equal(fresh.api.calibrateAxis(.28), 0);
  assert.equal(fresh.api.calibrateAxis(-.91), -1);
  const invalid = fixture([], true, '{"deadZone":1,"sensitivity":0}');
  assert.equal(invalid.api.calibrateAxis(1), 1);
  assert.equal(invalid.api.calibrateAxis(.15), 0);
});

test('Safari calibration filters drift on both sticks and keeps keyboard aiming independent', () => {
  const SafariInput = require('../game/safari/input.js');
  function sample({zone=.15, speed=1, x=0, keyboard=false, right=false}) {
    const input=new SafariInput();
    input.deadZone=zone;
    input.stickSpeed=speed;
    input._pads=()=>[{id:'simulated',index:0,connected:true,buttons:[],axes:right?[0,0,x,0]:[x,0,0,0]}];
    input.update(0);
    input.setPlaying(true);
    if(keyboard) input.keys.add('KeyD');
    input.update(.1);
    const position=input.getPlayer(0).aimX;
    input.destroy();
    return position;
  }
  assert.equal(sample({x:.14}),0);
  assert.equal(sample({x:.3,zone:.32,right:true}),0);
  assert.ok(sample({x:.14,zone:.1})>0);
  assert.ok(sample({x:.5,speed:1.35,right:true})>sample({x:.5,speed:.75}));
  assert.equal(sample({keyboard:true,speed:.75}),sample({keyboard:true,speed:1.35}));
});
