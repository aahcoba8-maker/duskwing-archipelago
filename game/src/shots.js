// Deterministic screenshot states, reached through the same state the
// game itself flies with: ?shot=chase|cockpit|rescue|landing puts the
// plane, mission, weather and rescue exactly where a player could be.
import { RINGS } from "./config.js";

export function shotFromUrl() {
  const params = new URLSearchParams(window.location.search);
  return params.get("shot") || "";
}

function place(state, place_) {
  Object.assign(state.plane, place_.plane);
  state.mission.ringIndex = place_.ringIndex;
  state.mission.rescueDone = Boolean(place_.rescueDone);
  state.mission.score = place_.score;
  state.mission.time = place_.time;
  state.view = place_.view;
  state.camHeading = state.plane.heading;
  state.camPitch = place_.camPitch;
  state.mode = place_.mode;
  state.message = place_.message || "";
  state.messageUntil = 1e9;
  if (place_.weather) Object.assign(state.weather, place_.weather);
  if (place_.rescue) {
    if (place_.rescue.boat) Object.assign(state.rescue.boat, place_.rescue.boat);
    if (place_.rescue.crate) state.rescue.crate = place_.rescue.crate;
    if (place_.rescue.wingman) Object.assign(state.rescue.wingman, place_.rescue.wingman);
    if (place_.rescue.traffic) state.rescue.traffic = place_.rescue.traffic;
    state.rescue.delivered = Boolean(place_.rescueDone);
  }
  // Hold the pose exactly as set, so the render is the state described
  // here; any key or click hands control straight back to the pilot.
  state.poseHold = true;
}

export function applyShot(state, name) {
  if (name === "title") {
    place(state, {
      plane: { x: 260, y: 372, z: 2820, heading: 344, pitch: 2, roll: -7,
        speed: 98, throttle: 0.64, fuel: 96, hull: 100, verticalSpeed: 320 },
      ringIndex: 0, score: 0, time: 0, view: "chase", camPitch: -8, mode: "title",
      weather: { rain: 0.8, flash: 0.15 },
    });
    return true;
  }
  if (name === "chase") {
    // The cover: low 3/4 chase view banked toward gold ring 8, the
    // storm-rescue island below — lit town, wet runway lights,
    // lighthouse beam, and the orange SOS flare on the boat to starboard.
    place(state, {
      plane: { x: 330, y: 438, z: 2580, heading: 42, pitch: 1, roll: -7,
        speed: 102, throttle: 0.66, fuel: 88, hull: 100, verticalSpeed: 180 },
      ringIndex: 7, score: 8125, time: 141, view: "chase", camPitch: -9, mode: "fly",
      weather: { rain: 0.82, flash: 0.1, wet: 0.9 },
      rescue: {
        wingman: { x: 760, y: 526, z: 1880, heading: 42, roll: -10, speed: 102 },
      },
    });
    return true;
  }
  if (name === "cockpit" || name === "ring") {
    // Cockpit seat threading ring 3 over the hills: lit gauges, rain on
    // the windscreen, lightning-lit storm banks ahead.
    const ring = RINGS[2];
    place(state, {
      plane: { x: ring.x + 390, y: ring.y + 14, z: ring.z + 640, heading: 329,
        pitch: 0, roll: -10, speed: 96, throttle: 0.6, fuel: 78, hull: 100,
        verticalSpeed: 60 },
      ringIndex: 2, score: 2250, time: 52, view: "cockpit", camPitch: -4, mode: "fly",
      weather: { rain: 0.9, flash: 0.55, wet: 0.9 },
    });
    return true;
  }
  if (name === "rescue") {
    // The drop: crate under its parachute falling toward the orange
    // flare, wingman holding station, objective line on the glass.
    place(state, {
      plane: { x: 740, y: 388, z: 2340, heading: 52, pitch: 0, roll: -5,
        speed: 88, throttle: 0.52, fuel: 71, hull: 100, verticalSpeed: -60 },
      ringIndex: 8, score: 9875, time: 188, view: "chase", camPitch: -10, mode: "fly",
      weather: { rain: 0.78, flash: 0.05, wet: 0.92 },
      rescue: {
        crate: { x: 1100, y: 302, z: 2020, vx: -6, vy: -17, vz: 4, state: "falling", splashAt: 0 },
        wingman: { x: 1180, y: 486, z: 1720, heading: 52, roll: -8, speed: 88 },
      },
    });
    return true;
  }
  if (name === "landing") {
    // Final approach to wet runway 36: edge-light reflections on the
    // tarmac, plane banked in frame, landing objective on the glass.
    place(state, {
      plane: { x: 1030, y: 176, z: 2560, heading: 11, pitch: -4, roll: 3,
        speed: 67, throttle: 0.34, fuel: 54, hull: 100, verticalSpeed: -420 },
      ringIndex: 8, rescueDone: true, score: 11875, time: 224, view: "chase",
      camPitch: -10, mode: "fly",
      weather: { rain: 0.7, flash: 0, wet: 0.95 },
      rescue: {
        wingman: { x: 920, y: 286, z: 2020, heading: 11, roll: 3, speed: 67 },
      },
    });
    return true;
  }
  return false;
}
