"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const core = require("../game/core.js");
const { Round, normalizeAngle, angleDistance, isBlocked, TAU, TARGET_ANGLE, HIT_EXCLUSION } = core;

function near(actual, expected, tolerance = 1e-8) {
  assert.ok(Math.abs(actual - expected) < tolerance, `${actual} was not near ${expected}`);
}

function aimAt(round, angle, advance = 0.2) {
  const duration = round.flightDistance / round.projectileSpeed;
  round.rotation = normalizeAngle(TARGET_ANGLE - angle - round.effectiveSpeed * duration);
  assert.equal(round.fire(), true);
  return round.update(Math.max(advance, duration));
}

test("classic script exports the same API for browser and CommonJS", () => {
  assert.equal(globalThis.DinoCore, core);
  assert.equal(typeof core.Round, "function");
});

test("angles wrap across zero and shortest distance stays within a half circle", () => {
  near(normalizeAngle(-0.1), TAU - 0.1);
  near(normalizeAngle(TAU * 4), 0);
  near(angleDistance(TAU - 0.03, 0.02), 0.05);
  near(angleDistance(0, Math.PI), Math.PI);
  near(angleDistance(-TAU, 0), 0);
});

test("sector boundaries are inclusive and a sector can cross angle zero", () => {
  const sectors = [{ angle: 0, width: 0.2 }];
  assert.equal(isBlocked(0.1, sectors), true);
  assert.equal(isBlocked(TAU - 0.1, sectors), true);
  assert.equal(isBlocked(0.10001, sectors), false);
  assert.equal(isBlocked(TAU - 0.10001, sectors), false);
  assert.equal(isBlocked(2, [{ angle: -1, width: TAU }]), true);
  assert.equal(isBlocked(0, [TAU - 0.03], []), true);
  assert.equal(isBlocked(1, [0], [{ angle: 1, width: 0.2 }]), true);
  assert.equal(isBlocked(2, [0], [{ angle: 1, width: 0.2 }]), false);
});

test("configuration rejects invalid numbers, modes and every invalid sector", () => {
  for (const options of [
    null, [], { hitsRequired: 0 }, { hitsRequired: 10.5 }, { speed: NaN },
    { speed: -1 }, { radius: 0 }, { projectileSpeed: 0 }, { flightDistance: -1 },
    { projectileSpeed: Number.MIN_VALUE },
    { mode: "unknown" }, { blocked: null }, { blocked: [{ angle: 0, width: 0 }] },
    { blocked: [{ angle: 0, width: 7 }] },
    { blocked: [{ angle: 0, width: 1 }, { angle: Infinity, width: 1 }] }
  ]) assert.throws(() => new Round(options));
  const original = [{ angle: -0.2, width: 0.3 }];
  const round = new Round({ blocked: original });
  original[0].width = 6;
  near(round.blocked[0].width, 0.3);
  near(round.blocked[0].angle, TAU - 0.2);
});

test("one flight at a time and a cooldown survive rapid fire and short travel", () => {
  const round = new Round({ projectileSpeed: 1000, flightDistance: 10 });
  assert.equal(round.fire(), true);
  for (let i = 0; i < 10; i++) assert.equal(round.fire(), false);
  assert.equal(round.update(0.005).length, 0);
  near(round.flight.progress, 0.5);
  assert.equal(round.fire(), false);
  assert.equal(round.update(0.005)[0].type, "hit");
  assert.equal(round.fire(), false);
  round.update(0.169);
  assert.equal(round.fire(), false);
  round.update(0.001);
  assert.equal(round.fire(), true);
});

test("collision uses rotation at actual arrival, not firing time or frame end", () => {
  const arrivalAngle = TARGET_ANGLE - 0.4;
  const round = new Round({
    speed: 1, projectileSpeed: 100, flightDistance: 40,
    blocked: [{ angle: arrivalAngle, width: 0.04 }]
  });
  assert.equal(isBlocked(TARGET_ANGLE, round.blocked), false);
  round.fire();
  const events = round.update(0.8);
  assert.equal(events.length, 1);
  assert.equal(events[0].type, "miss");
  near(events[0].angle, arrivalAngle);
  near(round.rotation, 0.8);
  assert.equal(round.hitCount, 0);
});

test("arrival results do not depend on frame partitioning", () => {
  const options = { speed: 0.73, flightDistance: 280, projectileSpeed: 900 };
  const whole = new Round(options);
  const frames = new Round(options);
  whole.fire(); frames.fire();
  const a = whole.update(0.5);
  const b = [];
  for (let i = 0; i < 50; i++) b.push(...frames.update(0.01));
  assert.equal(a[0].type, "hit");
  assert.equal(b[0].type, "hit");
  near(a[0].angle, b[0].angle);
  near(whole.rotation, frames.rotation);
});

test("parent pace changes preserve the round and affect remaining flight time", () => {
  const round = new Round({ speed: 0.4, flightDistance: 100, projectileSpeed: 100 });
  round.fire();
  round.update(0.25);
  const flight = round.flight;
  round.setSpeed(0.8);
  assert.equal(round.flight, flight);
  near(round.effectiveSpeed, 0.8);
  const predicted = round.projectedArrivalAngle;
  const event = round.update(0.75)[0];
  near(event.angle, TARGET_ANGLE - 0.7);
  near(event.angle, predicted);
  assert.throws(() => round.setSpeed(-1));
  assert.throws(() => round.setSpeed(NaN));
  near(round.speed, 0.8);
});

