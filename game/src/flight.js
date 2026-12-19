// The little flight model. Throttle buys speed, speed buys lift, bank
// buys turn, and every one of those trades against the others: climb
// and you slow, slow too much and the nose drops in a stall, dive and
// the speed builds whether you wanted it or not.
import { RUNWAY, START, TUNING } from "./config.js";
import { heightAt, onRunway } from "./terrain.js";
import { clamp, headingDelta, wrapHeading } from "./random.js";

const DEG = Math.PI / 180;

export function createPlane() {
  return {
    x: START.x, y: START.y, z: START.z,
    heading: START.heading, pitch: 0, roll: 0,
    speed: START.speed, throttle: START.throttle,
    fuel: 100, hull: 100, verticalSpeed: 0, stalled: false, grounded: false,
  };
}

export function altitudeFeet(plane) {
  return Math.max(0, Math.round(plane.y * 4));
}

export function forwardVector(plane) {
  return { x: Math.sin(plane.heading * DEG), z: -Math.cos(plane.heading * DEG) };
}

// One physics step. `controls` carries -1..1 pitch/bank wishes plus
// throttle and boost; events come back as strings the game can voice.
export function stepFlight(plane, controls, dt) {
  const events = [];
  if (plane.fuel > 0) {
    plane.throttle = clamp(plane.throttle + controls.throttle * dt * 0.55, 0, 1);
    plane.fuel = Math.max(0, plane.fuel - TUNING.fuelBurnPerSecond * dt * (0.35 + plane.throttle));
    if (plane.fuel === 0) events.push("fuel-empty");
  } else {
    plane.throttle = Math.max(0, plane.throttle - dt * 0.4);
  }

  // Pitch and roll ease toward what the pilot asks for, so the camera
  // never snaps and the plane always answers at the same rate.
  const wantPitch = controls.pitch * 24;
  const wantRoll = controls.bank * 52;
  plane.pitch += clamp(wantPitch - plane.pitch, -38 * dt, 38 * dt);
  plane.roll += clamp(wantRoll - plane.roll, -95 * dt, 95 * dt);
  if (controls.bank === 0) plane.roll += clamp(0 - plane.roll, -55 * dt, 55 * dt);
  if (controls.pitch === 0) plane.pitch += clamp(0 - plane.pitch, -26 * dt, 26 * dt);

  // Speed chases the throttle, helped by a dive and taxed by a climb.
  const boost = controls.boost && plane.fuel > 0 ? 34 : 0;
  const target = 34 + plane.throttle * 112 + boost - plane.pitch * 1.15;
  plane.speed += clamp(target - plane.speed, -26 * dt, 17 * dt);
  plane.speed = clamp(plane.speed, 28, TUNING.boostSpeed);

  const wasStalled = plane.stalled;
  plane.stalled = plane.speed < TUNING.stallSpeed;
  if (plane.stalled && !wasStalled) events.push("stall");
  if (plane.stalled) plane.pitch = Math.max(-26, plane.pitch - 30 * dt);

  // Bank turns the nose; the turn tightens as the speed falls.
  const turnRate = Math.sin(plane.roll * DEG) * 42 * (88 / Math.max(48, plane.speed));
  plane.heading = wrapHeading(plane.heading + turnRate * dt);

  const ground = heightAt(plane.x, plane.z);
  const lift = clamp((plane.speed - 46) / 42, 0, 1.25);
  let climb = Math.sin(plane.pitch * DEG) * plane.speed * 0.62 * lift;
  // Below cruise the wing cannot hold height on its own: the plane
  // settles, which is what makes a throttled-back approach descend
  // and a flare before touchdown worth timing.
  if (plane.speed < 84) climb -= (84 - plane.speed) * 0.11;
  if (plane.stalled) climb -= 26;
  if (plane.speed < 62 && plane.pitch > 4) climb -= (62 - plane.speed) * 0.35;
  plane.verticalSpeed = climb * 4 * 60; // feet per minute for the gauge

  const fwd = forwardVector(plane);
  const groundSpeed = plane.speed * 0.92; // world units per second
  plane.x += fwd.x * groundSpeed * dt;
  plane.z += fwd.z * groundSpeed * dt;
  plane.y += climb * dt;
  plane.y = Math.min(plane.y, 980);

  // Soft world edge: a gentle headwind turns you back to the island.
  const range = Math.hypot(plane.x, plane.z);
  if (range > 4600) {
    const home = Math.atan2(-plane.x, plane.z) / DEG;
    plane.heading = wrapHeading(plane.heading + headingDelta(plane.heading, home) * dt * 0.7);
    events.push("turn-back");
  }

  const floor = Math.max(ground, 0) + 7;
  if (plane.y <= floor) {
    plane.y = floor;
    events.push(touchdown(plane, ground));
  }
  return events;
}

// Wheels meet the world: a graded landing on the strip, a bounce off
// the hillside, or a ditching in the sea that costs hull and height.
export function touchdown(plane, groundHeight) {
  const sink = -plane.verticalSpeed; // feet per minute downward
  const aligned = Math.abs(headingDelta(plane.heading, RUNWAY.heading)) < 24;
  if (onRunway(plane.x, plane.z, 6) && aligned && plane.speed < 104) {
    plane.grounded = true;
    return "landed:" + landingGrade(plane.speed, sink, Math.abs(plane.roll));
  }
  if (groundHeight < 2) {
    plane.hull = Math.max(8, plane.hull - 18);
    plane.y = 190;
    plane.speed = Math.max(plane.speed, 84);
    plane.pitch = 6;
    return "ditched";
  }
  plane.hull = Math.max(8, plane.hull - 24);
  plane.y = groundHeight + 210;
  plane.speed = Math.max(plane.speed, 88);
  plane.pitch = 8;
  plane.roll *= 0.3;
  return "bounced";
}

export function landingGrade(speedKnots, sinkFpm, bankDeg) {
  const score = Math.abs(speedKnots - 66) + Math.max(0, sinkFpm - 240) / 22 + bankDeg * 1.6;
  if (score < 16) return "smooth";
  if (score < 38) return "firm";
  return "hard";
}

export function resetToSafeAir(plane) {
  plane.y = Math.max(plane.y, 330);
  plane.speed = Math.max(plane.speed, 92);
  plane.pitch = 2;
  plane.roll = 0;
  plane.stalled = false;
}
