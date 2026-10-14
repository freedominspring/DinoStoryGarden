/* Gobkit CC0 models; source/license details are in assets/models/LICENSE-AND-SOURCES.txt. */
(function (global) {
  'use strict';

  const species = Object.freeze([
    Object.freeze({ id: 'trex', name: 'T. rex', diet: 'carnivore', food: 'meat', scale: 1, height: 2.3, color: 0xe99642 }),
    Object.freeze({ id: 'triceratops', name: 'Triceratops', diet: 'herbivore', food: 'plants', scale: 1, height: 1.5, color: 0xa98957 }),
    Object.freeze({ id: 'ankylosaurus', name: 'Ankylosaurus', diet: 'herbivore', food: 'plants', scale: 1, height: 1.05, color: 0x89b85a })
  ]);
  const templates = new Map();
  let THREE, cloneSkeleton, loading;

  function infoFor(value) {
    const id = typeof value === 'string' ? value : value && value.id;
    return species.find(item => item.id === id) || species[0];
  }

  function decodeBase64(encoded) {
    const binary = global.atob(encoded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes.buffer;
  }

  /** Call once before create(). All assets are local embedded GLBs, with no fetch. */
  async function load(three, loaders) {
    if (loading) return loading;
    THREE = three || global.THREE;
    if (!THREE) throw new Error('SafariDinosaurs.load needs THREE.');
    const tools = loaders || global.SafariLoaders || {};
    cloneSkeleton = tools.SkeletonUtils && tools.SkeletonUtils.clone || tools.clone;
    loading = Promise.all(species.map(async info => {
      try {
        if (!tools.GLTFLoader || !cloneSkeleton) throw new Error('GLTFLoader and SkeletonUtils.clone are required.');
        const encoded = global.SAFARI_MODEL_DATA && global.SAFARI_MODEL_DATA[info.id];
        if (!encoded) throw new Error('Embedded model data was not loaded.');
        const loader = new tools.GLTFLoader();
        const gltf = await new Promise((resolve, reject) => loader.parse(decodeBase64(encoded), '', resolve, reject));
        const pick = name => gltf.animations.find(clip => clip.name.toLowerCase() === name);
        let idle = pick('idle'), walk = pick('walk');
        // Support an older Gobkit export that stored four actions in one timeline.
        if (!walk && gltf.animations.length === 1 && gltf.animations[0].duration >= 4.9) {
          idle = THREE.AnimationUtils.subclip(gltf.animations[0], 'idle', 0, 30, 24);
          walk = THREE.AnimationUtils.subclip(gltf.animations[0], 'walk', 90, 120, 24);
        }
        templates.set(info.id, { scene: gltf.scene, idle, walk });
        return { id: info.id, loaded: true, fallback: false };
      } catch (error) {
        // The safari remains playable if a browser cannot decode an embedded texture.
        return { id: info.id, loaded: false, fallback: true, error: String(error.message || error) };
      }
    }));
    return loading;
  }

  function mesh(geometry, color) {
    const object = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.9, flatShading: true }));
    object.castShadow = true;
    object.receiveShadow = true;
    return object;
  }

  // A small genuine 3D mesh fallback also makes the module usable without its GLBs.
  function fallback(info) {
    const model = new THREE.Group(), legs = [];
    const ball = (x, y, z, sx, sy, sz, color = info.color) => {
      const part = mesh(new THREE.SphereGeometry(1, 10, 7), color);
      part.position.set(x, y, z); part.scale.set(sx, sy, sz); model.add(part); return part;
    };
    const isRex = info.id === 'trex';
    ball(0, isRex ? 1.22 : 0.72, 0, 0.52, isRex ? 0.7 : 0.48, 0.92);
    const headY = isRex ? 1.96 : 0.92;
    ball(0, headY, 0.94, 0.46, 0.37, 0.6);
    ball(0, headY - 0.12, 1.13, 0.4, 0.14, 0.47, 0xe1dda2);
    [-1, 1].forEach(sign => {
      ball(sign * 0.41, headY + 0.12, 1.14, 0.09, 0.1, 0.08, 0xffffff);
      ball(sign * 0.47, headY + 0.12, 1.17, 0.035, 0.055, 0.045, 0x243449);
    });
    const tail = mesh(new THREE.ConeGeometry(0.32, 1.5, 8), info.color);
    tail.rotation.x = -Math.PI / 2; tail.position.set(0, isRex ? 1 : 0.62, -1.25); model.add(tail);
    (isRex ? [-0.3] : [-0.5, 0.5]).forEach(z => [-1, 1].forEach((sign, side) => {
      const leg = new THREE.Group(); leg.position.set(sign * 0.39, isRex ? 0.8 : 0.55, z);
      const shin = mesh(new THREE.CylinderGeometry(0.15, 0.18, isRex ? 0.65 : 0.4, 8), info.color);
      shin.position.y = isRex ? -0.31 : -0.2; leg.add(shin);
      const foot = mesh(new THREE.SphereGeometry(1, 8, 6), info.color);
      foot.scale.set(0.22, 0.12, 0.34); foot.position.set(0, isRex ? -0.68 : -0.46, 0.12); leg.add(foot);
      leg.userData.phase = side + (z > 0 ? 1 : 0); model.add(leg); legs.push(leg);
    }));
    if (isRex) [-1, 1].forEach(sign => ball(sign * 0.44, 1.4, 0.51, 0.1, 0.12, 0.27));
    if (info.id === 'triceratops') {
      ball(0, 1.1, 0.5, 0.73, 0.65, 0.12, 0xcabb8b);
      [-1, 1].forEach(sign => {
        const horn = mesh(new THREE.ConeGeometry(0.1, 0.58, 8), 0xffecc6);
        horn.rotation.x = 0.6; horn.position.set(sign * 0.3, 1.3, 1.25); model.add(horn);
      });
      const horn = mesh(new THREE.ConeGeometry(0.09, 0.26, 8), 0xffecc6);
      horn.position.set(0, 1.12, 1.49); model.add(horn);
    }
    if (info.id === 'ankylosaurus') {
      for (let z = -0.6; z <= 0.6; z += 0.4) for (const x of [-0.28, 0, 0.28]) {
        ball(x, 1.1 - Math.abs(x) * 0.25, z, 0.16, 0.16, 0.19, 0x687d4f);
      }
      ball(0, 0.61, -1.98, 0.38, 0.23, 0.27, 0x687d4f);
    }
    return { model, legs };
  }

  /** Returns a separate animated rig. Move/turn/scale the outer Group freely. */
  function create(value) {
    THREE = THREE || global.THREE;
    if (!THREE) throw new Error('Call SafariDinosaurs.load(THREE, loaders) before create().');
    const info = infoFor(value), template = templates.get(info.id);
    const group = new THREE.Group(), visual = new THREE.Group();
    group.name = 'safari-' + info.id; group.add(visual);
    const data = { info, visual, lastTime: null, mode: '', mixer: null, actions: {}, legs: [] };
    let model;
    if (template) {
      model = cloneSkeleton(template.scene);
      model.traverse(object => {
        if (object.isMesh) { object.castShadow = true; object.receiveShadow = true; object.frustumCulled = false; }
      });
      data.mixer = new THREE.AnimationMixer(model);
      for (const name of ['idle', 'walk']) if (template[name]) {
        data.actions[name] = data.mixer.clipAction(template[name]);
        data.actions[name].setLoop(THREE.LoopRepeat, Infinity);
      }
      if (data.actions.idle) { data.actions.idle.play(); data.mode = 'idle'; data.mixer.update(0); }
    } else {
      const simple = fallback(info); model = simple.model; data.legs = simple.legs;
    }
    visual.add(model);
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3());
    const scale = info.height / Math.max(size.y, 0.001);
    model.scale.multiplyScalar(scale);
    model.position.add(new THREE.Vector3(-center.x * scale, -box.min.y * scale, -center.z * scale));
    data.model = model;
    group.userData.safariDinosaur = data;
    group.userData.species = info.id;
    group.userData.height = info.height;
    group.userData.fallback = !template;
    return group;
  }

  /** time is elapsed seconds; speed is movement units/second. state may be a string
   *  or { name: 'idle'|'walk'|'eat'|'happy', reducedMotion: true }. */
  function animate(group, time, speed = 0, state = '') {
    const data = group && group.userData.safariDinosaur;
    if (!data || !Number.isFinite(time)) return;
    const dt = data.lastTime === null ? 0 : Math.max(0, Math.min(0.12, time - data.lastTime));
    data.lastTime = time;
    const name = typeof state === 'string' ? state : state && (state.name || state.state) || '';
    const reducedMotion = !!(state && typeof state === 'object' && state.reducedMotion);
    const moving = name === 'walk' || (Math.abs(speed) > 0.04 && name !== 'eat' && name !== 'happy');
    const next = moving && data.actions.walk ? 'walk' : 'idle';
    if (data.mixer) {
      if (next !== data.mode && data.actions[next]) {
        const previous = data.actions[data.mode], action = data.actions[next];
        action.reset().setEffectiveWeight(1).fadeIn(0.2).play();
        if (previous) previous.fadeOut(0.2);
        data.mode = next;
      }
      const action = data.actions[next];
      if (action) action.timeScale = moving ? Math.max(0.5, Math.min(1.7, Math.abs(speed) || 1)) : 0.7;
      data.mixer.update(dt);
    } else {
      const cycle = time * (4 + Math.min(Math.abs(speed), 3));
      data.legs.forEach(leg => { leg.rotation.x = moving ? Math.sin(cycle + leg.userData.phase * Math.PI) * 0.3 : 0; });
    }
    const visual = data.visual;
    visual.position.y = name === 'happy' && !reducedMotion ? Math.abs(Math.sin(time * 5)) * 0.09 : 0;
    visual.rotation.x = name === 'eat' ? 0.055 + Math.sin(time * 3) * 0.035 : 0;
    visual.rotation.z = name === 'happy' && !reducedMotion ? Math.sin(time * 4) * 0.035 : 0;
  }

  const api = { load, create, animate, species };
  global.SafariDinosaurs = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