test("mode changes preserve successes and end assistance without resetting the round", () => {
  const round = new Round({ speed: 0, projectileSpeed: 1000, flightDistance: 10 });
  aimAt(round, 0);
  for (let i = 0; i < 3; i++) aimAt(round, 0);
  assert.ok(round.assistanceRemaining > 0);
  round.mode = "classic";
  assert.equal(round.hitCount, 1);
  assert.equal(round.hits.length, 1);
  assert.equal(round.assistanceRemaining, 0);
  assert.equal(round.consecutiveMisses, 0);
  assert.throws(() => { round.mode = "invalid"; });
  assert.equal(round.mode, "classic");
});

test("arrival preview accounts for assistance expiring during a flight", () => {
  const round = new Round({ speed: 0.6, flightDistance: 100, projectileSpeed: 100 });
  round.assistanceRemaining = 0.2;
  const predicted = round.projectedArrivalAngle;
  round.fire();
  const event = round.update(1)[0];
  near(event.angle, predicted);
  near(event.angle, TARGET_ANGLE - (0.2 * 0.3 + 0.8 * 0.6));
});

test("all twelve evenly spaced hits fit with the intended blocked spot", () => {
  const round = new Round({
    hitsRequired: 12, speed: 0.35, blocked: [{ angle: 0.2, width: 0.28 }],
    projectileSpeed: 1000, flightDistance: 10
  });
  let wins = 0;
  for (let i = 0; i < 12; i++) {
    const events = aimAt(round, i * TAU / 12);
    assert.equal(events[0].type, "hit", `Slot ${i} should be reachable`);
    wins += events.filter((event) => event.type === "win").length;
  }
  assert.equal(round.hitCount, 12);
  assert.equal(round.hits.length, 12);
  assert.equal(round.misses, 0);
  assert.equal(round.done, true);
  assert.equal(wins, 1);
});

test("occupied-hit edges block but a position just beyond the edge succeeds", () => {
  const round = new Round({ speed: 0, projectileSpeed: 1000, flightDistance: 10 });
  assert.equal(aimAt(round, 0)[0].type, "hit");
  assert.equal(aimAt(round, HIT_EXCLUSION)[0].type, "miss");
  assert.equal(round.hitCount, 1);
  assert.equal(aimAt(round, HIT_EXCLUSION + 0.001)[0].type, "hit");
  assert.equal(round.hitCount, 2);
});

test("gentle misses preserve successes and every third miss temporarily slows rotation", () => {
  const round = new Round({
    mode: "gentle", speed: 0.4, blocked: [{ angle: 1, width: 0.3 }],
    projectileSpeed: 1000, flightDistance: 10
  });
  aimAt(round, 0);
  let event;
  for (let i = 0; i < 3; i++) event = aimAt(round, 1)[0];
  assert.equal(event.type, "miss");
  assert.equal(event.reset, false);
  assert.equal(event.assistanceStarted, true);
  assert.equal(round.hitCount, 1);
  assert.equal(round.hits.length, 1);
  assert.equal(round.misses, 3);
  assert.equal(round.done, false);
  near(round.effectiveSpeed, 0.2);
  const rotation = round.rotation;
  assert.deepEqual(round.update(0.5), []);
  near(angleDistance(round.rotation, rotation), 0.1);
  const remaining = round.assistanceRemaining;
  round.update(remaining);
  near(round.effectiveSpeed, 0.4);
  assert.equal(round.hitCount, 1, "Assistance must not insert a hit");
});

test("classic miss clears only the current round's successes and reports reset", () => {
  const round = new Round({ mode: "classic", speed: 0, projectileSpeed: 1000, flightDistance: 10 });
  aimAt(round, 0);
  aimAt(round, 1);
  const beforeHits = round.hits;
  const events = aimAt(round, 1);
  assert.equal(events[0].type, "miss");
  assert.equal(events[0].reset, true);
  assert.equal(events[0].hitCount, 0);
  assert.equal(round.hits, beforeHits, "Renderers may retain the hits array reference");
  assert.equal(round.hits.length, 0);
  assert.equal(round.hitsRequired, 10);
  assert.equal(round.mode, "classic");
  assert.equal(round.done, false);
  assert.equal(round.assistanceRemaining, 0);
});

test("winning emits hit then win exactly once, refuses further shots, and freezes", () => {
  const round = new Round({ hitsRequired: 1 });
  round.fire();
  assert.deepEqual(round.update(1).map((event) => event.type), ["hit", "win"]);
  const rotation = round.rotation;
  assert.equal(round.fire(), false);
  assert.deepEqual(round.update(5), []);
  assert.equal(round.rotation, rotation);
  assert.equal(round.hitCount, 1);
});

test("zero elapsed time changes nothing; invalid or excessive frame gaps are rejected", () => {
  const round = new Round();
  round.fire();
  assert.deepEqual(round.update(0), []);
  assert.equal(round.flight.progress, 0);
  for (const dt of [-1, Infinity, NaN, 61, "0.1"]) assert.throws(() => round.update(dt));
  assert.equal(round.flight.progress, 0);
  round.update(10);
  assert.equal(round.hitCount, 1);
});
