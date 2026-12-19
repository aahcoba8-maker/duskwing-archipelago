// The rescue: a fishing boat stranded off the lighthouse point, an
// orange smoke flare burning on its deck, and a supply crate under a
// parachute that the pilot drops with B. The crate drifts with the
// storm wind, so the drop has to be led upwind of the flare. A wingman
// flies the circuit with you and harbour boats keep moving below.
import { RESCUE_BOAT } from "./config.js";
import { clamp, wrapHeading } from "./random.js";

const DEG = Math.PI / 180;

export function createRescue() {
  return {
    boat: { x: RESCUE_BOAT.x, z: RESCUE_BOAT.z, heading: 96, speed: 3.2 },
    crate: null, // { x, y, z, vx, vy, vz, state, splashAt }
    drops: 0,
    delivered: false,
    bestMiss: null, // metres from the flare, closest splash so far
    wingman: { x: -900, y: 430, z: 2400, heading: 40, roll: -14, speed: 92 },
    traffic: [
      { x: 300, z: 2750, heading: 78, speed: 9, tone: 0.2 },
      { x: 2650, z: 900, heading: 188, speed: 7, tone: 0.7 },
      { x: -2300, z: 1500, heading: 24, speed: 8, tone: 0.45 },
    ],
    clock: 0,
  };
}

export function boatTarget(rescue) {
  return { x: rescue.boat.x, y: 6, z: rescue.boat.z };
}

// Release the crate from the plane. It leaves with the plane's speed,
// then the parachute bites and it settles to a slow, drifting descent.
export function dropCrate(rescue, plane) {
  if (rescue.delivered) return "delivered";
  if (rescue.crate && rescue.crate.state === "falling") return "falling";
  const fwdX = Math.sin(plane.heading * DEG);
  const fwdZ = -Math.cos(plane.heading * DEG);
  rescue.crate = {
    x: plane.x - fwdX * 14,
    y: plane.y - 12,
    z: plane.z - fwdZ * 14,
    vx: fwdX * plane.speed * 0.82,
    vy: -4,
    vz: fwdZ * plane.speed * 0.82,
    state: "falling",
    splashAt: 0,
  };
  rescue.drops += 1;
  return "dropped";
}

// One step of boat, crate, wingman and traffic. Events come back as
// strings: "crate-splash:<metres>" or "crate-delivered:<bonus>".
export function stepRescue(rescue, plane, weather, dt) {
  const events = [];
  rescue.clock += dt;
  const t = rescue.clock;
  // The stranded boat wallows and drifts slowly downwind, flare lit.
  rescue.boat.x += (weather.windX * 0.12 + Math.sin(t * 0.23) * 1.6) * dt;
  rescue.boat.z += (weather.windZ * 0.12 + Math.cos(t * 0.19) * 1.4) * dt;
  rescue.boat.heading = 96 + Math.sin(t * 0.31) * 14;
  for (const boat of rescue.traffic) {
    boat.x += Math.sin(boat.heading * DEG) * boat.speed * dt;
    boat.z += -Math.cos(boat.heading * DEG) * boat.speed * dt;
    if (Math.hypot(boat.x, boat.z) > 4300) boat.heading = wrapHeading(boat.heading + 150);
  }
  // Wingman flies a loose station off your port wing, banking with you,
  // easing back into place whenever the storm pushes him wide.
  const wm = rescue.wingman;
  const sideX = Math.cos(plane.heading * DEG);
  const sideZ = Math.sin(plane.heading * DEG);
  const wantX = plane.x - sideX * 310 + Math.sin(plane.heading * DEG) * 90;
  const wantZ = plane.z - sideZ * 310 - Math.cos(plane.heading * DEG) * 90;
  const wantY = plane.y + 46 + Math.sin(t * 0.8) * 12;
  const ease = Math.min(1, dt * 0.55);
  wm.x += (wantX - wm.x) * ease;
  wm.z += (wantZ - wm.z) * ease;
  wm.y += (wantY - wm.y) * ease;
  wm.heading = plane.heading;
  wm.roll = clamp(plane.roll * 0.85 + Math.sin(t * 1.6) * 5, -46, 46);
  wm.speed = plane.speed;

  const crate = rescue.crate;
  if (crate && crate.state === "falling") {
    // Parachute drag kills the forward speed; the storm wind takes over
    // the drift, so a drop upwind of the flare walks onto the boat.
    const drag = Math.min(1, dt * 0.85);
    crate.vx += (weather.windX * 0.85 - crate.vx) * drag;
    crate.vz += (weather.windZ * 0.85 - crate.vz) * drag;
    crate.vy += (-22 - crate.vy) * Math.min(1, dt * 1.6);
    crate.x += crate.vx * dt;
    crate.y += crate.vy * dt;
    crate.z += crate.vz * dt;
    if (crate.y <= 8) {
      crate.y = 8;
      crate.state = "splashed";
      crate.splashAt = t;
      const miss = Math.hypot(crate.x - rescue.boat.x, crate.z - rescue.boat.z);
      if (rescue.bestMiss === null || miss < rescue.bestMiss) rescue.bestMiss = miss;
      if (miss < 150) {
        rescue.delivered = true;
        const bonus = miss < 60 ? 2000 : miss < 105 ? 1500 : 1000;
        events.push("crate-delivered:" + bonus);
      } else {
        events.push("crate-splash:" + Math.round(miss));
      }
    }
  }
  return events;
}

export function rescueObjective(rescue) {
  if (rescue.delivered) return "SUPPLIES DELIVERED — LAND ON RUNWAY 36";
  if (rescue.crate && rescue.crate.state === "falling") {
    return "CRATE AWAY — WATCH THE DRIFT";
  }
  return "DROP SUPPLIES ON THE ORANGE FLARE — PRESS B";
}
