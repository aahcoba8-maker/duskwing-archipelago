// Painting the golden hour. Canvas 2D with our own perspective
// projection: a heightfield terrain mesh in painter's order, then the
// runway, town, lighthouse, trees and rings sorted by depth, then the
// plane large in frame. No WebGL, so it renders the same everywhere.
import {
  FOCAL, HARBOUR, LIGHTHOUSE, PALETTE, RING_RADIUS, RINGS, RUNWAY,
  SUN_AZIMUTH, SUN_ELEVATION, TOWN, VIEW_H, VIEW_W,
} from "./config.js";
import { heightAt, terrainColour } from "./terrain.js";
import { ringNormal } from "./mission.js";
import { clamp, headingDelta } from "./random.js";

const DEG = Math.PI / 180;
const CX = VIEW_W / 2;
const CY = VIEW_H / 2;

export function cameraFor(state) {
  const plane = state.plane;
  const back = state.view === "cockpit" ? 0 : 78;
  const lift = state.view === "cockpit" ? 9 : 34;
  const fx = Math.sin(state.camHeading * DEG);
  const fz = -Math.cos(state.camHeading * DEG);
  return {
    x: plane.x - fx * back,
    y: plane.y + lift,
    z: plane.z - fz * back,
    heading: state.camHeading,
    pitch: state.camPitch,
    roll: plane.roll * (state.view === "cockpit" ? 0.82 : 0.5),
  };
}

export function makeProjector(cam) {
  const h = cam.heading * DEG;
  const p = cam.pitch * DEG;
  const fwd = { x: Math.sin(h) * Math.cos(p), y: Math.sin(p), z: -Math.cos(h) * Math.cos(p) };
  const right = { x: Math.cos(h), y: 0, z: Math.sin(h) };
  const up = {
    x: right.y * fwd.z - right.z * fwd.y,
    y: right.z * fwd.x - right.x * fwd.z,
    z: right.x * fwd.y - right.y * fwd.x,
  };
  const rollRad = -cam.roll * DEG;
  const cosR = Math.cos(rollRad);
  const sinR = Math.sin(rollRad);
  return function project(x, y, z) {
    const dx = x - cam.x;
    const dy = y - cam.y;
    const dz = z - cam.z;
    const cz = dx * fwd.x + dy * fwd.y + dz * fwd.z;
    if (cz < 12) return null;
    const cx = dx * right.x + dy * right.y + dz * right.z;
    const cy = dx * up.x + dy * up.y + dz * up.z;
    let sx = (cx / cz) * FOCAL;
    let sy = -(cy / cz) * FOCAL;
    const rx = sx * cosR - sy * sinR;
    const ry = sx * sinR + sy * cosR;
    return { x: CX + rx, y: CY + ry, depth: cz, scale: FOCAL / cz };
  };
}

function hexRgb(hex) {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}

const FOG = hexRgb("#f2a56b");

export function buildTerrainMesh() {
  const step = 255;
  const extent = 4590;
  const cells = [];
  for (let gx = -extent; gx < extent; gx += step) {
    for (let gz = -extent; gz < extent; gz += step) {
      const corners = [
        [gx, gz], [gx + step, gz], [gx + step, gz + step], [gx, gz + step],
      ].map(([x, z]) => ({ x, z, y: Math.max(heightAt(x, z), -4) }));
      const midX = gx + step / 2;
      const midZ = gz + step / 2;
      const midH = heightAt(midX, midZ);
      const slope = clamp((heightAt(midX + 70, midZ) - heightAt(midX - 70, midZ)) / 160, -0.5, 0.5);
      const grain = 0.92 + (((gx * 73856093) ^ (gz * 19349663)) >>> 0) % 100 / 100 * 0.16;
      cells.push({
        corners, midX, midZ, midH, slope, grain,
        rgb: hexRgb(terrainColour(midX, midZ, midH)),
        sea: midH < 1.5,
      });
    }
  }
  return cells;
}

