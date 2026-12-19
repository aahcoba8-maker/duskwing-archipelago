// The glass: altitude, speed and heading big enough to read at a glance,
// a compass tape across the top, the objective and guide arrow, fuel and
// hull bars, a live minimap, and lit instrument gauges in both views.
import { PALETTE, RESCUE_BOAT, RINGS, RIVER, RUNWAY, VIEW_H, VIEW_W } from "./config.js";
import { altitudeFeet } from "./flight.js";
import { formatTime, objectiveText, targetBearing } from "./mission.js";
import { weatherLabel } from "./weather.js";
import { clamp, headingDelta, wrapHeading } from "./random.js";

const FONT = "'Segoe UI', system-ui, -apple-system, sans-serif";

export function panel(ctx, x, y, w, h, radius = 14) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = "rgba(10,18,36,0.52)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,201,60,0.45)";
  ctx.lineWidth = 1.6;
  ctx.stroke();
}

function label(ctx, text, x, y, size = 15, colour = "#ffd98a", align = "left") {
  ctx.font = "700 " + size + "px " + FONT;
  ctx.fillStyle = colour;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(text, x, y);
}

function bigNumber(ctx, text, x, y, size = 40, align = "left") {
  ctx.font = "800 " + size + "px " + FONT;
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(text, x, y);
}

export function drawCompassTape(ctx, heading) {
  const cx = VIEW_W / 2;
  panel(ctx, cx - 238, 10, 476, 38, 11);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(cx - 231, 13, 462, 32, 8);
  ctx.clip();
  const names = { 0: "N", 45: "NE", 90: "E", 135: "SE", 180: "S", 225: "SW", 270: "W", 315: "NW" };
  for (let deg = 0; deg < 360; deg += 15) {
    const off = headingDelta(heading, deg);
    if (Math.abs(off) > 62) continue;
    const x = cx + off * 4.1;
    const major = deg % 45 === 0;
    ctx.strokeStyle = major ? "#ffc93c" : "rgba(255,255,255,0.65)";
    ctx.lineWidth = major ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(x, major ? 31 : 36);
    ctx.lineTo(x, 45);
    ctx.stroke();
    if (major) label(ctx, names[deg], x, 22, 17, "#ffffff", "center");
    else if (deg % 30 === 0) label(ctx, String(deg / 10).padStart(2, "0"), x, 22, 13, "#cfe3ff", "center");
  }
  ctx.restore();
  ctx.fillStyle = "#ffc93c";
  ctx.beginPath();
  ctx.moveTo(cx - 9, 48);
  ctx.lineTo(cx + 9, 48);
  ctx.lineTo(cx, 59);
  ctx.closePath();
  ctx.fill();
}

function bar(ctx, x, y, w, fraction, colour) {
  ctx.fillStyle = "rgba(255,255,255,0.18)";
  ctx.beginPath();
  ctx.roundRect(x, y, w, 13, 6);
  ctx.fill();
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(8, w * clamp(fraction, 0, 1)), 13, 6);
  ctx.fill();
}

