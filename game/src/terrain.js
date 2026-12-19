// The archipelago itself: a heightfield island with hills, a river cut
// down to the south coast, a flattened coastal runway strip, a harbour
// town and a lighthouse point. heightAt is the one source of truth the
// renderer, the collision check and the landing grader all share.
import { HILLS, ISLAND, ISLETS, LIGHTHOUSE, RIVER, RUNWAY, TOWN } from "./config.js";
import { clamp, makeRandom, randomRange, ridgeNoise } from "./random.js";

function distanceToSegment(px, pz, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const len2 = dx * dx + dz * dz || 1;
  const t = clamp(((px - ax) * dx + (pz - az) * dz) / len2, 0, 1);
  const ex = ax + dx * t - px;
  const ez = az + dz * t - pz;
  return Math.hypot(ex, ez);
}

export function riverDistance(x, z) {
  let best = Infinity;
  for (let i = 0; i < RIVER.length - 1; i++) {
    const d = distanceToSegment(x, z, RIVER[i][0], RIVER[i][1], RIVER[i + 1][0], RIVER[i + 1][1]);
    if (d < best) best = d;
  }
  return best;
}

export function runwayLocal(x, z) {
  // u across the strip, v along it (v = -length/2 is the south threshold).
  return { u: x - RUNWAY.cx, v: z - RUNWAY.cz };
}

export function onRunway(x, z, margin = 0) {
  const { u, v } = runwayLocal(x, z);
  return Math.abs(u) <= RUNWAY.width / 2 + margin && Math.abs(v) <= RUNWAY.length / 2 + margin;
}

export function heightAt(x, z) {
  const q = (x / ISLAND.rx) ** 2 + (z / ISLAND.rz) ** 2;
  let h = q < 1 ? Math.pow(1 - q, 0.72) * ISLAND.baseHeight : -26 - (q - 1) * 60;
  for (const hill of HILLS) {
    const d2 = (x - hill.x) ** 2 + (z - hill.z) ** 2;
    h += hill.height * Math.exp(-d2 / (hill.spread * hill.spread));
  }
  for (const islet of ISLETS) {
    const d = Math.hypot(x - islet.x, z - islet.z);
    if (d < islet.r) h = Math.max(h, Math.pow(1 - d / islet.r, 0.8) * islet.height - 6);
  }
  if (h > 4) h += ridgeNoise(x, z) * clamp(h / 160, 0, 1);
  // Carve the river valley down toward sea level.
  const rd = riverDistance(x, z);
  if (rd < 210 && h > 0) {
    const t = clamp(rd / 210, 0, 1);
    h = 3 + (h - 3) * (t * t * (3 - 2 * t));
  }
  // Flatten the town bench and the runway strip with soft shoulders.
  const townD = Math.hypot(x - TOWN.cx, z - TOWN.cz);
  if (townD < TOWN.radius + 160) {
    const t = clamp((townD - TOWN.radius) / 160, 0, 1);
    h = 16 + (h - 16) * (t * t * (3 - 2 * t));
  }
  const { u, v } = runwayLocal(x, z);
  const du = Math.max(0, Math.abs(u) - RUNWAY.width / 2 - 46);
  const dv = Math.max(0, Math.abs(v) - RUNWAY.length / 2 - 60);
  const stripD = Math.hypot(du, dv);
  if (stripD < 240) {
    const t = clamp(stripD / 240, 0, 1);
    h = RUNWAY.elevation + (h - RUNWAY.elevation) * (t * t * (3 - 2 * t));
  }
  const lightD = Math.hypot(x - LIGHTHOUSE.x, z - LIGHTHOUSE.z);
  if (lightD < 260) h = Math.max(h, 26 * (1 - lightD / 260));
  return h;
}

export function terrainColour(x, z, h) {
  // Wet blue-hour ground: deep teal sea, dark saturated greens, and a
  // pale sand rim that catches the last gold light along the coast.
  if (h < 1.5) return h < -14 ? "#0a2e4a" : "#14607a";
  if (riverDistance(x, z) < 58 && h < 26) return "#1d8ab0";
  if (h < 9) return "#c9a877";
  if (h < 55) return "#2c6b44";
  if (h < 130) return "#2a6b44";
  if (h < 240) return "#215c3c";
  if (h < 360) return "#1a4f36";
  if (h < 440) return "#2c5c42";
  return "#77685a";
}

// Scenery placed once from the seed: palm and pine cones on the green,
// lit houses in the harbour town, clouds and sea sparkle points.
export function buildScenery(seed = 7) {
  const rand = makeRandom(seed);
  const trees = [];
  let guard = 0;
  while (trees.length < 430 && guard++ < 6000) {
    const x = randomRange(rand, -2400, 2400);
    const z = randomRange(rand, -2000, 2000);
    const h = heightAt(x, z);
    if (h < 14 || h > 250) continue;
    if (riverDistance(x, z) < 85 || onRunway(x, z, 130)) continue;
    if (Math.hypot(x - TOWN.cx, z - TOWN.cz) < TOWN.radius) continue;
    trees.push({ x, z, y: h, size: randomRange(rand, 26, 46), palm: rand() < 0.45, tone: rand() });
  }
  const houses = [];
  for (let i = 0; i < 78; i++) {
    const a = rand() * Math.PI * 2;
    const r = Math.sqrt(rand()) * (TOWN.radius - 40);
    const x = TOWN.cx + Math.cos(a) * r;
    const z = TOWN.cz + Math.sin(a) * r * 0.82;
    houses.push({
      x, z, y: heightAt(x, z), w: randomRange(rand, 30, 52),
      hgt: randomRange(rand, 22, 42), tone: rand(), lit: rand() < 0.85,
    });
  }
  const clouds = [];
  for (let i = 0; i < 46; i++) {
    clouds.push({
      x: randomRange(rand, -5200, 5200), z: randomRange(rand, -5200, 5200),
      y: randomRange(rand, 620, 920), size: randomRange(rand, 260, 620), tone: rand(),
    });
  }
  const sparkle = [];
  let sparkleGuard = 0;
  while (sparkle.length < 220 && sparkleGuard++ < 3000) {
    const x = randomRange(rand, -4600, 4600);
    const z = randomRange(rand, -4600, 4600);
    if (heightAt(x, z) > 0) continue; // glitter belongs on the water
    sparkle.push({ x, z, phase: rand() * Math.PI * 2 });
  }
  return { trees, houses, clouds, sparkle };
}
