// Storm weather over the archipelago: rain that comes and goes in
// squalls, gusts that shove the little plane sideways, lightning that
// lights the cloud banks, and a wet runway that punishes a fast
// touchdown. The renderer reads rain/flash; the game loop reads wind.
import { clamp } from "./random.js";

export function createWeather() {
  return {
    rain: 0.72, // 0..1 squall intensity right now
    windX: -6, // world units per second, blowing toward the south-west
    windZ: 4,
    gust: 0, // extra shove, surges and dies away
    flash: 0, // lightning brightness 0..1, decays fast
    nextStrike: 6, // seconds until the next lightning flash
    wet: 0.85, // runway wetness 0..1, builds while it rains
    clock: 0,
  };
}

// Advance the storm one step. Returns event names ("thunder") for the
// game to voice; the wind itself is applied to the plane here so a
// gust is felt in the same step it is drawn.
export function stepWeather(weather, plane, dt) {
  const events = [];
  weather.clock += dt;
  const t = weather.clock;
  // Squalls breathe: a slow swell plus a faster ripple, never quite dry.
  weather.rain = clamp(
    0.62 + Math.sin(t * 0.11) * 0.24 + Math.sin(t * 0.53 + 1.7) * 0.14, 0.18, 1);
  // Gusts surge on their own rhythm and lean harder in heavy rain.
  weather.gust = Math.max(0, Math.sin(t * 0.9) + Math.sin(t * 2.3 + 0.6) - 0.9)
    * (7 + weather.rain * 10);
  const windScale = 0.55 + weather.rain * 0.75;
  weather.windX = (-7 - weather.gust) * windScale;
  weather.windZ = (5 + weather.gust * 0.45) * windScale;
  if (plane && !plane.grounded) {
    plane.x += weather.windX * dt * 0.55;
    plane.z += weather.windZ * dt * 0.55;
    // A gust also rocks the wings a touch; the pilot feels the weather.
    plane.roll += Math.sin(t * 3.1) * weather.gust * dt * 0.55;
  }
  weather.wet = clamp(weather.wet + (weather.rain - 0.35) * dt * 0.05, 0.25, 1);
  // Lightning: a double-blink flash, then thunder a beat later.
  weather.flash = Math.max(0, weather.flash - dt * 3.4);
  weather.nextStrike -= dt;
  if (weather.nextStrike <= 0) {
    weather.flash = 0.85 + weather.rain * 0.15;
    weather.nextStrike = 5 + ((t * 7919) % 9);
    events.push("thunder");
  }
  return events;
}

// Wet tarmac: braking is long, so arriving hot on a soaked strip
// downgrades the grade and says why. Returns { grade, note }.
export function gradeOnWetRunway(grade, speedKnots, weather) {
  if (weather.wet < 0.55 || speedKnots <= 74) return { grade, note: "" };
  if (grade === "smooth") {
    return { grade: "firm", note: "WET STRIP — LONG ROLL-OUT" };
  }
  if (grade === "firm") {
    return { grade: "hard", note: "WET STRIP — AQUAPLANED" };
  }
  return { grade, note: "WET STRIP — NO BRAKES LEFT" };
}

export function weatherLabel(weather) {
  const windKt = Math.round(Math.hypot(weather.windX, weather.windZ) * 1.6);
  const rainWord = weather.rain > 0.75 ? "HEAVY RAIN"
    : weather.rain > 0.45 ? "RAIN" : "DRIZZLE";
  return rainWord + " · " + windKt + " KT";
}
