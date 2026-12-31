/* The Android shell sends snapshots, not commands to play the game. Both
 * modes consume the same standard Gamepad layout as a desktop browser.
 * Stick tuning is separate from story progress. Visibility is session-only. */
(function (global, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else global.DinoController = factory(global,
    global.DINO_ANDROID_APP === true || new URLSearchParams(global.location.search).has('android'));
})(globalThis, function createController(win, android) {
  'use strict';
  const doc = win.document;
  let toggle, activeMode = '', overlayVisible = true, wasViewDown = false;
  let connected = new Set(), native = false, appliedPicnic;
  const devices = new Map();
  const storageKey = 'dino-controller-v1';
  const choices = [
    ['sensitivity', 'Stick sensitivity', [[.75, 'Gentle'], [1, 'Normal'], [1.35, 'Fast']]],
    ['deadZone', 'Stick dead zone', [[.1, 'Small'], [.19, 'Medium'], [.32, 'Large']]]
  ];
  const tuning = {sensitivity:1, deadZone:.19};
  try {
    const saved = JSON.parse(win.localStorage.getItem(storageKey));
    for (const [key, , options] of choices) {
      if (options.some(([value]) => value === saved?.[key])) tuning[key] = saved[key];
    }
  } catch (_) { /* Storage may be unavailable. All controls still work. */ }

  // Normalize the remaining travel smoothly after ignoring stick drift.
  function calibrateAxis(value) {
    if (!Number.isFinite(value) || Math.abs(value) <= tuning.deadZone) return 0;
    const travel = (Math.abs(value) - tuning.deadZone) / (1 - tuning.deadZone);
    return Math.sign(value) * Math.min(1, travel * tuning.sensitivity);
  }
  function addSettings() {
    const panel = doc.getElementById('settingsPanel');
    if (!panel) return;
    const before = panel.querySelector('.parent-tip');
    for (const [key, label, options] of choices) {
      const row = doc.createElement('label');
      row.className = 'setting-row pad-setting';
      const title = doc.createElement('strong');
      title.textContent = label;
      title.dataset.audioId = 'UI.pad.' + key;
      const select = doc.createElement('select');
      select.id = 'pad-' + key;
      for (const [value, text] of options) {
        const option = doc.createElement('option');
        option.textContent = text;
        option.value = String(value);
        option.dataset.audioId = 'UI.pad.' + text.toLowerCase();
        select.append(option);
      }
      select.value = String(tuning[key]);
      select.addEventListener('change', () => {
        tuning[key] = Number(select.value);
        try { win.localStorage.setItem(storageKey, JSON.stringify(tuning)); } catch (_) {}
      });
      row.append(title, select);
      panel.insertBefore(row, before);
    }
  }

  const xboxId = id => /x[ -]?box|xinput|vendor[: ]+0*45e\b|\b045e[-:]/i.test(id);
  const button = value => ({value, pressed: value > 0.5, touched: value > 0});
  function newPad(id, xbox) {
    const buttons = Array.from({length: 17}, () => button(0));
    return {
      id, xbox, held: new Set(), latched: new Set(), analog: new Map(),
      pad: {id: xbox ? 'Xbox' : 'Android gamepad', index: id, connected: true,
            mapping: 'standard', buttons, axes: [0, 0, 0, 0]}
    };
  }

  function reconcile(ids) {
    const next = new Set(ids);
    // Repeated detections (focus, resume, or another device) must never
    // undo a player's choice while any previous Xbox remains connected.
    if (next.size === 0 || !ids.some(id => connected.has(id))) {
      overlayVisible = next.size === 0;
      wasViewDown = false;
    }
    connected = next;
    refresh();
  }

  function sync(snapshot) {
    native = true;
    const live = new Set();
    for (const [id, xbox] of snapshot) {
      live.add(id);
      if (devices.get(id)?.xbox !== xbox) devices.set(id, newPad(id, xbox));
    }
    for (const id of devices.keys()) if (!live.has(id)) devices.delete(id);
    reconcile(snapshot.filter(pair => pair[1]).map(pair => pair[0]));
  }
  function clear() {
    for (const [id, d] of devices) devices.set(id, newPad(id, d.xbox));
    wasViewDown = false;
  }
  function key(id, index, down) {
    const d = devices.get(id);
    if (!d || index < 0 || index >= d.pad.buttons.length) return;
    if (down) {
      // A short down/up pair between two game frames is still one press.
      if (!d.held.has(index)) d.latched.add(index);
      d.held.add(index);
    } else d.held.delete(index);
  }
  function move(id, values) {
    const d = devices.get(id);
    if (!d) return;
    d.pad.axes = values.slice(0, 4);
    const [, , , , x, y, left, right] = values;
    for (const [index, value] of [[6, left], [7, right], [12, -y], [13, y], [14, -x], [15, x]]) {
      if (value > 0.5 && !(d.analog.get(index) > 0.5)) d.latched.add(index);
      d.analog.set(index, Math.max(0, value));
    }
  }
  function nativePad(d) {
    const buttons = d.pad.buttons;
    for (let i = 0; i < buttons.length; i++) {
      const value = d.held.has(i) || d.latched.has(i) ? 1 : d.analog.get(i) || 0;
      if (buttons[i].value !== value) buttons[i] = button(value);
    }
    d.latched.clear();
    return d.pad;
  }
  function browserPads() {
    try { return Array.from(win.navigator.getGamepads?.() || []).filter(p => p && p.connected !== false); }
    catch (_) { return []; }
  }
  function detectBrowser(list = browserPads()) {
    if (native) return;
    const ids = list.filter(p => xboxId(p.id)).map(p => p.index);
    if (ids.length !== connected.size || ids.some(id => !connected.has(id))) reconcile(ids);
  }
  function pads() {
    const list = native ? Array.from(devices.values(), nativePad) : browserPads();
    if (!android) return list;
    if (!native) detectBrowser(list);
    // Both Garden and Picnic poll this function once per frame. Xbox View
    // toggles only on an edge, so holding it cannot flicker the overlay.
    const down = list.some(p => p.buttons?.[8]?.pressed);
    if (down && !wasViewDown) flip();
    wasViewDown = down;
    return list;
  }

  function refresh() {
    if (!toggle) return;
    const picnic = win.DinoPicnic;
    const playingPicnic = picnic?.isActive();
    activeMode = playingPicnic ? (picnic.isPaused() ? '' : 'picnic')
      : win.DINO_ANDROID?.getState() === 'play' ? 'garden' : '';
    if (!playingPicnic) appliedPicnic = undefined;
    else if (appliedPicnic !== overlayVisible) {
      appliedPicnic = overlayVisible;
      picnic.setTouchVisible(overlayVisible);
    }
    doc.body.classList.toggle('dino-no-launch', activeMode === 'garden' && !overlayVisible);
    const hidden = !connected.size || !activeMode;
    if (toggle.hidden !== hidden) toggle.hidden = hidden;
    if (hidden) return;
    toggle.classList.toggle('in-picnic', activeMode === 'picnic');
    const text = overlayVisible ? 'Hide Touch Controls' : 'Show Touch Controls';
    if (toggle.textContent !== text) {
      toggle.textContent = text;
      toggle.dataset.audioId = overlayVisible ? 'UI.touch.hide' : 'UI.touch.show';
      toggle.setAttribute('aria-expanded', String(overlayVisible));
      toggle.title = text + ' · Xbox View / T';
    }
  }

  function flip() {
    if (!activeMode || !connected.size) return;
    overlayVisible = !overlayVisible;
    refresh();
  }

  function mount() {
    const game = doc.getElementById('game');
    if (!game || toggle) return;
    addSettings();
    const css = doc.createElement('style');
    css.textContent = `
      #settingsPanel { max-height:680px; overflow-y:auto; overscroll-behavior:contain; scroll-padding:16px }
      body:not(.phone-layout) #settingsPanel .setting-row { padding:10px 0 }
      .phone-layout #settingsPanel .setting-row { min-height:104px; padding:4px 0 }
      .dino-no-launch #playUI .launch-controls { display:none !important }
      #touchControlsToggle {
        position:absolute;right:28px;bottom:26px;z-index:48;
        width:250px;height:84px;padding:6px 20px;
        background:#fff9df;color:#154e46;border:3px solid #24705a;border-radius:26px;
        box-shadow:0 5px 0 #18594c;touch-action:manipulation;
        font-size:25px;font-weight:900;line-height:1.08;text-align:center
      }
      #touchControlsToggle.in-picnic {right:126px;top:16px;bottom:auto;height:78px}
      #touchControlsToggle:focus-visible {outline:5px solid #ffb23e;outline-offset:3px}
      #touchControlsToggle:active {transform:translateY(3px);box-shadow:0 2px 0 #18594c}
      #touchControlsToggle[hidden] {display:none !important}
    `;
    doc.head.append(css);
    if (!android) return;
    toggle = doc.createElement('button');
    toggle.id = 'touchControlsToggle';
    toggle.type = 'button';
    toggle.hidden = true;
    toggle.setAttribute('aria-keyshortcuts', 'T');
    toggle.addEventListener('pointerdown', event => event.stopPropagation());
    toggle.addEventListener('click', event => {
      event.stopPropagation();
      flip();
      // A pointer click must not steal Space from Garden or Picnic.
      if (event.detail > 0) toggle.blur();
    });
    game.append(toggle);
    // Observe visibility only. Animation classes and counters update every
    // frame, and their mutations must not cause another render.
    new win.MutationObserver(refresh).observe(game, {attributes: true, subtree: true, attributeFilter: ['hidden']});
    win.addEventListener('keydown', event => {
      if (toggle.hidden || event.ctrlKey || event.altKey || event.metaKey) return;
      const activation = event.target === toggle && (event.code === 'Space' || event.code === 'Enter');
      if (!activation && event.code !== 'KeyT' && event.key?.toLowerCase() !== 't') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!event.repeat) flip();
    }, true);
    win.addEventListener('blur', clear);
    for (const name of ['focus', 'pageshow', 'gamepadconnected', 'gamepaddisconnected']) {
      win.addEventListener(name, () => { detectBrowser(); refresh(); });
    }
    doc.addEventListener('visibilitychange', () => {
      if (doc.hidden) clear();
      else { detectBrowser(); refresh(); }
    });
    detectBrowser();
    refresh();
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', mount, {once:true});
  else mount();
  return Object.freeze({sync, key, move, clear, pads, refresh, calibrateAxis});
});
