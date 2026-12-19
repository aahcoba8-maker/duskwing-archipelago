// Seeded random: the island, trees and clouds are the same every flight,
// so a screenshot state always renders the world the player will meet.

export function makeRandom(seed) {
  let state = (seed >>> 0) || 1;
  return function nextRandom() {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 4294967296;
  };
}

export function randomRange(rand, low, high) {
  return low + rand() * (high - low);
}

export function randomPick(rand, items) {
  return items[Math.floor(rand() * items.length) % items.length];
}

// Smooth value noise from layered sines: cheap hillside detail that
// never changes between frames, so the terrain does not shimmer.
export function ridgeNoise(x, z) {
  return (
    Math.sin(x * 0.0016 + z * 0.0011) * 14 +
    Math.sin(x * 0.0042 - z * 0.0031) * 7 +
    Math.cos(z * 0.006 + x * 0.0022) * 4
  );
}

export function clamp(value, low, high) {
  return Math.max(low, Math.min(high, value));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

// Shortest signed turn from one heading to another, in degrees.
export function headingDelta(fromDeg, toDeg) {
  let d = (toDeg - fromDeg) % 360;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return d;
}

export function wrapHeading(deg) {
  return ((deg % 360) + 360) % 360;
}