// Slim translucent bars along the bottom edge, so the storm-lit world
// fills the frame: altitude/speed/heading left, ring/time/score right,
// numbers still big enough to read at thumbnail size.
export function drawFlightPanels(ctx, state) {
  const plane = state.plane;
  const mission = state.mission;
  const y = VIEW_H - 92;
  panel(ctx, 14, y, 318, 78, 13);
  label(ctx, "ALTITUDE", 30, y + 17, 13);
  bigNumber(ctx, altitudeFeet(plane).toLocaleString("en-US"), 30, y + 44, 34);
  label(ctx, "FT", 30, y + 66, 12, "#cfe3ff");
  label(ctx, "SPEED", 150, y + 17, 13);
  bigNumber(ctx, String(Math.round(plane.speed)), 150, y + 44, 34);
  label(ctx, "KT", 150, y + 66, 12, "#cfe3ff");
  label(ctx, "HEADING", 232, y + 17, 13);
  bigNumber(ctx, String(Math.round(wrapHeading(plane.heading))).padStart(3, "0") + "°", 232, y + 44, 30);
  const vs = Math.round(plane.verticalSpeed / 50) * 50;
  label(ctx, (vs >= 0 ? "▲ +" : "▼ ") + vs, 232, y + 66, 12, "#cfe3ff");
  panel(ctx, VIEW_W - 332, y, 318, 78, 13);
  const rx = VIEW_W - 316;
  const phase = mission.ringIndex < 8 ? "RING " + (mission.ringIndex + 1) + " / 8"
    : mission.rescueDone ? "LANDING" : "RESCUE DROP";
  label(ctx, phase, rx, y + 17, 15, mission.ringIndex < 8 ? "#ffd98a" : "#ffab5e");
  label(ctx, "TIME " + formatTime(mission.time), rx + 118, y + 17, 15, "#ffffff");
  label(ctx, "SCORE " + mission.score.toLocaleString("en-US"), rx + 208, y + 17, 15, "#ffffff");
  label(ctx, "FUEL " + Math.round(plane.fuel) + "%", rx, y + 40, 13,
    plane.fuel < 18 ? "#ff7a5c" : "#ffd98a");
  bar(ctx, rx + 74, y + 34, 92, plane.fuel / 100, plane.fuel < 18 ? "#e4572e" : "#ffc93c");
  label(ctx, "HULL " + Math.round(plane.hull) + "%", rx + 180, y + 40, 13,
    plane.hull < 45 ? "#ff7a5c" : "#ffd98a");
  bar(ctx, rx + 254, y + 34, 46, plane.hull / 100, plane.hull < 45 ? "#e4572e" : "#2ee6c8");
  label(ctx, "THR " + Math.round(plane.throttle * 100) + "%", rx, y + 63, 13);
  bar(ctx, rx + 74, y + 57, 92, plane.throttle, "#ffb347");
  if (state.weather) label(ctx, weatherLabel(state.weather), rx + 180, y + 63, 12, "#a8d8f0");
}

export function drawObjective(ctx, state) {
  const text = objectiveText(state.mission);
  ctx.font = "800 22px " + FONT;
  const w = ctx.measureText(text).width + 48;
  panel(ctx, VIEW_W / 2 - w / 2, 58, w, 38, 19);
  label(ctx, text, VIEW_W / 2, 78, 22, "#ffffff", "center");
  const target = targetBearing(state.plane, state.mission);
  const ax = VIEW_W / 2 + w / 2 + 34;
  const ay = 77;
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(clamp(target.turn, -120, 120) * Math.PI / 180);
  ctx.fillStyle = PALETTE.gold;
  ctx.beginPath();
  ctx.moveTo(0, -17);
  ctx.lineTo(11, 10);
  ctx.lineTo(0, 4);
  ctx.lineTo(-11, 10);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  const metres = Math.round(target.distance);
  label(ctx, metres > 999 ? (metres / 1000).toFixed(1) + " KM" : metres + " M",
    ax + 30, ay, 16, "#ffe9b0", "left");
}

