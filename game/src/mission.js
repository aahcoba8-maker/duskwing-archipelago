// The sortie: eight rings around the island in order, then home to the
// runway. A ring counts when the plane crosses its plane inside the
// hoop, so threading the edge still feels like threading the ring.
import { RESCUE_BOAT, RING_RADIUS, RINGS, RUNWAY, TUNING } from "./config.js";
import { headingDelta, wrapHeading } from "./random.js";

const DEG = Math.PI / 180;

// Each ring faces along the course tangent — the average of the leg
// flown into it and the leg out — so the hoop always presents its full
// circle to a pilot flying the course, never an edge.
export function ringNormal(index) {
  const here = RINGS[index];
  const prev = index > 0 ? RINGS[index - 1] : { x: 720, y: 386, z: 3220 };
  const next = index + 1 < RINGS.length
    ? RINGS[index + 1]
    : { x: RUNWAY.cx, y: 60, z: RUNWAY.cz + RUNWAY.length / 2 + 700 };
  const dx = (here.x - prev.x) + (next.x - here.x);
  const dy = (here.y - prev.y) + (next.y - here.y);
  const dz = (here.z - prev.z) + (next.z - here.z);
  const len = Math.hypot(dx, dy, dz) || 1;
  return { x: dx / len, y: dy / len, z: dz / len };
}

export function createMission() {
  return {
    ringIndex: 0,
    rescueDone: false,
    score: 0,
    time: 0,
    finished: false,
    grade: "",
    lastRingAt: -10,
    message: "",
    messageUntil: 0,
  };
}

export function activeTarget(mission) {
  if (mission.ringIndex < RINGS.length) return RINGS[mission.ringIndex];
  if (!mission.rescueDone) return { x: RESCUE_BOAT.x, y: 6, z: RESCUE_BOAT.z };
  return { x: RUNWAY.cx, y: RUNWAY.elevation, z: RUNWAY.cz + RUNWAY.length / 2 };
}

export function objectiveText(mission) {
  if (mission.finished) return "SORTIE COMPLETE — PRESS R TO FLY AGAIN";
  if (mission.ringIndex < RINGS.length) {
    return "FLY THROUGH RING " + (mission.ringIndex + 1) + " OF " + RINGS.length;
  }
  if (!mission.rescueDone) return "DROP SUPPLIES ON THE ORANGE FLARE — PRESS B";
  return "LAND ON WET RUNWAY 36 — HEADING 360, NEAR 66 KT";
}

export function targetBearing(plane, mission) {
  const t = activeTarget(mission);
  const bearing = wrapHeading(Math.atan2(t.x - plane.x, -(t.z - plane.z)) / DEG);
  return {
    bearing,
    turn: headingDelta(plane.heading, bearing),
    distance: Math.hypot(t.x - plane.x, t.y - plane.y, t.z - plane.z),
  };
}

// prev is where the plane was last step; a sign change of the signed
// distance to the ring plane, inside the hoop, is a clean pass.
export function checkRingPass(mission, prev, plane) {
  if (mission.ringIndex >= RINGS.length) return null;
  const ring = RINGS[mission.ringIndex];
  const n = ringNormal(mission.ringIndex);
  const signed = (p) => (p.x - ring.x) * n.x + (p.y - ring.y) * n.y + (p.z - ring.z) * n.z;
  const before = signed(prev);
  const after = signed(plane);
  const radial = Math.hypot(plane.x - ring.x, plane.y - ring.y, plane.z - ring.z);
  const crossed = before <= 0 && after > 0 && radial < RING_RADIUS + 26;
  const threaded = radial < 58;
  if (!crossed && !threaded) return null;
  const centred = radial < 62;
  const gained = TUNING.ringScore + (centred ? TUNING.centreBonus : 0);
  mission.score += gained;
  mission.ringIndex += 1;
  mission.lastRingAt = mission.time;
  return { gained, centred, remaining: RINGS.length - mission.ringIndex };
}

export function finishSortie(mission, grade, plane) {
  mission.finished = true;
  mission.grade = grade;
  mission.grade = grade;
  const gradeBonus = grade === "smooth" ? 2000 : grade === "firm" ? 1200 : 500;
  const fuelBonus = Math.round(plane.fuel) * 8;
  const hullBonus = Math.round(plane.hull) * 6;
  const timeBonus = Math.max(0, 2400 - Math.round(mission.time) * 9);
  mission.score += gradeBonus + fuelBonus + hullBonus + timeBonus;
  return { gradeBonus, fuelBonus, hullBonus, timeBonus };
}

export function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return m + ":" + String(s).padStart(2, "0");
}
