/* A short sprite celebration. Logical canvas coordinates are 1280 by 720.
 * The parent owns the canvas DPR transform, pause state, and sound.
 * T. rex atlas: three costume columns and three dance poses.
 * Reward atlas: three species columns and three poses, with measured crop bounds.
 */
(function (root, factory) {
  'use strict';
  const DinoParty = factory();
  root.DinoParty = DinoParty;
  if (typeof module === 'object' && module.exports) module.exports = DinoParty;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const WIDTH = 1280, HEIGHT = 720, TAU = Math.PI * 2;
  const CENTER_X = 640, CENTER_Y = 367, SPRITE_SIZE = 440;
  const BEAT = 0.28, DANCE_DELAY = 0.4;
  const COLORS = ['#efb957', '#8dbb82', '#df947e', '#faf0ba', '#8bbdc1'];
  const SPECIES = Object.freeze([
    Object.freeze({ id: 'trex', label: 'T. rex', cue: 'It’s a T. rex!', audioId: 'reward.species.trex' }),
    Object.freeze({ id: 'triceratops', label: 'Triceratops', cue: 'It’s a triceratops!', audioId: 'reward.species.triceratops' }),
    Object.freeze({ id: 'stegosaurus', label: 'Stegosaurus', cue: 'It’s a stegosaurus!', audioId: 'reward.species.stegosaurus' }),
    Object.freeze({ id: 'brontosaurus', label: 'Brontosaurus', cue: 'It’s a brontosaurus!', audioId: 'reward.species.brontosaurus' }),
    Object.freeze({ id: 'parasaurolophus', cell: 0, label: 'Parasaurolophus', cue: 'It’s a parasaurolophus!', audioId: 'reward.species.parasaurolophus' }),
    Object.freeze({ id: 'ankylosaurus', cell: 1, label: 'Ankylosaurus', cue: 'It’s an ankylosaurus!', audioId: 'reward.species.ankylosaurus' }),
    Object.freeze({ id: 'spinosaurus', cell: 2, label: 'Spinosaurus', cue: 'It’s a spinosaurus!', audioId: 'reward.species.spinosaurus' }),
    Object.freeze({ id: 'velociraptor', cell: 3, label: 'Velociraptor', cue: 'It’s a velociraptor!', audioId: 'reward.species.velociraptor' })
  ]);
  // Source rectangles measured against the canonical 1254 x 1254 PNG. The
  // generated rows are not perfectly equidistant, so blind thirds clip feet.
  // Ten transparent pixels around each silhouette retain soft antialiased edges.
  const REWARD_FRAMES = Object.freeze({
    triceratops: [[76, 53, 297, 381], [80, 453, 323, 386], [87, 849, 302, 379]],
    stegosaurus: [[432, 80, 360, 353], [441, 472, 374, 363], [439, 876, 359, 349]],
    brontosaurus: [[856, 17, 341, 414], [863, 431, 326, 402], [861, 833, 327, 395]]
  });
  const POSES = [
    [0, 1, 0, 2], // Stomp.
    [1, 0, 2, 0], // Wiggle.
    [1, 1, 2, 2], // Disco.
    [0, 1, 0, 2], // Hop.
    [0, 1, 2, 0]  // Twirl.
  ];
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  const smooth = value => { const t = clamp(value, 0, 1); return t * t * (3 - 2 * t); };

  function ellipse(ctx, x, y, rx, ry, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
    ctx.fill();
  }

  function roundedRect(ctx, x, y, width, height, radius, color) {
    const r = Math.min(radius, width / 2, height / 2);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + width, y, x + width, y + height, r);
    ctx.arcTo(x + width, y + height, x, y + height, r);
    ctx.arcTo(x, y + height, x, y, r);
    ctx.arcTo(x, y, x + width, y, r);
    ctx.closePath();
    ctx.fill();
  }

  function musicNote(ctx, x, y, size, angle, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.strokeStyle = color;
    ctx.lineWidth = size * 0.12;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -size);
    ctx.lineTo(size * 0.48, -size * 0.8);
    ctx.stroke();
    ellipse(ctx, -size * 0.19, size * 0.02, size * 0.28, size * 0.18, color);
    ctx.restore();
  }

  class DinoParty {
    constructor(canvas, options = {}) {
      if (!canvas || typeof canvas.getContext !== 'function') {
        throw new TypeError('DinoParty needs a canvas.');
      }
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      if (!this.ctx) throw new Error('A 2D canvas context is required.');
      this.getImage = typeof options.getImage === 'function' ? options.getImage : () => null;
      this.getRewardImage = typeof options.getRewardImage === 'function' ? options.getRewardImage : () => null;
      this.getFriends = typeof options.getFriends === 'function' ? options.getFriends : () => null;
      this.getReducedMotion = typeof options.getReducedMotion === 'function' ? options.getReducedMotion : () => false;
      this.duration = options.duration === undefined ? 3.05 : options.duration;
      this.active = false;
      this.elapsed = 0;
      this.variant = 0;
      this.dance = 0;
      this.frame = 0;
      this.species = 'trex';
      this._lastSpecies = -1;
      this._lastChoice = -1;
      this._confetti = [];
      this.canvas.hidden = true;
    }

    get duration() { return this._duration; }

    set duration(value) {
      if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
        throw new RangeError('Celebration duration must be a positive number of seconds.');
      }
      this._duration = value;
    }

    start() {
      // Shuffle bags let every friend visit once in eight wins. Check both
      // atlases each round, even for legacy pages without a picnic sheet.
      const loaded = im => !!im && (im.naturalWidth || im.width) > 0 &&
        (im.naturalHeight || im.height) > 0 && im.complete !== false;
      const count = loaded(this.getRewardImage()) ? (loaded(this.getFriends()) ? SPECIES.length : 4) : 1;
      if (!this._bag?.length || count !== this._count) {
        this._count = count;
        this._bag = Array.from({length:count}, (_,i)=>i);
      }
      const choices = this._bag.filter(i=>i !== this._lastSpecies || this._bag.length===1);
      const speciesIndex = choices[Math.floor(Math.random()*choices.length)];
      this._bag.splice(this._bag.indexOf(speciesIndex),1);
      this._lastSpecies = speciesIndex;
      this.species = SPECIES[speciesIndex].id;
      // Select among all 15 pairs, excluding the preceding pair after the first.
      // On the new species, variant varies the party palette, not their anatomy.
      let choice = Math.floor(Math.random() * (this._lastChoice < 0 ? 15 : 14));
      if (this._lastChoice >= 0 && choice >= this._lastChoice) choice += 1;
      this._lastChoice = choice;
      this.variant = Math.floor(choice / 5);
      this.dance = choice % 5;
      this.elapsed = 0;
      this.frame = 0;
      this.active = true;
      this._confetti = Array.from({ length: 38 }, (_, index) => ({
        x: CENTER_X + (Math.random() - 0.5) * 260,
        y: 248 + Math.random() * 55,
        vx: (Math.random() - 0.5) * 215,
        vy: -70 - Math.random() * 95,
        size: 4 + Math.random() * 5,
        angle: Math.random() * TAU,
        spin: (Math.random() - 0.5) * 3,
        delay: 0.34 + Math.random() * 0.3,
        color: COLORS[index % COLORS.length],
        shape: index % 3
      }));
      this.canvas.hidden = false;
      if (typeof this.canvas.setAttribute === 'function') {
        this.canvas.setAttribute('aria-label', SPECIES[speciesIndex].label + ' dances to celebrate your win');
      }
      return this.getState();
    }

    update(dt) {
      if (typeof dt !== 'number' || !Number.isFinite(dt) || dt < 0) {
        throw new RangeError('Celebration dt must be a finite nonnegative number.');
      }
      if (!this.active) return;
      this.elapsed = Math.min(this.duration, this.elapsed + dt);
      this.frame = this._pose(Boolean(this.getReducedMotion()));
      if (this.elapsed >= this.duration) this.clear();
    }

    clear() {
      this.active = false;
      this.ctx.clearRect(0, 0, WIDTH, HEIGHT);
      this.canvas.hidden = true;
    }

    getState() {
      const species = SPECIES.find(item => item.id === this.species) || SPECIES[0];
      return {
        active: this.active, elapsed: this.elapsed, duration: this.duration,
        variant: this.variant, dance: this.dance, frame: this.frame,
        species: species.id, speciesLabel: species.label, speciesCue: species.cue, audioId: species.audioId
      };
    }

    _pose(reduced) {
      if (this.elapsed < DANCE_DELAY) return 0;
      const time = this.elapsed - DANCE_DELAY;
      if (reduced) return [0, 1, 0, 2][Math.floor(time / 0.72) % 4];
      return POSES[this.dance][Math.floor(time / BEAT) % 4];
    }

    _movement(reduced) {
      const time = Math.max(0, this.elapsed - DANCE_DELAY);
      const phase = time * TAU / (BEAT * 2);
      const motion = { x: 0, y: 0, angle: 0, sx: 1, sy: 1 };
      if (reduced || this.elapsed < DANCE_DELAY) return motion;
      if (this.dance === 0) {
        const stomp = Math.abs(Math.sin(phase));
        motion.x = Math.sin(phase / 2) * 9;
        motion.y = -stomp * 13;
        motion.angle = Math.sin(phase / 2) * 0.045;
        motion.sx = 1 + (1 - stomp) * 0.035;
        motion.sy = 1 - (1 - stomp) * 0.025;
      } else if (this.dance === 1) {
        motion.x = Math.sin(phase) * 20;
        motion.angle = Math.sin(phase) * 0.14;
        motion.sx = 1 + Math.cos(phase * 2) * 0.025;
      } else if (this.dance === 2) {
        motion.x = Math.sin(phase / 2) * 34;
        motion.y = -Math.abs(Math.sin(phase)) * 7;
        motion.angle = Math.sin(phase / 2) * 0.15;
      } else if (this.dance === 3) {
        motion.y = -Math.abs(Math.sin(phase / 2)) * 62;
        motion.angle = Math.sin(phase / 2) * 0.07;
        motion.sx = 1 - Math.abs(Math.sin(phase / 2)) * 0.04;
        motion.sy = 1 + Math.abs(Math.sin(phase / 2)) * 0.035;
      } else {
        // One readable full turn, centered on the body rather than the feet.
        motion.angle = TAU * smooth((time - 0.28) / 1.48);
        motion.y = -Math.sin(clamp((time - 0.28) / 1.48, 0, 1) * Math.PI) * 23;
      }
      return motion;
    }

    _drawStage(alpha, reduced) {
      const ctx = this.ctx;
      ctx.save();
      ctx.globalAlpha = alpha;
      const glow = ctx.createRadialGradient(CENTER_X, 370, 100, CENTER_X, 370, 330);
      glow.addColorStop(0, '#fff7dbbb');
      glow.addColorStop(0.72, '#fff7db50');
      glow.addColorStop(1, '#fff7db00');
      ctx.fillStyle = glow;
      ctx.fillRect(270, 65, 740, 610);
      roundedRect(ctx, 417, 574, 446, 39, 20, '#b2ca98cc');
      roundedRect(ctx, 422, 570, 436, 27, 16, '#fff1c8ed');
      ellipse(ctx, CENTER_X, 578, 152, 13, '#74936935');
      for (let i = 0; i < 5; i += 1) {
        const side = i % 2 ? 1 : -1;
        const y = 238 + i * 58;
        const drift = reduced ? 0 : Math.sin(this.elapsed * 2.2 + i) * 8;
        musicNote(ctx, CENTER_X + side * (215 + (i % 3) * 20), y + drift,
          23 + (i % 2) * 4, side * 0.16, COLORS[(i + this.variant) % COLORS.length]);
      }
      ctx.restore();
    }

    _drawConfetti(alpha, reduced) {
      const ctx = this.ctx;
      const pieces = reduced ? this._confetti.slice(0, 8) : this._confetti;
      for (const piece of pieces) {
        const age = this.elapsed - piece.delay;
        if (age < 0) continue;
        const x = reduced ? piece.x + piece.vx * 0.85 : piece.x + piece.vx * age;
        const y = reduced ? piece.y + 30 : piece.y + piece.vy * age + 68 * age * age;
        ctx.save();
        ctx.globalAlpha = alpha * (reduced ? 0.58 : 0.82) * smooth(age / 0.18);
        ctx.translate(x, y);
        ctx.rotate(piece.angle + (reduced ? 0 : piece.spin * age));
        if (piece.shape === 0) {
          ellipse(ctx, 0, 0, piece.size * 0.55, piece.size * 0.55, piece.color);
        } else {
          roundedRect(ctx, -piece.size / 2, -piece.size / 2,
            piece.size, piece.size * (piece.shape === 1 ? 1.7 : 0.6), 2, piece.color);
        }
        ctx.restore();
      }
    }

    _drawFallback() {
      // Keep the celebration friendly and readable while its image loads.
      const ctx = this.ctx;
      const colors = ['#7eaf68', '#d996af', '#dfab66'];
      const color = colors[this.variant];
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(-45, 102);
      ctx.quadraticCurveTo(-155, 148, -173, 70);
      ctx.quadraticCurveTo(-102, 106, -71, 15);
      ctx.closePath();
      ctx.fill();
      ellipse(ctx, -6, 49, 77, 110, color);
      roundedRect(ctx, -63, 129, 45, 50, 17, color);
      roundedRect(ctx, 23, 129, 46, 50, 17, color);
      roundedRect(ctx, -56, -143, 155, 119, 39, color);
      roundedRect(ctx, 35, -98, 95, 55, 24, color);
      ellipse(ctx, -2, 59, 43, 64, '#e9edbc');
      roundedRect(ctx, 47, 10, 47, 20, 10, color);
      ellipse(ctx, 45, -111, 13, 17, '#fff9df');
      ellipse(ctx, 49, -110, 5, 8, '#294f40');
      ctx.strokeStyle = '#476747'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(92, -70, 18, 0.25, 2.2); ctx.stroke();
    }

    _drawSpeciesLabel(alpha) {
      const ctx = this.ctx;
      const species = SPECIES.find(item => item.id === this.species) || SPECIES[0];
      ctx.save();
      ctx.globalAlpha = alpha;
      roundedRect(ctx, 445, 610, 390, 77, 20, '#fff9e9f2');
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#275f4b';
      ctx.font = 'bold 28px Trebuchet MS, sans-serif';
      ctx.fillText(species.label, CENTER_X, 635);
      ctx.fillStyle = '#557661';
      ctx.font = '18px Trebuchet MS, sans-serif';
      ctx.fillText(species.cue, CENTER_X, 665);
      ctx.restore();
    }

    draw() {
      const ctx = this.ctx;
      ctx.clearRect(0, 0, WIDTH, HEIGHT);
      if (!this.active) return;
      const reduced = Boolean(this.getReducedMotion());
      this.frame = this._pose(reduced);
      const entrance = clamp(this.elapsed / Math.min(0.35, this.duration * 0.2), 0, 1);
      const exit = clamp((this.duration - this.elapsed) / Math.min(0.48, this.duration * 0.25), 0, 1);
      const alpha = smooth(entrance) * smooth(exit);
      const pop = reduced ? 1 : 0.7 + 0.3 * smooth(entrance) + Math.sin(entrance * Math.PI) * 0.1;
      this._drawStage(alpha, reduced);
      this._drawConfetti(alpha, reduced);

      const motion = this._movement(reduced);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(CENTER_X + motion.x, CENTER_Y + motion.y);
      ctx.rotate(motion.angle);
      ctx.scale(pop * motion.sx, pop * motion.sy);
      const cell = SPECIES[this._lastSpecies]?.cell;
      const image = cell != null ? this.getFriends() : this.species === 'trex' ? this.getImage() : this.getRewardImage();
      const width = image && (image.naturalWidth || image.width);
      const height = image && (image.naturalHeight || image.height);
      if (image && width > 0 && height > 0 && image.complete !== false) {
        if (this.species === 'trex') {
          const cellWidth = width / 3, cellHeight = height / 3;
          ctx.drawImage(image, this.variant * cellWidth, this.frame * cellHeight,
            cellWidth, cellHeight, -SPRITE_SIZE / 2, -SPRITE_SIZE / 2, SPRITE_SIZE, SPRITE_SIZE);
        } else if (cell != null) {
          // Each friend occupies one alpha cell. The five dances animate the
          // whole pose, with a playful change of direction on alternate beats.
          if (!reduced && this.frame===2 && this.dance===1) ctx.scale(-1,1);
          ctx.drawImage(image,(cell%2)*width/2,Math.floor(cell/2)*height/2,
            width/2,height/2,-205,-205,410,410);
        } else {
          const frames = REWARD_FRAMES[this.species], frame = frames[this.frame];
          const scale = 420 / Math.max(...frames.map(rect => rect[3]));
          const drawWidth = frame[2] * scale, drawHeight = frame[3] * scale;
          ctx.drawImage(image, frame[0] * width / 1254, frame[1] * height / 1254,
            frame[2] * width / 1254, frame[3] * height / 1254,
            -drawWidth / 2, SPRITE_SIZE / 2 - drawHeight, drawWidth, drawHeight);
        }
      } else {
        this._drawFallback();
      }
      ctx.restore();
      this._drawSpeciesLabel(alpha);
    }
  }

  Object.defineProperty(DinoParty, 'species', { value: SPECIES, enumerable: true });
  return DinoParty;
});
