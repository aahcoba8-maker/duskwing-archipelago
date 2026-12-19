// Deterministic screenshot states, reached through the same state the
// game itself flies with: ?shot=title|chase|ring|landing&seed=1 puts
// the plane, mission and camera exactly where a player could be.
import { RINGS } from "./config.js";

export function shotFromUrl() {
  const params = new URLSearchParams(window.location.search);
  return params.get("shot") || "";
}

function place(state, place_) {
  Object.assign(state.plane, place_.plane);
  state.mission.ringIndex = place_.ringIndex;
  state.mission.score = place_.score;
  state.mission.time = place_.time;
  state.view = place_.view;
  state.camHeading = state.plane.heading;
  state.camPitch = place_.camPitch;
  state.mode = place_.mode;
  state.message = place_.message || "";
  state.messageUntil = 1e9;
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
    });
    return true;
  }
  if (name === "chase") {
    // The cover: big plane over the sea, gold ring 1 ahead, the island
    // with its river, harbour town and runway spread out beyond it,
    // sun low to port, full HUD over it all.
    place(state, {
      plane: { x: 905, y: 392, z: 3240, heading: 344, pitch: 1, roll: -8,
        speed: 102, throttle: 0.66, fuel: 91, hull: 100, verticalSpeed: 180 },
      ringIndex: 0, score: 0, time: 9, view: "chase", camPitch: -9, mode: "fly",
    });
    return true;
  }
  if (name === "ring") {
    // Cockpit seat, threading ring 3 over the hills with gauges lit,
    // the river below and the sunset ahead to port.
    const ring = RINGS[2];
    place(state, {
      plane: { x: ring.x + 390, y: ring.y + 14, z: ring.z + 640, heading: 329,
        pitch: 0, roll: -10, speed: 96, throttle: 0.6, fuel: 78, hull: 100,
        verticalSpeed: 60 },
      ringIndex: 2, score: 2250, time: 52, view: "cockpit", camPitch: -4, mode: "fly",
    });
    return true;
  }
  if (name === "landing") {
    // Final approach to runway 36, offset a touch so the threshold,
    // centreline and edge lights read beside the plane, not under it.
    place(state, {
      plane: { x: 1095, y: 152, z: 2380, heading: 9, pitch: -4, roll: 4,
        speed: 68, throttle: 0.34, fuel: 54, hull: 100, verticalSpeed: -420 },
      ringIndex: 8, score: 9875, time: 176, view: "chase", camPitch: -10, mode: "fly",
    });
    return true;
  }
  return false;
}
