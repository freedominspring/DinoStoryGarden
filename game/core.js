/* Dino Story Garden: deterministic rotating-target mechanics.
 * Browser: globalThis.DinoCore. Node tests: require('./core.js').
 * Angles use canvas coordinates: x = cos(angle), y = sin(angle).
 */
(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.DinoCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const TAU = Math.PI * 2;
  const TARGET_ANGLE = Math.PI / 2;
  const HIT_EXCLUSION = (8 * Math.PI) / 180;
  const SHOT_COOLDOWN = 0.18;
  const ASSIST_SECONDS = 4;
  const ASSIST_MULTIPLIER = 0.5;
  const MAX_STEP = 1 / 120;
  const MAX_UPDATE_SECONDS = 60;
  const EPSILON = 1e-10;

  function finiteNumber(value, name) {
    if (typeof value !== "number" || !Number.isFinite(value)) {
      throw new TypeError(name + " must be a finite number.");
    }
    return value;
  }

  function positiveNumber(value, name) {
    finiteNumber(value, name);
    if (value <= 0) throw new RangeError(name + " must be positive.");
    return value;
  }

  function normalizeAngle(angle) {
    finiteNumber(angle, "angle");
    return ((angle % TAU) + TAU) % TAU;
  }

  function angleDistance(first, second) {
    const distance = Math.abs(normalizeAngle(first) - normalizeAngle(second));
    return Math.min(distance, TAU - distance);
  }

  // isBlocked(angle, sectors) checks forbidden sectors only.
  // isBlocked(angle, hits, sectors, exclusion = HIT_EXCLUSION) also checks hits.
  // Sector width is its FULL width. Both edges count as blocked.
  function isBlocked(angle, hitsOrSectors, blockedSectors, exclusion) {
    finiteNumber(angle, "angle");
    const hits = blockedSectors === undefined ? [] : hitsOrSectors;
    const sectors = blockedSectors === undefined ? hitsOrSectors : blockedSectors;
    if (!Array.isArray(hits)) throw new TypeError("hits must be an array of local angles.");
    if (!Array.isArray(sectors)) throw new TypeError("sectors must be an array.");
    const hitExclusion = exclusion === undefined ? HIT_EXCLUSION : positiveNumber(exclusion, "exclusion");
    const occupied = hits.some((hit) => angleDistance(angle, hit) <= hitExclusion + EPSILON);
    const forbidden = sectors.some(function (sector) {
      if (!sector || typeof sector !== "object") {
        throw new TypeError("Each blocked sector must have angle and width.");
      }
      finiteNumber(sector.angle, "sector.angle");
      positiveNumber(sector.width, "sector.width");
      if (sector.width > TAU) throw new RangeError("sector.width cannot exceed a full circle.");
      return angleDistance(angle, sector.angle) <= sector.width / 2 + EPSILON;
    });
    return occupied || forbidden;
  }

  class Round {
    constructor(options) {
      if (options === undefined) options = {};
      if (!options || typeof options !== "object" || Array.isArray(options)) {
        throw new TypeError("Round options must be an object.");
      }
      this.hitsRequired = options.hitsRequired === undefined ? 10 : options.hitsRequired;
      if (!Number.isInteger(this.hitsRequired) || this.hitsRequired < 1 || this.hitsRequired > 36) {
        throw new RangeError("hitsRequired must be an integer from 1 to 36.");
      }
      this.setSpeed(options.speed === undefined ? 0.35 : options.speed);
      this.mode = options.mode === undefined ? "gentle" : options.mode;
      this.radius = positiveNumber(options.radius === undefined ? 140 : options.radius, "radius");
      this.projectileSpeed = positiveNumber(options.projectileSpeed === undefined ? 900 : options.projectileSpeed, "projectileSpeed");
      this.flightDistance = positiveNumber(options.flightDistance === undefined ? 280 : options.flightDistance, "flightDistance");
      positiveNumber(this.flightDistance / this.projectileSpeed, "flight duration");
      const sectors = options.blocked === undefined ? [] : options.blocked;
      if (!Array.isArray(sectors)) throw new TypeError("blocked must be an array.");
      this.blocked = sectors.map(function (sector) {
        // Validate every sector, including ones after a sector covering angle 0.
        isBlocked(0, [sector]);
        return { angle: normalizeAngle(sector.angle), width: sector.width };
      });

      this.rotation = 0;
      this.hits = [];
      this.hitCount = 0;
      this.flight = null;
      this.done = false;
      this.misses = 0;
      this.consecutiveMisses = 0;
      this.assistanceRemaining = 0;
      // An incoming center within 8 degrees of an existing hit collides.
      this.hitExclusion = HIT_EXCLUSION;
      this._cooldownRemaining = 0;
    }

    get effectiveSpeed() {
      return this.speed * (this.assistanceRemaining > EPSILON ? ASSIST_MULTIPLIER : 1);
    }

    // speed is the base pace. effectiveSpeed includes temporary gentle help.
    setSpeed(speed) {
      finiteNumber(speed, "speed");
      if (speed < 0) throw new RangeError("speed cannot be negative.");
      this.speed = speed;
      return this;
    }

    get mode() {
      return this._mode;
    }

    set mode(mode) {
      if (mode !== "gentle" && mode !== "classic") {
        throw new RangeError("mode must be gentle or classic.");
      }
      if (this._mode !== mode) {
        this.consecutiveMisses = 0;
        this.assistanceRemaining = 0;
      }
      this._mode = mode;
    }

    // Debug/preview only: exact predicted local angle for a shot now, or for
    // the currently flying shot, assuming the parent does not change pace.
    get projectedArrivalAngle() {
      const travelTime = this.flight
        ? this.flight.duration - this.flight.elapsed
        : this.flightDistance / this.projectileSpeed;
      const slowTime = Math.min(travelTime, this.assistanceRemaining);
      const advance = this.speed * (slowTime * ASSIST_MULTIPLIER + travelTime - slowTime);
      return normalizeAngle(TARGET_ANGLE - this.rotation - advance);
    }

    fire() {
      if (this.done || this.flight || this._cooldownRemaining > EPSILON) return false;
      this.flight = {
        progress: 0,
        elapsed: 0,
        duration: this.flightDistance / this.projectileSpeed
      };
      this._cooldownRemaining = SHOT_COOLDOWN;
      return true;
    }

    update(dt) {
      finiteNumber(dt, "dt");
      if (dt < 0 || dt > MAX_UPDATE_SECONDS) {
        throw new RangeError("dt must be between 0 and 60 seconds; pause instead of catching up longer gaps.");
      }
      const events = [];
      let remaining = dt;
      while (remaining > EPSILON && !this.done) {
        // Split at arrival and assistance expiry, not just frame boundaries.
        // This makes collision angles independent of the renderer's frame rate.
        let step = Math.min(remaining, MAX_STEP);
        if (this.flight) step = Math.min(step, this.flight.duration - this.flight.elapsed);
        if (this.assistanceRemaining > EPSILON) step = Math.min(step, this.assistanceRemaining);
        const speedForStep = this.effectiveSpeed;
        this.rotation = normalizeAngle(this.rotation + speedForStep * step);
        this._cooldownRemaining = Math.max(0, this._cooldownRemaining - step);
        this.assistanceRemaining = Math.max(0, this.assistanceRemaining - step);
        if (this.flight) {
          this.flight.elapsed = Math.min(this.flight.duration, this.flight.elapsed + step);
          this.flight.progress = Math.min(1, this.flight.elapsed / this.flight.duration);
        }
        remaining = Math.max(0, remaining - step);
        if (this.flight && this.flight.duration - this.flight.elapsed <= EPSILON) {
          this._resolveArrival(events);
        }
      }
      return events;
    }

    _resolveArrival(events) {
      const angle = normalizeAngle(TARGET_ANGLE - this.rotation);
      this.flight = null;
      const blocked = isBlocked(angle, this.blocked);
      const occupied = this.hits.some((hit) => angleDistance(angle, hit) <= this.hitExclusion + EPSILON);
      if (blocked || occupied) {
        this.misses += 1;
        this.consecutiveMisses += 1;
        const reset = this.mode === "classic";
        if (reset) {
          this.hits.length = 0;
          this.hitCount = 0;
        }
        // Every third consecutive miss gives four seconds of real aiming help.
        // No attempt is converted into a hit and no obstacle is removed.
        const assistanceStarted = !reset && this.consecutiveMisses % 3 === 0;
        if (assistanceStarted) this.assistanceRemaining = ASSIST_SECONDS;
        events.push({
          type: "miss", angle, hitCount: this.hitCount, hitsRequired: this.hitsRequired,
          misses: this.misses, reset, reason: blocked ? "blocked" : "occupied",
          consecutiveMisses: this.consecutiveMisses, assistanceStarted
        });
        return;
      }

      this.hits.push(angle);
      this.hitCount = this.hits.length;
      this.consecutiveMisses = 0;
      events.push({ type: "hit", angle, hitCount: this.hitCount, hitsRequired: this.hitsRequired, misses: this.misses });
      if (this.hitCount === this.hitsRequired) {
        this.done = true;
        events.push({ type: "win", angle, hitCount: this.hitCount, hitsRequired: this.hitsRequired, misses: this.misses });
      }
    }
  }

  return Object.freeze({ Round, normalizeAngle, angleDistance, isBlocked, TAU, TARGET_ANGLE, HIT_EXCLUSION, SHOT_COOLDOWN });
});