export function drawMinimap(ctx, state) {
  const w = 152;
  const h = 136;
  const x = VIEW_W - w - 14;
  const y = 58;
  panel(ctx, x, y, w, h, 14);
  const mapX = (wx) => x + 12 + ((wx + 3300) / 6600) * (w - 24);
  const mapY = (wz) => y + 12 + ((wz + 2700) / 5400) * (h - 24);
  ctx.fillStyle = "#1d5f7a";
  ctx.beginPath();
  ctx.roundRect(x + 8, y + 8, w - 16, h - 16, 10);
  ctx.fill();
  ctx.fillStyle = "#3c7f45";
  ctx.beginPath();
  ctx.ellipse(mapX(0), mapY(0), (2500 / 5800) * (w - 28), (2100 / 5000) * (h - 28), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#7fd4f2";
  ctx.lineWidth = 4;
  ctx.beginPath();
  RIVER.forEach(([rx, rz], i) => (i ? ctx.lineTo(mapX(rx), mapY(rz)) : ctx.moveTo(mapX(rx), mapY(rz))));
  ctx.stroke();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(mapX(RUNWAY.cx), mapY(RUNWAY.cz - RUNWAY.length / 2));
  ctx.lineTo(mapX(RUNWAY.cx), mapY(RUNWAY.cz + RUNWAY.length / 2));
  ctx.stroke();
  RINGS.forEach((ring, i) => {
    ctx.beginPath();
    ctx.arc(mapX(ring.x), mapY(ring.z), i === state.mission.ringIndex ? 8 : 5.5, 0, Math.PI * 2);
    ctx.fillStyle = i < state.mission.ringIndex ? "#2ee6c8" : i === state.mission.ringIndex ? "#ffc93c" : "rgba(255,255,255,0.75)";
    ctx.fill();
    ctx.strokeStyle = "#14213d";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  });
  // The stranded boat burns orange on the chart until supplies land.
  if (!state.mission.rescueDone) {
    const bx = mapX(state.rescue ? state.rescue.boat.x : RESCUE_BOAT.x);
    const by = mapY(state.rescue ? state.rescue.boat.z : RESCUE_BOAT.z);
    ctx.beginPath();
    ctx.arc(bx, by, 7, 0, Math.PI * 2);
    ctx.fillStyle = "#ff7a1e";
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.stroke();
    label(ctx, "SOS", bx, by - 14, 11, "#ffab5e", "center");
  }
  const px = mapX(state.plane.x);
  const py = mapY(state.plane.z);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(state.plane.heading * Math.PI / 180);
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "#e4572e";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -12);
  ctx.lineTo(8, 9);
  ctx.lineTo(0, 4);
  ctx.lineTo(-8, 9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  label(ctx, "N ↑", x + w - 24, y + 20, 15, "#ffffff", "center");
}

// One lit dial: dark face, amber ticks, white needle, name underneath.
export function drawGauge(ctx, x, y, r, name, value, min, max, text) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = "#101827";
  ctx.fill();
  ctx.strokeStyle = "#ffb347";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, r - 5, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(255,179,71,0.35)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    const inner = i % 5 === 0 ? r - 15 : r - 10;
    ctx.strokeStyle = i % 5 === 0 ? "#ffd98a" : "rgba(255,255,255,0.55)";
    ctx.lineWidth = i % 5 === 0 ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * inner, y + Math.sin(a) * inner);
    ctx.lineTo(x + Math.cos(a) * (r - 4), y + Math.sin(a) * (r - 4));
    ctx.stroke();
  }
  const frac = clamp((value - min) / (max - min), 0, 1);
  const needle = Math.PI * 0.75 + frac * Math.PI * 1.5;
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x - Math.cos(needle) * r * 0.22, y - Math.sin(needle) * r * 0.22);
  ctx.lineTo(x + Math.cos(needle) * (r - 13), y + Math.sin(needle) * (r - 13));
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, 5, 0, Math.PI * 2);
  ctx.fillStyle = "#ffc93c";
  ctx.fill();
  label(ctx, text, x, y + r * 0.52, Math.max(13, r * 0.34), "#ffffff", "center");
  label(ctx, name, x, y + r + 13, 13, "#ffd98a", "center");
}

export function drawHorizonGauge(ctx, x, y, r, pitch, roll) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(-roll * Math.PI / 180);
  const shift = clamp(pitch, -30, 30) * r / 42;
  ctx.fillStyle = "#3a7bd5";
  ctx.fillRect(-r * 1.6, -r * 1.6 + shift, r * 3.2, r * 1.6);
  ctx.fillStyle = "#8a5a33";
  ctx.fillRect(-r * 1.6, shift, r * 3.2, r * 1.6);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-r * 1.6, shift);
  ctx.lineTo(r * 1.6, shift);
  ctx.stroke();
  ctx.restore();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.strokeStyle = "#ffb347";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.strokeStyle = "#ffc93c";
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x - r * 0.62, y);
  ctx.lineTo(x - r * 0.2, y);
  ctx.lineTo(x, y + r * 0.16);
  ctx.lineTo(x + r * 0.2, y);
  ctx.lineTo(x + r * 0.62, y);
  ctx.stroke();
  label(ctx, "HORIZON", x, y + r + 13, 13, "#ffd98a", "center");
}