function drawSky(ctx, cam, now) {
  const horizonY = CY + Math.tan(cam.pitch * DEG) * FOCAL;
  const grad = ctx.createLinearGradient(0, 0, 0, Math.max(horizonY, 80));
  grad.addColorStop(0, PALETTE.skyTop);
  grad.addColorStop(0.42, "#5d4479");
  grad.addColorStop(0.72, PALETTE.skyLow);
  grad.addColorStop(1, PALETTE.skyGlow);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, Math.min(VIEW_H, Math.max(horizonY, 80) + 90));
  // The sea floor of the world, so no gap ever shows under the mesh.
  ctx.save();
  ctx.translate(CX, horizonY);
  ctx.rotate(-cam.roll * DEG);
  const sea = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  sea.addColorStop(0, "#e88a4e");
  sea.addColorStop(0.16, "#7a5a7e");
  sea.addColorStop(0.42, PALETTE.seaDeep);
  sea.addColorStop(1, "#0d3355");
  ctx.fillStyle = sea;
  ctx.fillRect(-VIEW_W * 0.75, 0, VIEW_W * 1.5, VIEW_H);
  ctx.restore();
  // Sun disc and glow, placed by its true azimuth from the camera.
  const sunOff = headingDelta(cam.heading, SUN_AZIMUTH);
  if (Math.abs(sunOff) < 58) {
    const sx = CX + Math.tan(sunOff * DEG) * FOCAL;
    const sy = horizonY - Math.tan((SUN_ELEVATION + cam.pitch) * DEG) * FOCAL * 0.55;
    const glow = ctx.createRadialGradient(sx, sy, 8, sx, sy, 330);
    glow.addColorStop(0, "rgba(255,243,196,0.95)");
    glow.addColorStop(0.24, "rgba(255,179,71,0.55)");
    glow.addColorStop(1, "rgba(255,140,60,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(sx - 340, sy - 340, 680, 680);
    ctx.beginPath();
    ctx.arc(sx, sy, 46, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.sunCore;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(sx, sy, 58, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255,220,150,0.8)";
    ctx.lineWidth = 5;
    ctx.stroke();
  }
  // Early stars up where the sky is still indigo.
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  for (let i = 0; i < 70; i++) {
    const x = (i * 173.3) % VIEW_W;
    const y = (i * 97.7) % 190;
    ctx.globalAlpha = 0.25 + ((i * 37) % 10) / 18;
    ctx.fillRect(x, y, 2.4, 2.4);
  }
  ctx.globalAlpha = 1;
  void now;
}

function drawClouds(ctx, project, scenery, now) {
  const puffs = [];
  for (const cloud of scenery.clouds) {
    const drift = ((now * 7 + cloud.x) % 10800 + 10800) % 10800 - 5400;
    const p = project(drift, cloud.y, cloud.z);
    if (!p || p.depth > 5600) continue;
    puffs.push({ p, cloud });
  }
  puffs.sort((a, b) => b.p.depth - a.p.depth);
  for (const { p, cloud } of puffs) {
    const w = cloud.size * p.scale;
    if (w < 26 || p.x < -w || p.x > VIEW_W + w || p.y < -120) continue;
    const warm = cloud.tone > 0.5;
    ctx.fillStyle = warm ? "rgba(255,183,140,0.82)" : "rgba(238,214,232,0.78)";
    for (const [ox, oy, s] of [[0, 0, 1], [-0.42, 0.1, 0.66], [0.44, 0.08, 0.72], [0.05, -0.24, 0.6]]) {
      ctx.beginPath();
      ctx.ellipse(p.x + ox * w, p.y + oy * w * 0.32, w * 0.34 * s, w * 0.13 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "rgba(214,120,110,0.35)";
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + w * 0.09, w * 0.4, w * 0.07, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTerrain(ctx, project, mesh, cam) {
  const visible = [];
  for (const cell of mesh) {
    const dx = cell.midX - cam.x;
    const dz = cell.midZ - cam.z;
    if (dx * dx + dz * dz > 5400 * 5400) continue;
    const pts = cell.corners.map((c) => project(c.x, c.y, c.z));
    if (pts.some((p) => !p)) continue;
    if (pts.every((p) => p.x < -60) || pts.every((p) => p.x > VIEW_W + 60)) continue;
    if (pts.every((p) => p.y < -60) || pts.every((p) => p.y > VIEW_H + 60)) continue;
    visible.push({ cell, pts, depth: pts[0].depth });
  }
  visible.sort((a, b) => b.depth - a.depth);
  for (const { cell, pts, depth } of visible) {
    const fogT = clamp((depth - 1700) / 4600, 0, 0.72);
    const shade = (cell.sea ? 1 : 1.08 - cell.slope * 0.55) * cell.grain;
    const [r, g, b] = cell.rgb;
    const mix = (v, f) => Math.round(clamp(v * shade, 0, 255) * (1 - fogT) + f * fogT);
    ctx.fillStyle = "rgb(" + mix(r, FOG[0]) + "," + mix(g, FOG[1]) + "," + mix(b, FOG[2]) + ")";
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fill();
    if (!cell.sea && cell.midH > 12) {
      ctx.strokeStyle = "rgba(255,190,120,0.14)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
}

function quad(ctx, project, points, fill) {
  const pts = points.map(([x, y, z]) => project(x, y, z));
  if (pts.some((p) => !p)) return null;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fill();
  return pts;
}

function drawRunway(ctx, project, now) {
  const { cx, cz, length, width, elevation } = RUNWAY;
  const y = elevation + 2.5;
  const x0 = cx - width / 2;
  const x1 = cx + width / 2;
  const z0 = cz - length / 2; // north end
  const z1 = cz + length / 2; // south threshold, runway 36
  quad(ctx, project, [[x0 - 26, y - 1, z0 - 40], [x1 + 26, y - 1, z0 - 40],
    [x1 + 26, y - 1, z1 + 40], [x0 - 26, y - 1, z1 + 40]], "#c9b183");
  quad(ctx, project, [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], PALETTE.asphalt);
  // Threshold piano keys at both ends.
  for (const endZ of [z1, z0]) {
    const dir = endZ === z1 ? -1 : 1;
    for (let i = 0; i < 8; i++) {
      const sx = x0 + 7 + i * ((width - 14) / 8);
      quad(ctx, project, [[sx, y + 0.6, endZ + dir * 14], [sx + 7, y + 0.6, endZ + dir * 14],
        [sx + 7, y + 0.6, endZ + dir * 92], [sx, y + 0.6, endZ + dir * 92]], "#f4f6f8");
    }
  }
  // Centreline dashes and touchdown-zone bars.
  for (let z = z0 + 130; z < z1 - 110; z += 118) {
    quad(ctx, project, [[cx - 3.4, y + 0.6, z], [cx + 3.4, y + 0.6, z],
      [cx + 3.4, y + 0.6, z + 58], [cx - 3.4, y + 0.6, z + 58]], "#ffd98a");
  }
  for (const dz of [210, 300]) {
    for (const side of [-1, 1]) {
      quad(ctx, project, [[cx + side * 20 - 5, y + 0.6, z1 - dz], [cx + side * 20 + 5, y + 0.6, z1 - dz],
        [cx + side * 20 + 5, y + 0.6, z1 - dz + 62], [cx + side * 20 - 5, y + 0.6, z1 - dz + 62]], "#f4f6f8");
    }
  }
  // Runway number, read on final approach.
  const numAt = project(cx, y + 2, z1 - 150);
  if (numAt && numAt.depth < 2600) {
    ctx.font = "800 " + clamp(150 * numAt.scale, 12, 86) + "px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("36", numAt.x, numAt.y);
  }
  // Edge lights, lit amber, and green threshold lamps.
  for (let z = z0; z <= z1; z += 125) {
    for (const side of [-1, 1]) {
      const p = project(cx + side * (width / 2 + 13), y + 5, z);
      if (!p || p.depth > 4200) continue;
      const r = clamp(7 * p.scale, 1.6, 7);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = "#ffcf6e";
      ctx.fill();
    }
  }
  // Hangar, apron and windsock beside the strip.
  quad(ctx, project, [[x0 - 330, y - 1, cz + 260], [x0 - 60, y - 1, cz + 260],
    [x0 - 60, y - 1, cz + 520], [x0 - 330, y - 1, cz + 520]], "#9aa3ad");
  const hangar = project(x0 - 195, y, cz + 390);
  if (hangar && hangar.depth < 4200) {
    const w = 250 * hangar.scale;
    const hgt = 86 * hangar.scale;
    ctx.fillStyle = "#5d6d7e";
    ctx.fillRect(hangar.x - w / 2, hangar.y - hgt, w, hgt);
    ctx.fillStyle = "#e4572e";
    ctx.beginPath();
    ctx.moveTo(hangar.x - w / 2 - 8, hangar.y - hgt);
    ctx.lineTo(hangar.x, hangar.y - hgt - hgt * 0.55);
    ctx.lineTo(hangar.x + w / 2 + 8, hangar.y - hgt);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#2b3442";
    ctx.fillRect(hangar.x - w * 0.3, hangar.y - hgt * 0.78, w * 0.6, hgt * 0.78);
  }
  const sockBase = project(x1 + 86, y, z1 - 190);
  if (sockBase && sockBase.depth < 3600) {
    const poleH = 64 * sockBase.scale;
    ctx.strokeStyle = "#e8edf2";
    ctx.lineWidth = Math.max(2, 4 * sockBase.scale);
    ctx.beginPath();
    ctx.moveTo(sockBase.x, sockBase.y);
    ctx.lineTo(sockBase.x, sockBase.y - poleH);
    ctx.stroke();
    const flap = Math.sin(now * 3.1) * 5 * sockBase.scale;
    ctx.fillStyle = "#ff7a3c";
    ctx.beginPath();
    ctx.moveTo(sockBase.x, sockBase.y - poleH);
    ctx.lineTo(sockBase.x + 58 * sockBase.scale, sockBase.y - poleH + 8 * sockBase.scale + flap);
    ctx.lineTo(sockBase.x, sockBase.y - poleH + 17 * sockBase.scale);
    ctx.closePath();
    ctx.fill();
  }
}

function drawTree(ctx, p, tree) {
  const s = tree.size * p.scale;
  if (s < 3) return;
  ctx.strokeStyle = "#5d4128";
  ctx.lineWidth = Math.max(1.4, s * 0.09);
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(p.x, p.y - s * 0.55);
  ctx.stroke();
  if (tree.palm) {
    ctx.strokeStyle = tree.tone > 0.5 ? "#2e8b57" : "#35a065";
    ctx.lineWidth = Math.max(1.6, s * 0.1);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI - Math.PI * 0.08;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - s * 0.55);
      ctx.quadraticCurveTo(
        p.x + Math.cos(a) * s * 0.55, p.y - s * 0.55 - Math.sin(a) * s * 0.34,
        p.x + Math.cos(a) * s * 0.78, p.y - s * 0.55 - Math.sin(a) * s * 0.1 + s * 0.16);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = tree.tone > 0.5 ? "#256b3a" : "#2f7d43";
    for (const [w, top] of [[0.62, 0.5], [0.46, 0.78], [0.3, 1.05]]) {
      ctx.beginPath();
      ctx.moveTo(p.x - s * w / 2, p.y - s * (top - 0.34));
      ctx.lineTo(p.x, p.y - s * top);
      ctx.lineTo(p.x + s * w / 2, p.y - s * (top - 0.34));
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawHouse(ctx, p, house) {
  const w = house.w * p.scale;
  const hgt = house.hgt * p.scale;
  if (w < 3) return;
  const walls = ["#f2e3c6", "#e8cfae", "#f6ead2", "#e3b48f"][Math.floor(house.tone * 4) % 4];
  ctx.fillStyle = walls;
  ctx.fillRect(p.x - w / 2, p.y - hgt, w, hgt);
  ctx.fillStyle = house.tone > 0.5 ? "#b5502f" : "#8c4a3a";
  ctx.beginPath();
  ctx.moveTo(p.x - w / 2 - w * 0.12, p.y - hgt);
  ctx.lineTo(p.x, p.y - hgt - hgt * 0.52);
  ctx.lineTo(p.x + w / 2 + w * 0.12, p.y - hgt);
  ctx.closePath();
  ctx.fill();
  if (house.lit && w > 9) {
    ctx.fillStyle = "#ffd76e";
    ctx.fillRect(p.x - w * 0.28, p.y - hgt * 0.62, Math.max(2.4, w * 0.18), Math.max(2.4, hgt * 0.24));
    ctx.fillRect(p.x + w * 0.12, p.y - hgt * 0.62, Math.max(2.4, w * 0.18), Math.max(2.4, hgt * 0.24));
  }
}

function drawLighthouse(ctx, project, now) {
  const baseY = heightAt(LIGHTHOUSE.x, LIGHTHOUSE.z);
  const base = project(LIGHTHOUSE.x, baseY, LIGHTHOUSE.z);
  const top = project(LIGHTHOUSE.x, baseY + LIGHTHOUSE.height, LIGHTHOUSE.z);
  if (!base || !top || base.depth > 6500) return;
  const wBase = 44 * base.scale;
  const wTop = 27 * top.scale;
  for (let i = 0; i < 5; i++) {
    const t0 = i / 5;
    const t1 = (i + 1) / 5;
    const y0 = base.y + (top.y - base.y) * t0;
    const y1 = base.y + (top.y - base.y) * t1;
    const w0 = wBase + (wTop - wBase) * t0;
    const w1 = wBase + (wTop - wBase) * t1;
    ctx.fillStyle = i % 2 ? "#e4572e" : "#fff6e8";
    ctx.beginPath();
    ctx.moveTo(base.x - w0 / 2, y0);
    ctx.lineTo(base.x + w0 / 2, y0);
    ctx.lineTo(base.x + w1 / 2, y1);
    ctx.lineTo(base.x - w1 / 2, y1);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = "#22304a";
  ctx.fillRect(top.x - wTop * 0.72, top.y - 20 * top.scale, wTop * 1.44, 20 * top.scale);
  ctx.beginPath();
  ctx.moveTo(top.x - wTop * 0.85, top.y - 20 * top.scale);
  ctx.lineTo(top.x, top.y - 52 * top.scale);
  ctx.lineTo(top.x + wTop * 0.85, top.y - 20 * top.scale);
  ctx.closePath();
  ctx.fill();
  const lampY = top.y - 12 * top.scale;
  const beamA = now * 0.55;
  const beamLen = 300 * top.scale;
  const grad = ctx.createLinearGradient(top.x, lampY, top.x + Math.cos(beamA) * beamLen, lampY);
  grad.addColorStop(0, "rgba(255,240,180,0.75)");
  grad.addColorStop(1, "rgba(255,240,180,0)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(top.x, lampY);
  ctx.lineTo(top.x + Math.cos(beamA) * beamLen, lampY - 34 * top.scale + Math.sin(beamA) * 26 * top.scale);
  ctx.lineTo(top.x + Math.cos(beamA) * beamLen, lampY + 34 * top.scale + Math.sin(beamA) * 26 * top.scale);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(top.x, lampY, Math.max(3, 11 * top.scale), 0, Math.PI * 2);
  ctx.fillStyle = "#fff3c4";
  ctx.fill();
}

function drawBoat(ctx, project, now) {
  const bob = Math.sin(now * 1.3) * 2.5;
  const p = project(HARBOUR.x, 4 + bob, HARBOUR.z);
  if (!p || p.depth > 5200) return;
  const w = 130 * p.scale;
  const hgt = 30 * p.scale;
  ctx.fillStyle = "#f4f6f8";
  ctx.beginPath();
  ctx.moveTo(p.x - w / 2, p.y);
  ctx.lineTo(p.x + w / 2, p.y);
  ctx.lineTo(p.x + w * 0.34, p.y + hgt);
  ctx.lineTo(p.x - w * 0.34, p.y + hgt);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#e4572e";
  ctx.fillRect(p.x - w * 0.16, p.y - hgt * 0.9, w * 0.34, hgt * 0.9);
  ctx.strokeStyle = "#e8edf2";
  ctx.lineWidth = Math.max(1.6, 3.4 * p.scale);
  ctx.beginPath();
  ctx.moveTo(p.x + w * 0.22, p.y);
  ctx.lineTo(p.x + w * 0.22, p.y - hgt * 3.1);
  ctx.stroke();
  ctx.fillStyle = "rgba(255,246,230,0.92)";
  ctx.beginPath();
  ctx.moveTo(p.x + w * 0.22, p.y - hgt * 3.05);
  ctx.lineTo(p.x + w * 0.22, p.y - hgt * 0.4);
  ctx.lineTo(p.x + w * 0.52, p.y - hgt * 0.4);
  ctx.closePath();
  ctx.fill();
}

function drawScenery(ctx, project, scenery, now) {
  const items = [];
  for (const tree of scenery.trees) {
    const p = project(tree.x, tree.y, tree.z);
    if (p && p.depth < 3400) items.push({ p, kind: "tree", item: tree });
  }
  for (const house of scenery.houses) {
    const p = project(house.x, house.y, house.z);
    if (p && p.depth < 4300) items.push({ p, kind: "house", item: house });
  }
  items.sort((a, b) => b.p.depth - a.p.depth);
  for (const entry of items) {
    if (entry.kind === "tree") drawTree(ctx, entry.p, entry.item);
    else drawHouse(ctx, entry.p, entry.item);
  }
  drawBoat(ctx, project, now);
  drawLighthouse(ctx, project, now);
  // Sun glitter on the water.
  ctx.fillStyle = "#ffd98a";
  for (const dot of scenery.sparkle) {
    const p = project(dot.x, 1.5, dot.z);
    if (!p || p.depth > 5600) continue;
    const twinkle = 0.25 + 0.55 * Math.abs(Math.sin(now * 1.7 + dot.phase));
    ctx.globalAlpha = twinkle;
    const w = clamp(26 * p.scale, 2, 22);
    ctx.fillRect(p.x - w / 2, p.y, w, Math.max(1.4, w * 0.14));
  }
  ctx.globalAlpha = 1;
}

function drawRings(ctx, project, state, now) {
  const order = RINGS.map((ring, i) => ({ ring, i })).reverse();
  for (const { ring, i } of order) {
    if (i < state.mission.ringIndex) continue;
    const active = i === state.mission.ringIndex;
    const n = ringNormal(i);
    // Two axes spanning the hoop, perpendicular to the course direction.
    const side = Math.abs(n.y) < 0.9
      ? norm({ x: -n.z, y: 0, z: n.x })
      : { x: 1, y: 0, z: 0 };
    const upAxis = norm({
      x: n.y * side.z - n.z * side.y,
      y: n.z * side.x - n.x * side.z,
      z: n.x * side.y - n.y * side.x,
    });
    const pulse = active ? 1 + Math.sin(now * 4.2) * 0.035 : 1;
    const pts = [];
    let ok = true;
    for (let s = 0; s <= 36; s++) {
      const a = (s / 36) * Math.PI * 2;
      const px = ring.x + (side.x * Math.cos(a) + upAxis.x * Math.sin(a)) * RING_RADIUS * pulse;
      const py = ring.y + (side.y * Math.cos(a) + upAxis.y * Math.sin(a)) * RING_RADIUS * pulse;
      const pz = ring.z + (side.z * Math.cos(a) + upAxis.z * Math.sin(a)) * RING_RADIUS * pulse;
      const p = project(px, py, pz);
      if (!p) { ok = false; break; }
      pts.push(p);
    }
    if (!ok) continue;
    const centre = project(ring.x, ring.y, ring.z);
    if (!centre) continue;
    if (active) {
      ctx.beginPath();
      pts.forEach((p, s) => (s ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.closePath();
      ctx.fillStyle = "rgba(255,201,60,0.13)";
      ctx.fill();
    }
    ctx.beginPath();
    pts.forEach((p, s) => (s ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
    ctx.strokeStyle = active ? "rgba(255,201,60,0.28)" : "rgba(46,230,200,0.22)";
    ctx.lineWidth = clamp((active ? 34 : 22) * centre.scale, 6, 52);
    ctx.stroke();
    ctx.strokeStyle = active ? PALETTE.gold : "rgba(46,230,200,0.85)";
    ctx.lineWidth = clamp((active ? 17 : 11) * centre.scale, 3, 26);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.9)";
    ctx.lineWidth = clamp(4.5 * centre.scale, 1.2, 7);
    ctx.stroke();
    if (centre.depth < 3400) {
      const labelY = Math.min(...pts.map((p) => p.y)) - 16;
      ctx.font = "800 " + clamp(30 * centre.scale, 13, 34) + "px 'Segoe UI', system-ui, sans-serif";
      ctx.fillStyle = active ? "#ffe9b0" : "#b8fff2";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("RING " + (i + 1), centre.x, labelY);
    }
  }
}

function norm(v) {
  const len = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

// The plane, large in frame: cream and coral high-wing prop plane seen
// from behind and above, banking with the pilot, prop a spinning blur,
// canopy lit amber, red and green nav lights burning at the wingtips.
export function drawChasePlane(ctx, state, now) {
  const plane = state.plane;
  const bob = Math.sin(now * 2.1) * 3;
  ctx.save();
  ctx.translate(CX, 486 + bob - plane.pitch * 1.1);
  ctx.rotate(plane.roll * DEG * 0.92);
  const propAngle = now * (14 + plane.throttle * 30);
  // Prop blur disc ahead of the cowling.
  ctx.save();
  ctx.translate(0, -128);
  ctx.scale(1, 0.34);
  ctx.beginPath();
  ctx.arc(0, 0, 158, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(240,230,215,0.16)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,240,215,0.5)";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(0, 0, 150, propAngle, propAngle + 2.1);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 150, propAngle + Math.PI, propAngle + Math.PI + 2.1);
  ctx.stroke();
  ctx.restore();
  // Main wing with coral tips and aileron lines.
  const wing = ctx.createLinearGradient(-300, 0, 300, 0);
  wing.addColorStop(0, "#e4572e");
  wing.addColorStop(0.14, "#fff2d8");
  wing.addColorStop(0.5, "#ffe9c4");
  wing.addColorStop(0.86, "#fff2d8");
  wing.addColorStop(1, "#e4572e");
  ctx.fillStyle = wing;
  ctx.beginPath();
  ctx.moveTo(-302, -58);
  ctx.quadraticCurveTo(-306, -84, -272, -88);
  ctx.lineTo(-52, -104);
  ctx.lineTo(52, -104);
  ctx.lineTo(272, -88);
  ctx.quadraticCurveTo(306, -84, 302, -58);
  ctx.lineTo(58, -34);
  ctx.lineTo(-58, -34);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(29,53,87,0.55)";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.strokeStyle = "rgba(29,53,87,0.35)";
  ctx.lineWidth = 2.5;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 150, -92);
    ctx.lineTo(side * 168, -44);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(side * 236, -86);
    ctx.lineTo(side * 248, -50);
    ctx.stroke();
  }
  ctx.font = "800 25px 'Segoe UI', system-ui, sans-serif";
  ctx.fillStyle = "rgba(29,53,87,0.8)";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("DW-8", -196, -68);
  ctx.fillText("DUSKWING", 196, -68);
  // Wing struts down to the fuselage.
  ctx.strokeStyle = "#d8c9a8";
  ctx.lineWidth = 8;
  ctx.lineCap = "round";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 168, -48);
    ctx.lineTo(side * 40, 44);
    ctx.stroke();
  }
  // Fuselage: nose at the top, tapering to the tail nearest the camera.
  const body = ctx.createLinearGradient(-58, 0, 58, 0);
  body.addColorStop(0, "#f7d9ae");
  body.addColorStop(0.42, "#fff6e2");
  body.addColorStop(1, "#e8c9a0");
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-46, -148);
  ctx.quadraticCurveTo(0, -172, 46, -148);
  ctx.quadraticCurveTo(58, -70, 44, 30);
  ctx.quadraticCurveTo(34, 112, 22, 150);
  ctx.lineTo(-22, 150);
  ctx.quadraticCurveTo(-34, 112, -44, 30);
  ctx.quadraticCurveTo(-58, -70, -46, -148);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(29,53,87,0.5)";
  ctx.lineWidth = 3;
  ctx.stroke();
  // Coral cheatline along the spine.
  ctx.fillStyle = "#e4572e";
  ctx.beginPath();
  ctx.moveTo(-13, -150);
  ctx.lineTo(13, -150);
  ctx.lineTo(8, 148);
  ctx.lineTo(-8, 148);
  ctx.closePath();
  ctx.fill();
  // Lit canopy and side windows.
  const canopy = ctx.createRadialGradient(-12, -108, 6, 0, -96, 62);
  canopy.addColorStop(0, "#ffe9b0");
  canopy.addColorStop(0.55, "#f2a541");
  canopy.addColorStop(1, "#7a4a2e");
  ctx.fillStyle = canopy;
  ctx.beginPath();
  ctx.ellipse(0, -96, 40, 52, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#1d3557";
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -148);
  ctx.lineTo(0, -46);
  ctx.stroke();
  ctx.fillStyle = "rgba(255,220,150,0.92)";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * 43, -58, 9, 24, side * 0.18, 0, Math.PI * 2);
    ctx.fill();
  }
  // Cowling and spinner.
  ctx.fillStyle = "#e4572e";
  ctx.beginPath();
  ctx.ellipse(0, -146, 44, 30, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, -150, 15, 0, Math.PI * 2);
  ctx.fillStyle = "#fff2d8";
  ctx.fill();
  ctx.strokeStyle = "#1d3557";
  ctx.lineWidth = 3;
  ctx.stroke();
  // Tailplane and fin, closest to the camera.
  ctx.fillStyle = "#fff2d8";
  ctx.beginPath();
  ctx.moveTo(-128, 128);
  ctx.lineTo(-30, 104);
  ctx.lineTo(30, 104);
  ctx.lineTo(128, 128);
  ctx.lineTo(118, 156);
  ctx.lineTo(-118, 156);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(29,53,87,0.55)";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = "#e4572e";
  ctx.beginPath();
  ctx.moveTo(-7, 150);
  ctx.quadraticCurveTo(-9, 58, 4, 22);
  ctx.quadraticCurveTo(26, 60, 22, 150);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(7, 88, 15, 0, Math.PI * 2);
  ctx.fillStyle = "#ffc93c";
  ctx.fill();
  ctx.fillStyle = "#1d3557";
  ctx.font = "800 17px 'Segoe UI', system-ui, sans-serif";
  ctx.fillText("8", 7, 89);
  // Landing gear legs and wheels.
  ctx.strokeStyle = "#3a4356";
  ctx.lineWidth = 8;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 34, 36);
    ctx.lineTo(side * 66, 96);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(side * 70, 108, 17, 23, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#20242e";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(side * 70, 108, 7, 0, Math.PI * 2);
    ctx.fillStyle = "#c9d2dc";
    ctx.fill();
  }
  // Nav lights: red port, green starboard, white tail strobe.
  const strobe = Math.floor(now * 2.4) % 2 === 0;
  for (const [x, y, colour, r] of [[-300, -66, "#ff3b30", 10], [300, -66, "#2ee66b", 10],
    [0, 156, strobe ? "#ffffff" : "#ffd98a", 8]]) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = colour;
    ctx.fill();
  }
  // Warm rim light on the sun side.
  ctx.strokeStyle = "rgba(255,170,80,0.85)";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-302, -66);
  ctx.quadraticCurveTo(-200, -92, -56, -102);
  ctx.stroke();
  ctx.restore();
}

// Cockpit framing: pillars, glareshield edge, the long nose ahead and
// the prop blur sweeping across it. The gauges live in hud.js.
export function drawCockpitFrame(ctx, state, now) {
  const plane = state.plane;
  const shake = plane.stalled ? Math.sin(now * 42) * 3 : Math.sin(now * 9) * 0.8;
  ctx.save();
  ctx.translate(shake, 0);
  // Nose cowling over the panel line.
  const nose = ctx.createLinearGradient(CX - 190, 0, CX + 190, 0);
  nose.addColorStop(0, "#c94a26");
  nose.addColorStop(0.5, "#f0703f");
  nose.addColorStop(1, "#c94a26");
  ctx.fillStyle = nose;
  ctx.beginPath();
  ctx.moveTo(CX - 168, VIEW_H - 202);
  ctx.quadraticCurveTo(CX - 96, VIEW_H - 292, CX, VIEW_H - 298);
  ctx.quadraticCurveTo(CX + 96, VIEW_H - 292, CX + 168, VIEW_H - 202);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(255,220,170,0.8)";
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = "#fff2d8";
  ctx.beginPath();
  ctx.ellipse(CX, VIEW_H - 284, 27, 15, 0, 0, Math.PI * 2);
  ctx.fill();
  // Prop blur arc, kept faint so the ring ahead stays the subject.
  const a = now * (16 + plane.throttle * 34);
  ctx.strokeStyle = "rgba(255,240,215,0.34)";
  ctx.lineWidth = 9;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.ellipse(CX, VIEW_H - 288, 206, 76, 0, a, a + 1.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(CX, VIEW_H - 288, 206, 76, 0, a + Math.PI, a + Math.PI + 1.5);
  ctx.stroke();
  ctx.fillStyle = "rgba(240,230,215,0.07)";
  ctx.beginPath();
  ctx.ellipse(CX, VIEW_H - 288, 210, 79, 0, 0, Math.PI * 2);
  ctx.fill();
  // Windshield pillars and roof.
  ctx.fillStyle = "#141c2c";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(150, 0);
  ctx.lineTo(66, VIEW_H - 202);
  ctx.lineTo(0, VIEW_H - 202);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(VIEW_W, 0);
  ctx.lineTo(VIEW_W - 150, 0);
  ctx.lineTo(VIEW_W - 66, VIEW_H - 202);
  ctx.lineTo(VIEW_W, VIEW_H - 202);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(0, 0, VIEW_W, 34);
  ctx.strokeStyle = "rgba(255,179,71,0.65)";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(150, 0);
  ctx.lineTo(66, VIEW_H - 202);
  ctx.moveTo(VIEW_W - 150, 0);
  ctx.lineTo(VIEW_W - 66, VIEW_H - 202);
  ctx.stroke();
  ctx.restore();
}

function drawPlaneShadow(ctx, project, state) {
  const plane = state.plane;
  const ground = Math.max(heightAt(plane.x, plane.z), 0);
  const p = project(plane.x + 46, ground + 3, plane.z + 30);
  if (!p) return;
  const heightAbove = plane.y - ground;
  const w = clamp(190 * p.scale * (1 - heightAbove / 1400), 18, 190);
  ctx.fillStyle = "rgba(10,18,34," + clamp(0.42 - heightAbove / 1600, 0.08, 0.42) + ")";
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, w, w * 0.24, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawBirds(ctx, project, now) {
  ctx.strokeStyle = "rgba(29,38,64,0.85)";
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  for (let i = 0; i < 7; i++) {
    const bx = -1500 + ((now * 42 + i * 390) % 3200);
    const bz = 900 - i * 260;
    const by = 470 + Math.sin(now * 1.4 + i) * 26;
    const p = project(bx, by, bz);
    if (!p || p.depth > 4200) continue;
    const s = clamp(30 * p.scale, 4, 26);
    const flap = Math.sin(now * 7 + i * 1.7) * s * 0.42;
    ctx.beginPath();
    ctx.moveTo(p.x - s, p.y - flap);
    ctx.quadraticCurveTo(p.x - s * 0.3, p.y + s * 0.18, p.x, p.y);
    ctx.quadraticCurveTo(p.x + s * 0.3, p.y + s * 0.18, p.x + s, p.y - flap);
    ctx.stroke();
  }
}

// The whole frame, back to front.
export function drawScene(ctx, state, mesh, scenery, now) {
  const cam = cameraFor(state);
  const project = makeProjector(cam);
  drawSky(ctx, cam, now);
  drawClouds(ctx, project, scenery, now);
  drawTerrain(ctx, project, mesh, cam);
  drawRunway(ctx, project, now);
  drawScenery(ctx, project, scenery, now);
  drawPlaneShadow(ctx, project, state);
  drawBirds(ctx, project, now);
  drawRings(ctx, project, state, now);
  if (state.view === "chase") drawChasePlane(ctx, state, now);
  else drawCockpitFrame(ctx, state, now);
  // Golden-hour vignette to seat the frame, pre-rendered once.
  ctx.drawImage(vignetteCanvas(), 0, 0);
  void TOWN;
}

let vignetteCache = null;
function vignetteCanvas() {
  if (vignetteCache) return vignetteCache;
  const off = document.createElement("canvas");
  off.width = VIEW_W;
  off.height = VIEW_H;
  const octx = off.getContext("2d");
  const vig = octx.createRadialGradient(CX, CY, 420, CX, CY, 860);
  vig.addColorStop(0, "rgba(40,16,40,0)");
  vig.addColorStop(1, "rgba(40,16,40,0.34)");
  octx.fillStyle = vig;
  octx.fillRect(0, 0, VIEW_W, VIEW_H);
  vignetteCache = off;
  return off;
}
