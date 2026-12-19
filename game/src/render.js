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

const FOG = hexRgb("#5d7ea6"); // blue-hour haze the hills fade into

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
      const slopeX = clamp((heightAt(midX + 70, midZ) - heightAt(midX - 70, midZ)) / 150, -0.65, 0.65);
      const slopeZ = clamp((heightAt(midX, midZ + 70) - heightAt(midX, midZ - 70)) / 150, -0.65, 0.65);
      const hash = ((gx * 73856093) ^ (gz * 19349663)) >>> 0;
      const grain = 0.9 + (hash % 100) / 100 * 0.2;
      const cornerHs = corners.map((c) => c.y);
      cells.push({
        corners, midX, midZ, midH, slopeX, slopeZ, grain, hash,
        // Field patches on the lowland: some cells read as pasture,
        // some as dark wet forest, so no hillside is one flat fill.
        patch: midH > 9 && midH < 150 ? (hash >> 7) % 4 : -1,
        coast: Math.min(...cornerHs) < 3 && Math.max(...cornerHs) > 3,
        rgb: hexRgb(terrainColour(midX, midZ, midH)),
        sea: midH < 1.5,
      });
    }
  }
  return cells;
}

function drawSky(ctx, cam, now, weather) {
  const horizonY = CY + Math.tan(cam.pitch * DEG) * FOCAL;
  const flash = weather ? weather.flash : 0;
  const grad = ctx.createLinearGradient(0, 0, 0, Math.max(horizonY, 80));
  grad.addColorStop(0, flash > 0.25 ? "#33507e" : PALETTE.skyTop);
  grad.addColorStop(0.45, flash > 0.25 ? "#3d6a96" : PALETTE.skyMid);
  grad.addColorStop(0.78, "#7a5a72");
  grad.addColorStop(0.93, PALETTE.skyLow);
  grad.addColorStop(1, PALETTE.skyGlow);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, Math.min(VIEW_H, Math.max(horizonY, 80) + 90));
  // Gold break along the horizon where the storm is clearing.
  const breakGlow = ctx.createLinearGradient(0, horizonY - 130, 0, horizonY + 30);
  breakGlow.addColorStop(0, "rgba(255,179,71,0)");
  breakGlow.addColorStop(0.82, "rgba(255,179,71,0.34)");
  breakGlow.addColorStop(1, "rgba(255,201,60,0.5)");
  ctx.fillStyle = breakGlow;
  ctx.fillRect(0, Math.max(0, horizonY - 130), VIEW_W, 160);
  // The sea floor of the world, so no gap ever shows under the mesh:
  // wet reflective water, gold at the horizon deepening to teal-navy.
  ctx.save();
  ctx.translate(CX, horizonY);
  ctx.rotate(-cam.roll * DEG);
  const sea = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  sea.addColorStop(0, "#d98a4e");
  sea.addColorStop(0.1, "#5d6a8a");
  sea.addColorStop(0.3, "#17456b");
  sea.addColorStop(0.62, PALETTE.seaDeep);
  sea.addColorStop(1, "#061f38");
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
    ctx.arc(sx, sy, 34, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.sunCore;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(sx, sy, 44, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255,220,150,0.8)";
    ctx.lineWidth = 4;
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

function drawClouds(ctx, project, scenery, now, weather) {
  const flash = weather ? weather.flash : 0;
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
    // Storm banks: dark slate bellies, gold-lit rims, and a pale
    // violet bloom inside whenever lightning fires behind them.
    if (flash > 0.08) {
      ctx.fillStyle = "rgba(196,214,255," + (flash * 0.5) + ")";
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, w * 0.46, w * 0.17, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Puffy bank built from overlapping lobes at varied heights, so it
    // never reads as a flat disc: dark bellies, lit tops, gold under-rim.
    const lobes = [[0, 0, 0.3], [-0.3, 0.05, 0.24], [0.32, 0.04, 0.26],
      [-0.12, -0.1, 0.24], [0.14, -0.12, 0.22], [-0.46, 0.1, 0.17], [0.48, 0.09, 0.18]];
    ctx.fillStyle = cloud.tone > 0.5 ? "rgba(42,58,92,0.82)" : "rgba(32,48,80,0.85)";
    for (const [ox, oy, s] of lobes) {
      ctx.beginPath();
      ctx.ellipse(p.x + ox * w, p.y + oy * w * 0.4, w * s, w * s * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "rgba(150,175,220,0.3)";
    for (const [ox, oy, s] of lobes.slice(3, 5)) {
      ctx.beginPath();
      ctx.ellipse(p.x + ox * w, p.y + oy * w * 0.4 - w * 0.045, w * s * 0.8, w * s * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "rgba(255,170,90,0.34)";
    for (const [ox, oy, s] of lobes.slice(0, 3)) {
      ctx.beginPath();
      ctx.ellipse(p.x + ox * w, p.y + oy * w * 0.4 + w * s * 0.42, w * s * 0.82, w * 0.028, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawTerrain(ctx, project, mesh, cam, now) {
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
  // Low gold sun in the north-west: faces turned to it burn warm and
  // bright, lee faces fall into blue shadow. That contrast, not the
  // base colour, is what makes the hills read as solid ground.
  const sunX = Math.sin(SUN_AZIMUTH * DEG);
  const sunZ = -Math.cos(SUN_AZIMUTH * DEG);
  const patchTint = [[1.07, 1.04, 0.84], [0.9, 0.97, 0.9], [0.98, 1.05, 0.94], [0.94, 0.94, 1.0]];
  for (const { cell, pts, depth } of visible) {
    const fogT = clamp((depth - 1500) / 4300, 0, 0.66);
    const facing = -(cell.slopeX * sunX + cell.slopeZ * sunZ);
    const shade = (cell.sea ? 0.96 + cell.grain * 0.08
      : 1.02 + facing * 0.85) * cell.grain;
    let [r, g, b] = cell.rgb;
    if (cell.patch >= 0) {
      const tint = patchTint[cell.patch];
      r *= tint[0]; g *= tint[1]; b *= tint[2];
    }
    // Warm the sun side, cool the lee side, then fade into haze.
    const warm = cell.sea ? 0 : clamp(facing, 0, 0.6);
    const cool = cell.sea ? 0 : clamp(-facing, 0, 0.6);
    const mix = (v, f, add) =>
      Math.round(clamp(v * shade + add, 0, 255) * (1 - fogT) + f * fogT);
    ctx.fillStyle = "rgb(" + mix(r, FOG[0], warm * 42 - cool * 14) + ","
      + mix(g, FOG[1], warm * 20 - cool * 4) + ","
      + mix(b, FOG[2], -warm * 22 + cool * 34) + ")";
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fill();
    if (!cell.sea && cell.midH > 12 && depth < 2600) {
      // Speckle: wet field texture so near ground is never one fill.
      ctx.fillStyle = "rgba(255,220,150,0.16)";
      for (let i = 0; i < 3; i++) {
        const fx = ((cell.hash >> (i * 5)) % 70) / 100 + 0.15;
        const fy = ((cell.hash >> (i * 5 + 3)) % 70) / 100 + 0.15;
        const sx = pts[0].x + (pts[2].x - pts[0].x) * fx;
        const sy = pts[0].y + (pts[2].y - pts[0].y) * fy;
        ctx.fillRect(sx, sy, 3.2, 2);
      }
    }
    if (cell.coast && depth < 3200) {
      // Foam flecks breathing along the waterline inside the cell —
      // never a stroked quad, which would grid the whole coast.
      const foamA = 0.14 + 0.2 * Math.abs(Math.sin(now * 1.15 + cell.hash % 7));
      ctx.fillStyle = "rgba(235,248,255," + foamA + ")";
      for (let i = 0; i < 3; i++) {
        const fx = ((cell.hash >> (i * 4)) % 80) / 100 + 0.1;
        const fy = ((cell.hash >> (i * 4 + 2)) % 80) / 100 + 0.1;
        const sx = pts[0].x + (pts[2].x - pts[0].x) * fx;
        const sy = pts[0].y + (pts[2].y - pts[0].y) * fy;
        const w = clamp(46 * pts[0].scale, 2, 13);
        ctx.beginPath();
        ctx.ellipse(sx, sy, w, w * 0.22, 0, 0, Math.PI * 2);
        ctx.fill();
      }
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
    [x1 + 26, y - 1, z1 + 40], [x0 - 26, y - 1, z1 + 40]], "#8a7a5e");
  // Wet asphalt: near-black with a pale sky sheen down its length.
  quad(ctx, project, [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], PALETTE.asphalt);
  quad(ctx, project, [[cx - width * 0.3, y + 0.3, z0 + 30], [cx + width * 0.3, y + 0.3, z0 + 30],
    [cx + width * 0.3, y + 0.3, z1 - 30], [cx - width * 0.3, y + 0.3, z1 - 30]],
    "rgba(150,190,230,0.16)");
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
  // Edge lights burning through the rain, each with a halo and a
  // shimmering reflection streak on the wet tarmac toward the camera.
  for (let z = z0; z <= z1; z += 125) {
    for (const side of [-1, 1]) {
      const p = project(cx + side * (width / 2 + 13), y + 5, z);
      if (!p || p.depth > 4200) continue;
      const r = clamp(7 * p.scale, 1.6, 7);
      const flicker = 0.82 + 0.18 * Math.sin(now * 7 + z * 0.05 + side);
      ctx.fillStyle = "rgba(255,190,90," + (0.32 * flicker) + ")";
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 3.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,207,110," + (0.4 * flicker) + ")";
      const streak = clamp(150 * p.scale, 4, 64);
      ctx.fillRect(p.x - r * 0.55, p.y + r * 0.6, r * 1.1, streak);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = "#ffe6a8";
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
    ctx.strokeStyle = tree.tone > 0.5 ? "#1d6b4a" : "#257a52";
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
    ctx.fillStyle = tree.tone > 0.5 ? "#174f30" : "#1d5c38";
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
  const walls = ["#7a6a72", "#6e5f6e", "#84747a", "#75626a"][Math.floor(house.tone * 4) % 4];
  ctx.fillStyle = walls;
  ctx.fillRect(p.x - w / 2, p.y - hgt, w, hgt);
  // Warm light spilling from the walls onto the wet street.
  ctx.fillStyle = "rgba(255,190,100,0.14)";
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + hgt * 0.06, w * 0.72, hgt * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = house.tone > 0.5 ? "#6e3626" : "#57303a";
  ctx.beginPath();
  ctx.moveTo(p.x - w / 2 - w * 0.12, p.y - hgt);
  ctx.lineTo(p.x, p.y - hgt - hgt * 0.52);
  ctx.lineTo(p.x + w / 2 + w * 0.12, p.y - hgt);
  ctx.closePath();
  ctx.fill();
  if (house.lit && w > 7) {
    ctx.fillStyle = "rgba(255,205,110,0.35)";
    ctx.fillRect(p.x - w * 0.34, p.y - hgt * 0.7, w * 0.3, hgt * 0.4);
    ctx.fillRect(p.x + w * 0.06, p.y - hgt * 0.7, w * 0.3, hgt * 0.4);
    ctx.fillStyle = "#ffe29a";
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
  const beamLen = 430 * top.scale;
  const grad = ctx.createLinearGradient(top.x, lampY, top.x + Math.cos(beamA) * beamLen, lampY);
  grad.addColorStop(0, "rgba(255,244,196,0.55)");
  grad.addColorStop(0.5, "rgba(255,240,180,0.2)");
  grad.addColorStop(1, "rgba(255,240,180,0)");
  ctx.fillStyle = grad;
  for (const dir of [1, -1]) {
    ctx.beginPath();
    ctx.moveTo(top.x, lampY);
    ctx.lineTo(top.x + dir * Math.cos(beamA) * beamLen,
      lampY - 34 * top.scale + dir * Math.sin(beamA) * 26 * top.scale);
    ctx.lineTo(top.x + dir * Math.cos(beamA) * beamLen,
      lampY + 34 * top.scale + dir * Math.sin(beamA) * 26 * top.scale);
    ctx.closePath();
    ctx.fill();
  }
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

// A shimmering reflection streak on wet water under a light source.
function reflection(ctx, p, colour, width, length, alpha, now, phase) {
  if (!p) return;
  // Broken horizontal streaks narrowing with depth, like light on
  // rain-rippled water — never a solid trapezoid.
  ctx.fillStyle = colour;
  const rows = 7;
  for (let i = 0; i < rows; i++) {
    const t = i / rows;
    const wobble = Math.sin(now * 3.2 + phase + i * 1.7) * width * 0.14;
    const w = width * (1 - t * 0.72) * (0.75 + 0.25 * Math.sin(now * 5 + i * 2.3 + phase));
    ctx.globalAlpha = alpha * (1 - t * 0.75);
    ctx.fillRect(p.x - w / 2 + wobble, p.y + t * length, w, Math.max(1.6, length / rows * 0.34));
  }
  ctx.globalAlpha = 1;
}

function drawHull(ctx, p, w, hgt, hullColour, cabinColour) {
  // Fishing hull in profile: raked bow to starboard, flat stern,
  // wheelhouse aft, mast with a working light.
  ctx.fillStyle = hullColour;
  ctx.beginPath();
  ctx.moveTo(p.x - w / 2, p.y - hgt * 0.24);
  ctx.lineTo(p.x + w * 0.3, p.y - hgt * 0.24);
  ctx.quadraticCurveTo(p.x + w * 0.52, p.y - hgt * 0.1, p.x + w * 0.44, p.y + hgt * 0.42);
  ctx.quadraticCurveTo(p.x, p.y + hgt * 0.95, p.x - w * 0.42, p.y + hgt * 0.72);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(20,34,58,0.35)";
  ctx.fillRect(p.x - w / 2, p.y + hgt * 0.34, w * 0.94, hgt * 0.16);
  ctx.fillStyle = cabinColour;
  ctx.fillRect(p.x - w * 0.34, p.y - hgt * 1.05, w * 0.34, hgt * 0.85);
  ctx.fillStyle = "rgba(20,34,58,0.55)";
  ctx.fillRect(p.x - w * 0.38, p.y - hgt * 1.18, w * 0.42, hgt * 0.16);
  ctx.fillStyle = "#ffe29a";
  ctx.fillRect(p.x - w * 0.28, p.y - hgt * 0.9, Math.max(2, w * 0.09), Math.max(2, hgt * 0.32));
  ctx.fillRect(p.x - w * 0.14, p.y - hgt * 0.9, Math.max(2, w * 0.09), Math.max(2, hgt * 0.32));
  ctx.strokeStyle = "#d8dee6";
  ctx.lineWidth = Math.max(1.4, w * 0.018);
  ctx.beginPath();
  ctx.moveTo(p.x + w * 0.16, p.y - hgt * 0.2);
  ctx.lineTo(p.x + w * 0.16, p.y - hgt * 2.2);
  ctx.stroke();
  ctx.fillStyle = "#fff3c4";
  ctx.beginPath();
  ctx.arc(p.x + w * 0.16, p.y - hgt * 2.25, Math.max(1.8, w * 0.03), 0, Math.PI * 2);
  ctx.fill();
}

// The stranded boat: orange smoke flare column, glow, reflection —
// the one thing on the water the pilot must find in the rain.
function drawRescueBoat(ctx, project, rescue, now) {
  if (!rescue) return;
  const boat = rescue.boat;
  const bob = Math.sin(now * 1.5) * 3;
  const p = project(boat.x, 5 + bob, boat.z);
  if (!p || p.depth > 6200) return;
  const w = clamp(190 * p.scale, 8, 190);
  const hgt = clamp(42 * p.scale, 3, 42);
  reflection(ctx, { x: p.x, y: p.y + hgt }, "#ff7a1e", w * 0.55,
    clamp(220 * p.scale, 8, 150), 0.34, now, 1.3);
  // Smoke column leaning downwind, lit orange from the flare below.
  for (let i = 0; i < 7; i++) {
    const t = i / 7;
    const sway = Math.sin(now * 1.8 + i * 0.9) * w * 0.08;
    const sx = p.x - t * w * 0.7 + sway;
    const sy = p.y - hgt * 1.1 - t * clamp(300 * p.scale, 12, 210);
    const r = w * (0.1 + t * 0.2);
    ctx.fillStyle = "rgba(255," + Math.round(150 - t * 30) + ",70," + (0.42 - t * 0.26) + ")";
    ctx.beginPath();
    ctx.ellipse(sx, sy, r, r * 0.62, -0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  drawHull(ctx, p, w, hgt, "#d8dee6", "#b5502f");
  // Flare flame and halo on deck.
  const flicker = 0.85 + 0.3 * Math.abs(Math.sin(now * 9.3));
  const halo = ctx.createRadialGradient(p.x + w * 0.3, p.y - hgt * 1.2, 2,
    p.x + w * 0.3, p.y - hgt * 1.2, w * 0.85 * flicker);
  halo.addColorStop(0, "rgba(255,170,70,0.85)");
  halo.addColorStop(0.35, "rgba(255,122,30,0.4)");
  halo.addColorStop(1, "rgba(255,122,30,0)");
  ctx.fillStyle = halo;
  ctx.fillRect(p.x + w * 0.3 - w, p.y - hgt * 1.2 - w, w * 2, w * 2);
  ctx.fillStyle = "#fff0c0";
  ctx.beginPath();
  ctx.arc(p.x + w * 0.3, p.y - hgt * 1.2, Math.max(2.4, w * 0.055 * flicker), 0, Math.PI * 2);
  ctx.fill();
  if (p.depth < 3600) {
    ctx.font = "800 " + clamp(30 * p.scale, 13, 30) + "px 'Segoe UI', system-ui, sans-serif";
    ctx.fillStyle = "#ffab5e";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("SOS — RESCUE", p.x, p.y - clamp(430 * p.scale, 30, 300));
  }
}

function drawTraffic(ctx, project, rescue, now) {
  if (!rescue) return;
  for (const boat of rescue.traffic) {
    const p = project(boat.x, 4 + Math.sin(now * 1.2 + boat.tone * 9) * 2.4, boat.z);
    if (!p || p.depth > 5600) continue;
    const w = clamp(130 * p.scale, 6, 130);
    const hgt = clamp(28 * p.scale, 2.4, 28);
    reflection(ctx, { x: p.x, y: p.y + hgt }, "#ffd98a", w * 0.4,
      clamp(150 * p.scale, 6, 100), 0.22, now, boat.tone * 8);
    drawHull(ctx, p, w, hgt, boat.tone > 0.5 ? "#9fb4c4" : "#c4b49a", "#3d5a74");
    // Masthead light so traffic reads at dusk.
    ctx.fillStyle = "#fff3c4";
    ctx.beginPath();
    ctx.arc(p.x, p.y - hgt * 2.1, Math.max(1.8, w * 0.035), 0, Math.PI * 2);
    ctx.fill();
  }
}

// Supply crate under its parachute, swinging gently as it descends.
function drawCrate(ctx, project, rescue, now) {
  if (!rescue || !rescue.crate) return;
  const crate = rescue.crate;
  const p = project(crate.x, crate.y, crate.z);
  if (!p || p.depth > 5200) return;
  const s = clamp(120 * p.scale, 7, 120);
  if (crate.state === "splashed") {
    ctx.strokeStyle = "rgba(235,248,255,0.75)";
    ctx.lineWidth = Math.max(1.6, s * 0.05);
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + s * 0.2, s * 0.85, s * 0.22, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  const swing = Math.sin(now * 1.9) * s * 0.14;
  const canopyY = p.y - s * 1.5;
  ctx.strokeStyle = "rgba(240,240,230,0.85)";
  ctx.lineWidth = Math.max(1.2, s * 0.03);
  for (const side of [-1, -0.4, 0.4, 1]) {
    ctx.beginPath();
    ctx.moveTo(p.x + swing + side * s * 0.78, canopyY + s * 0.16);
    ctx.lineTo(p.x + swing * 0.4, p.y - s * 0.28);
    ctx.stroke();
  }
  // Striped canopy, orange and cream.
  for (let i = 0; i < 5; i++) {
    const a0 = Math.PI + (i / 5) * Math.PI;
    const a1 = Math.PI + ((i + 1) / 5) * Math.PI;
    ctx.fillStyle = i % 2 ? "#fff2d8" : "#ff7a1e";
    ctx.beginPath();
    ctx.moveTo(p.x + swing, canopyY + s * 0.18);
    ctx.ellipse(p.x + swing, canopyY + s * 0.18, s * 0.82, s * 0.52, 0, a0, a1);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = "#8a6a42";
  ctx.fillRect(p.x + swing * 0.4 - s * 0.3, p.y - s * 0.3, s * 0.6, s * 0.56);
  ctx.strokeStyle = "#5d4526";
  ctx.lineWidth = Math.max(1.4, s * 0.045);
  ctx.strokeRect(p.x + swing * 0.4 - s * 0.3, p.y - s * 0.3, s * 0.6, s * 0.56);
  ctx.beginPath();
  ctx.moveTo(p.x + swing * 0.4 - s * 0.3, p.y - s * 0.3);
  ctx.lineTo(p.x + swing * 0.4 + s * 0.3, p.y + s * 0.26);
  ctx.moveTo(p.x + swing * 0.4 + s * 0.3, p.y - s * 0.3);
  ctx.lineTo(p.x + swing * 0.4 - s * 0.3, p.y + s * 0.26);
  ctx.stroke();
  ctx.fillStyle = "#e4572e";
  ctx.fillRect(p.x + swing * 0.4 - s * 0.07, p.y - s * 0.22, s * 0.14, s * 0.4);
  ctx.fillRect(p.x + swing * 0.4 - s * 0.2, p.y - s * 0.09, s * 0.4, s * 0.14);
}

// The wingman: a smaller sister plane holding station, nav lights on.
function drawWingman(ctx, project, rescue, now) {
  if (!rescue) return;
  const wm = rescue.wingman;
  const p = project(wm.x, wm.y, wm.z);
  if (!p || p.depth > 4200) return;
  const s = clamp(300 * p.scale, 12, 205);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(wm.roll * DEG * 0.9 - 0.22);
  ctx.scale(s / 340, (s / 340) * 0.82);
  // Wings with dihedral, shaded underside.
  ctx.fillStyle = "#e8dcc2";
  ctx.beginPath();
  ctx.moveTo(-172, -34);
  ctx.lineTo(-24, -6);
  ctx.lineTo(24, -6);
  ctx.lineTo(172, -34);
  ctx.lineTo(166, -12);
  ctx.lineTo(24, 16);
  ctx.lineTo(-24, 16);
  ctx.lineTo(-166, -12);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#c94a26";
  ctx.fillRect(-172, -34, 34, 20);
  ctx.fillRect(138, -34, 34, 20);
  // Fuselage seen from behind-side, tail toward us.
  const body = ctx.createLinearGradient(-30, 0, 30, 0);
  body.addColorStop(0, "#f7e3bc");
  body.addColorStop(0.55, "#fff6e2");
  body.addColorStop(1, "#d9b98c");
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-24, -64);
  ctx.quadraticCurveTo(0, -82, 24, -64);
  ctx.quadraticCurveTo(28, -6, 17, 62);
  ctx.lineTo(-17, 62);
  ctx.quadraticCurveTo(-28, -6, -24, -64);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#e4572e";
  ctx.fillRect(-6, -66, 12, 126);
  ctx.fillStyle = "#f2a541";
  ctx.beginPath();
  ctx.ellipse(0, -40, 17, 24, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#1d3557";
  ctx.lineWidth = 3;
  ctx.stroke();
  // Tailplane and fin.
  ctx.fillStyle = "#fff2d8";
  ctx.beginPath();
  ctx.moveTo(-66, 58);
  ctx.lineTo(0, 42);
  ctx.lineTo(66, 58);
  ctx.lineTo(58, 76);
  ctx.lineTo(-58, 76);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#e4572e";
  ctx.beginPath();
  ctx.moveTo(-4, 72);
  ctx.quadraticCurveTo(-5, 16, 5, 2);
  ctx.quadraticCurveTo(15, 22, 12, 72);
  ctx.closePath();
  ctx.fill();
  // Prop blur and nav lights with glow.
  ctx.fillStyle = "rgba(240,230,215,0.2)";
  ctx.beginPath();
  ctx.ellipse(0, -70, 76, 24, 0, 0, Math.PI * 2);
  ctx.fill();
  const strobe = Math.floor(now * 2.4) % 2 === 0;
  for (const [x, y, colour] of [[-170, -24, "#ff3b30"], [170, -24, "#2ee66b"],
    [0, 78, strobe ? "#ffffff" : "#ffd98a"]]) {
    ctx.fillStyle = colour;
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.arc(x, y, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(x, y, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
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
  // Glitter path on the wet sea: gold where the horizon breaks,
  // pale teal elsewhere, every fleck breathing with the swell.
  for (const dot of scenery.sparkle) {
    const p = project(dot.x, 1.5, dot.z);
    if (!p || p.depth > 5600) continue;
    const twinkle = 0.2 + 0.65 * Math.abs(Math.sin(now * 1.9 + dot.phase));
    ctx.globalAlpha = twinkle;
    ctx.fillStyle = dot.phase > 3.6 ? "#ffd98a" : "#a8d8e8";
    const w = clamp(34 * p.scale, 2, 30);
    ctx.fillRect(p.x - w / 2, p.y, w, Math.max(1.4, w * 0.13));
  }
  ctx.globalAlpha = 1;
  // Town lights reflecting off the harbour water.
  const harbourGlow = project(HARBOUR.x + 160, 2, HARBOUR.z + 240);
  reflection(ctx, harbourGlow, "#ffb347", clamp(420 * (harbourGlow ? harbourGlow.scale : 0), 10, 260),
    90, 0.16, now, 4.1);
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

// The plane, large in frame, seen from behind-left and slightly below:
// a 3/4 rear chase view, never a top-down diagram. Nose high to the
// right, tail low to the left, wing in dihedral with a shaded
// underside, floats tucked close, prop a spinning blur, gold rim
// light along every edge the clearing storm catches.
export function drawChasePlane(ctx, state, now) {
  const plane = state.plane;
  const bob = Math.sin(now * 2.1) * 3;
  ctx.save();
  ctx.translate(CX - 26, 512 + bob - plane.pitch * 1.1);
  ctx.rotate(plane.roll * DEG * 0.92 + 0.085);
  ctx.scale(0.98, 1.02);
  const propAngle = now * (14 + plane.throttle * 30);
  // Exhaust haze and wingtip contrail wisps trailing into the rain.
  for (let i = 0; i < 5; i++) {
    const t = i / 5;
    ctx.fillStyle = "rgba(220,232,245," + (0.16 - t * 0.11) + ")";
    ctx.beginPath();
    ctx.ellipse(-330 - t * 130, 6 + t * 66 + Math.sin(now * 3 + i) * 5,
      52 + t * 60, 10 + t * 9, 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(120 - t * 190, -44 + t * 120, 34 + t * 44, 8 + t * 8, 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
  // Far float first, tucked under the belly, dark against the sea.
  ctx.fillStyle = "#8a4a34";
  ctx.beginPath();
  ctx.moveTo(66, -30);
  ctx.quadraticCurveTo(6, 44, -66, 118);
  ctx.quadraticCurveTo(-88, 132, -96, 116);
  ctx.quadraticCurveTo(-30, 36, 34, -44);
  ctx.closePath();
  ctx.fill();
  // Main wing in dihedral: tips rise away from the root, the near
  // (port) wing longer and lower, the far wing foreshortened high.
  const wing = ctx.createLinearGradient(0, -180, 0, 30);
  wing.addColorStop(0, "#ffeec9");
  wing.addColorStop(0.55, "#e9d3ac");
  wing.addColorStop(1, "#a98a68");
  ctx.fillStyle = wing;
  ctx.beginPath();
  ctx.moveTo(-352, -62);
  ctx.quadraticCurveTo(-160, -104, 78, -116);
  ctx.quadraticCurveTo(240, -140, 362, -174);
  ctx.quadraticCurveTo(368, -150, 344, -130);
  ctx.quadraticCurveTo(190, -92, 24, -46);
  ctx.quadraticCurveTo(-170, -22, -334, -8);
  ctx.quadraticCurveTo(-360, -30, -352, -62);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(20,34,58,0.6)";
  ctx.lineWidth = 3;
  ctx.stroke();
  // Coral tips and the shaded underside band along the trailing edge.
  ctx.fillStyle = "#e4572e";
  ctx.beginPath();
  ctx.moveTo(-352, -62);
  ctx.quadraticCurveTo(-300, -76, -262, -84);
  ctx.lineTo(-252, -34);
  ctx.quadraticCurveTo(-300, -22, -334, -8);
  ctx.quadraticCurveTo(-360, -30, -352, -62);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(362, -174);
  ctx.quadraticCurveTo(320, -160, 292, -152);
  ctx.lineTo(282, -116);
  ctx.quadraticCurveTo(318, -122, 344, -130);
  ctx.quadraticCurveTo(368, -150, 362, -174);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(90,70,60,0.35)";
  ctx.beginPath();
  ctx.moveTo(-334, -8);
  ctx.quadraticCurveTo(-170, -22, 24, -46);
  ctx.quadraticCurveTo(190, -92, 344, -130);
  ctx.lineTo(336, -114);
  ctx.quadraticCurveTo(180, -74, 18, -30);
  ctx.quadraticCurveTo(-170, -8, -322, 4);
  ctx.closePath();
  ctx.fill();
  // Aileron hinge lines following the wing sweep.
  ctx.strokeStyle = "rgba(29,53,87,0.4)";
  ctx.lineWidth = 2.5;
  for (const [x0, y0, x1, y1] of [[-220, -82, -206, -30], [-120, -98, -104, -40],
    [150, -122, 140, -76], [238, -142, 230, -102]]) {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }
  ctx.save();
  ctx.translate(-168, -58);
  ctx.rotate(0.1);
  ctx.font = "800 26px 'Segoe UI', system-ui, sans-serif";
  ctx.fillStyle = "rgba(29,53,87,0.85)";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("DW-8", 0, 0);
  ctx.restore();
  ctx.save();
  ctx.translate(196, -122);
  ctx.rotate(-0.16);
  ctx.font = "800 22px 'Segoe UI', system-ui, sans-serif";
  ctx.fillStyle = "rgba(29,53,87,0.8)";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("DUSKWING", 0, 0);
  ctx.restore();
  // Wing struts down to the fuselage sides.
  ctx.strokeStyle = "#c9b48c";
  ctx.lineWidth = 8;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-196, -34);
  ctx.lineTo(-6, 52);
  ctx.moveTo(196, -108);
  ctx.lineTo(66, -18);
  ctx.stroke();
  // Fuselage in 3/4: spine running nose-high-right to tail-low-left,
  // the lit port side facing the camera, belly in blue shadow.
  const body = ctx.createLinearGradient(60, -170, -40, 90);
  body.addColorStop(0, "#fff6e2");
  body.addColorStop(0.45, "#f2d9ae");
  body.addColorStop(0.8, "#c9a877");
  body.addColorStop(1, "#8a7258");
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(196, -142);
  ctx.quadraticCurveTo(120, -158, 44, -118);
  ctx.quadraticCurveTo(-30, -78, -62, 34);
  ctx.quadraticCurveTo(-76, 96, -84, 138);
  ctx.lineTo(-30, 152);
  ctx.quadraticCurveTo(-6, 84, 34, 6);
  ctx.quadraticCurveTo(84, -66, 150, -96);
  ctx.quadraticCurveTo(192, -112, 196, -142);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(20,34,58,0.55)";
  ctx.lineWidth = 3;
  ctx.stroke();
  // Coral cheatline sweeping along the side toward the tail.
  ctx.fillStyle = "#e4572e";
  ctx.beginPath();
  ctx.moveTo(178, -100);
  ctx.quadraticCurveTo(84, -56, 6, 26);
  ctx.quadraticCurveTo(-40, 78, -62, 136);
  ctx.lineTo(-40, 144);
  ctx.quadraticCurveTo(-14, 76, 36, 2);
  ctx.quadraticCurveTo(102, -64, 184, -88);
  ctx.closePath();
  ctx.fill();
  // Lit cabin windows in a row down the port side.
  for (let i = 0; i < 4; i++) {
    const wx = 84 - i * 40;
    const wy = -126 + i * 37;
    ctx.fillStyle = "rgba(255,205,110,0.45)";
    ctx.beginPath();
    ctx.ellipse(wx, wy, 15, 11, -0.72, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffcf6e";
    ctx.beginPath();
    ctx.ellipse(wx, wy, 10, 7.5, -0.72, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#1d3557";
    ctx.lineWidth = 2.4;
    ctx.stroke();
  }
  // Canopy glass catching the gold break in the storm.
  const canopy = ctx.createRadialGradient(128, -138, 6, 122, -126, 58);
  canopy.addColorStop(0, "#fff3c4");
  canopy.addColorStop(0.55, "#f2a541");
  canopy.addColorStop(1, "#7a4a2e");
  ctx.fillStyle = canopy;
  ctx.beginPath();
  ctx.ellipse(126, -130, 34, 21, -0.62, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#1d3557";
  ctx.lineWidth = 4;
  ctx.stroke();
  // Cowling, spinner and the tilted prop blur disc at the nose.
  ctx.save();
  ctx.translate(206, -146);
  ctx.rotate(-0.62);
  ctx.fillStyle = "rgba(240,230,215,0.13)";
  ctx.beginPath();
  ctx.ellipse(0, 0, 38, 108, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,240,215,0.42)";
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.ellipse(0, 0, 34, 102, 0, propAngle, propAngle + 1.9);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(0, 0, 34, 102, 0, propAngle + Math.PI, propAngle + Math.PI + 1.9);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = "#e4572e";
  ctx.beginPath();
  ctx.ellipse(190, -134, 33, 22, -0.62, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(20,34,58,0.6)";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(206, -146, 15, 11, -0.62, 0, Math.PI * 2);
  ctx.fillStyle = "#fff2d8";
  ctx.fill();
  ctx.stroke();
  // Tailplane and tall fin, closest to the camera, coral with the
  // gold sortie disc.
  ctx.fillStyle = "#e9d3ac";
  ctx.beginPath();
  ctx.moveTo(-218, 116);
  ctx.quadraticCurveTo(-130, 92, -52, 96);
  ctx.lineTo(38, 116);
  ctx.lineTo(20, 146);
  ctx.quadraticCurveTo(-110, 138, -196, 146);
  ctx.quadraticCurveTo(-224, 134, -218, 116);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(20,34,58,0.55)";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = "#e4572e";
  ctx.beginPath();
  ctx.moveTo(-218, 116);
  ctx.quadraticCurveTo(-188, 106, -162, 102);
  ctx.lineTo(-158, 140);
  ctx.quadraticCurveTo(-182, 144, -196, 146);
  ctx.quadraticCurveTo(-224, 134, -218, 116);
  ctx.closePath();
  ctx.fill();
  const fin = ctx.createLinearGradient(-120, 0, -30, 0);
  fin.addColorStop(0, "#f0703f");
  fin.addColorStop(1, "#b5502f");
  ctx.fillStyle = fin;
  ctx.beginPath();
  ctx.moveTo(-88, 140);
  ctx.quadraticCurveTo(-112, 52, -96, 6);
  ctx.quadraticCurveTo(-70, -16, -48, 4);
  ctx.quadraticCurveTo(-34, 66, -34, 146);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(20,34,58,0.55)";
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-68, 66, 17, 0, Math.PI * 2);
  ctx.fillStyle = "#ffc93c";
  ctx.fill();
  ctx.fillStyle = "#1d3557";
  ctx.font = "800 19px 'Segoe UI', system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("8", -68, 67);
  // Near float on short struts, streamlined and tucked to the belly —
  // nothing dangles. A rescue crate rides in the belly hatch.
  ctx.strokeStyle = "#5d6d7e";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(58, -18);
  ctx.lineTo(34, 34);
  ctx.moveTo(-24, 62);
  ctx.lineTo(-44, 104);
  ctx.stroke();
  const floatGrad = ctx.createLinearGradient(90, -60, -60, 130);
  floatGrad.addColorStop(0, "#f0703f");
  floatGrad.addColorStop(0.6, "#d95a34");
  floatGrad.addColorStop(1, "#9a4026");
  ctx.fillStyle = floatGrad;
  ctx.beginPath();
  ctx.moveTo(104, -52);
  ctx.quadraticCurveTo(40, 30, -34, 118);
  ctx.quadraticCurveTo(-56, 140, -72, 128);
  ctx.quadraticCurveTo(-78, 112, -52, 92);
  ctx.quadraticCurveTo(16, 8, 72, -66);
  ctx.quadraticCurveTo(96, -70, 104, -52);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(20,34,58,0.55)";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,240,215,0.75)";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(96, -58);
  ctx.quadraticCurveTo(34, 22, -38, 110);
  ctx.stroke();
  // Nav lights with glow: red port, green starboard, white strobe.
  const strobe = Math.floor(now * 2.4) % 2 === 0;
  for (const [x, y, colour, r] of [[-350, -38, "#ff3b30", 10], [358, -152, "#2ee66b", 10],
    [-56, 150, strobe ? "#ffffff" : "#ffd98a", 8]]) {
    ctx.fillStyle = colour;
    ctx.globalAlpha = 0.32;
    ctx.beginPath();
    ctx.arc(x, y, r * 2.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Gold rim light where the clearing storm catches the airframe:
  // wing leading edge, spine and fin top.
  ctx.strokeStyle = "rgba(255,190,100,0.95)";
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-350, -60);
  ctx.quadraticCurveTo(-160, -102, 78, -114);
  ctx.quadraticCurveTo(240, -138, 360, -172);
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(190, -140);
  ctx.quadraticCurveTo(110, -156, 40, -116);
  ctx.quadraticCurveTo(-28, -76, -58, 26);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-96, 8);
  ctx.quadraticCurveTo(-70, -14, -50, 2);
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
  // Rain crawling across the windscreen, streaked by the slipstream.
  ctx.strokeStyle = "rgba(200,228,250,0.55)";
  ctx.lineCap = "round";
  for (let i = 0; i < 90; i++) {
    const seedX = ((i * 2654435761) >>> 0) % 1000 / 1000;
    const seedY = ((i * 40503) >>> 0) % 1000 / 1000;
    const speed = 0.25 + (i % 5) * 0.09;
    const yy = ((seedY + now * speed) % 1) * (VIEW_H - 230) + 30;
    const xx = 120 + seedX * (VIEW_W - 240) + (yy - 200) * 0.06;
    const len = 12 + (i % 4) * 7;
    ctx.lineWidth = i % 6 === 0 ? 2.6 : 1.5;
    ctx.beginPath();
    ctx.moveTo(xx, yy);
    ctx.lineTo(xx - len * 0.22, yy + len);
    ctx.stroke();
    if (i % 7 === 0) {
      ctx.fillStyle = "rgba(210,235,255,0.7)";
      ctx.beginPath();
      ctx.arc(xx, yy, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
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

// Rain streaks across the whole frame, slanted by the storm wind.
function drawRain(ctx, weather, now) {
  if (!weather || weather.rain < 0.12) return;
  const count = Math.round(weather.rain * 150);
  ctx.strokeStyle = "rgba(195,225,250,0.42)";
  ctx.lineCap = "round";
  for (let i = 0; i < count; i++) {
    const seedX = ((i * 2654435761) >>> 0) % 1000 / 1000;
    const seedY = ((i * 2246822519) >>> 0) % 1000 / 1000;
    const fall = 0.9 + (i % 5) * 0.22;
    const yy = ((seedY + now * fall) % 1.15) * VIEW_H - 40;
    const xx = ((seedX + now * 0.08) % 1.1) * VIEW_W - 30;
    const len = 16 + (i % 4) * 9;
    ctx.lineWidth = i % 8 === 0 ? 2.4 : 1.4;
    ctx.beginPath();
    ctx.moveTo(xx, yy);
    ctx.lineTo(xx - len * 0.34, yy + len);
    ctx.stroke();
  }
}

// The whole frame, back to front.
export function drawScene(ctx, state, mesh, scenery, now) {
  const cam = cameraFor(state);
  const project = makeProjector(cam);
  drawSky(ctx, cam, now, state.weather);
  drawClouds(ctx, project, scenery, now, state.weather);
  drawTerrain(ctx, project, mesh, cam, now);
  drawRunway(ctx, project, now);
  drawScenery(ctx, project, scenery, now);
  drawTraffic(ctx, project, state.rescue, now);
  drawRescueBoat(ctx, project, state.rescue, now);
  drawPlaneShadow(ctx, project, state);
  drawBirds(ctx, project, now);
  drawRings(ctx, project, state, now);
  drawCrate(ctx, project, state.rescue, now);
  if (state.view === "chase") {
    drawWingman(ctx, project, state.rescue, now);
    drawChasePlane(ctx, state, now);
  } else drawCockpitFrame(ctx, state, now);
  drawRain(ctx, state.weather, now);
  // Lightning wash over everything for a blink.
  if (state.weather && state.weather.flash > 0.03) {
    ctx.fillStyle = "rgba(205,225,255," + (state.weather.flash * 0.22) + ")";
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  // Blue-hour vignette to seat the frame, pre-rendered once.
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
  vig.addColorStop(0, "rgba(6,14,34,0)");
  vig.addColorStop(1, "rgba(6,14,34,0.4)");
  octx.fillStyle = vig;
  octx.fillRect(0, 0, VIEW_W, VIEW_H);
  vignetteCache = off;
  return off;
}