function gaugeRow(ctx, state, cx, cy, r, gap) {
  const plane = state.plane;
  const startX = cx - gap * 2;
  drawGauge(ctx, startX, cy, r, "AIRSPEED KT", plane.speed, 0, 180, String(Math.round(plane.speed)));
  drawGauge(ctx, startX + gap, cy, r, "ALTIMETER FT", altitudeFeet(plane), 0, 4000,
    altitudeFeet(plane).toLocaleString("en-US"));
  drawHorizonGauge(ctx, startX + gap * 2, cy, r, plane.pitch, plane.roll);
  drawGauge(ctx, startX + gap * 3, cy, r, "COMPASS", wrapHeading(plane.heading), 0, 360,
    String(Math.round(wrapHeading(plane.heading))).padStart(3, "0") + "°");
  drawGauge(ctx, startX + gap * 4, cy, r, "FUEL %", plane.fuel, 0, 100, String(Math.round(plane.fuel)));
}

// Chase view keeps a slim lit strip, so the instruments are flown in
// every view, not only from the cockpit seat.
export function drawInstrumentStrip(ctx, state) {
  panel(ctx, VIEW_W / 2 - 298, VIEW_H - 92, 596, 78, 13);
  gaugeRow(ctx, state, VIEW_W / 2, VIEW_H - 58, 26, 112);
}

// The cockpit panel proper: six big dials on a dark glareshield, with
// the vertical-speed gauge joining the row from the strip.
export function drawCockpitPanel(ctx, state) {
  const top = VIEW_H - 196;
  ctx.fillStyle = "#141c2c";
  ctx.beginPath();
  ctx.moveTo(0, VIEW_H);
  ctx.lineTo(0, top + 66);
  ctx.quadraticCurveTo(VIEW_W / 2, top - 26, VIEW_W, top + 66);
  ctx.lineTo(VIEW_W, VIEW_H);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(255,179,71,0.7)";
  ctx.lineWidth = 4;
  ctx.stroke();
  const plane = state.plane;
  const cy = top + 92;
  drawGauge(ctx, 168, cy, 50, "AIRSPEED KT", plane.speed, 0, 180, String(Math.round(plane.speed)));
  drawGauge(ctx, 352, cy, 50, "ALTIMETER FT", altitudeFeet(plane), 0, 4000,
    altitudeFeet(plane).toLocaleString("en-US"));
  drawHorizonGauge(ctx, 536, cy, 50, plane.pitch, plane.roll);
  drawGauge(ctx, 720, cy, 50, "COMPASS", wrapHeading(plane.heading), 0, 360,
    String(Math.round(wrapHeading(plane.heading))).padStart(3, "0") + "°");
  drawGauge(ctx, 904, cy, 50, "VERT FT/MIN", clamp(plane.verticalSpeed, -2000, 2000), -2000, 2000,
    String(Math.round(plane.verticalSpeed / 50) * 50));
  drawGauge(ctx, 1088, cy, 50, "FUEL %", plane.fuel, 0, 100, String(Math.round(plane.fuel)));
  bar(ctx, VIEW_W / 2 - 180, VIEW_H - 33, 360, plane.throttle, "#ffb347");
}

export function drawWarnings(ctx, state, now) {
  if (state.plane.stalled && state.mode === "fly") {
    if (Math.floor(now * 3) % 2 === 0) {
      panel(ctx, VIEW_W / 2 - 190, 112, 380, 50, 14);
      label(ctx, "⚠ STALL — NOSE DOWN, ADD POWER", VIEW_W / 2, 138, 23, "#ff8a70", "center");
    }
  } else if (state.message && now < state.messageUntil) {
    ctx.font = "800 30px " + FONT;
    const w = ctx.measureText(state.message).width + 56;
    panel(ctx, VIEW_W / 2 - w / 2, 110, w, 52, 16);
    label(ctx, state.message, VIEW_W / 2, 137, 30, "#ffffff", "center");
  }
  if (state.plane.fuel < 18 && state.mode === "fly") {
    label(ctx, "LOW FUEL — LAND SOON", VIEW_W / 2, 182, 19, "#ff8a70", "center");
  }
}

export function drawHud(ctx, state, now) {
  drawCompassTape(ctx, state.plane.heading);
  drawObjective(ctx, state);
  if (state.view === "chase") {
    drawMinimap(ctx, state);
    drawFlightPanels(ctx, state);
    drawInstrumentStrip(ctx, state);
  }
  drawWarnings(ctx, state, now);
}
