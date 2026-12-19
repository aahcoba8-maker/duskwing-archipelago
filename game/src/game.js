// The sortie loop: title, fly, pause, help and the landed debrief.
// Physics and mission rules live in their own files; this one wires
// input, sound, camera easing and the frame together.
import { CONTROLS_LINE, VIEW_H, VIEW_W } from "./config.js";
import { createPlane, resetToSafeAir, stepFlight } from "./flight.js";
import { checkRingPass, createMission, finishSortie, formatTime } from "./mission.js";
import { buildScenery } from "./terrain.js";
import { buildTerrainMesh, drawScene } from "./render.js";
import { drawCockpitPanel, drawHud, panel } from "./hud.js";
import { createRescue, dropCrate, stepRescue } from "./rescue.js";
import { createWeather, gradeOnWetRunway, stepWeather } from "./weather.js";
import { headingDelta } from "./random.js";

const FONT = "'Segoe UI', system-ui, -apple-system, sans-serif";

export function createGame(canvas, input, audio) {
  const ctx = canvas.getContext("2d");
  const mesh = buildTerrainMesh();
  const scenery = buildScenery(7);
  const state = freshState();
  let lastTime = performance.now() / 1000;
  let stallBeepAt = 0;

  function freshState() {
    const plane = createPlane();
    return {
      mode: "title",
      plane,
      mission: createMission(),
      weather: createWeather(),
      rescue: createRescue(),
      view: "chase",
      camHeading: plane.heading,
      camPitch: -8,
      message: "",
      messageUntil: 0,
      best: Number(localStorage.getItem("duskwing-best") || 0),
      debrief: null,
      muted: false,
    };
  }

  function restart(toTitle) {
    const best = state.best;
    Object.assign(state, freshState());
    state.best = best;
    state.mode = toTitle ? "title" : "fly";
  }

  function say(text, now, seconds = 2.6) {
    state.message = text;
    state.messageUntil = now + seconds;
  }

  function handleEvents(events, now) {
    for (const event of events) {
      if (event === "stall") {
        say("STALL — NOSE DOWN, ADD POWER", now, 2);
        audio.stallBeep();
      } else if (event === "fuel-empty") {
        say("TANK DRY — GLIDE FOR THE STRIP", now, 3.4);
        audio.warning();
      } else if (event === "ditched") {
        say("DITCHED! HULL BENT — BACK IN THE AIR", now, 3);
        audio.thump(true);
      } else if (event === "bounced") {
        say("HARD BOUNCE OFF THE HILLSIDE", now, 3);
        audio.thump(true);
      } else if (event === "turn-back") {
        if (now > state.messageUntil) say("HEADWIND — TURN BACK TO THE ISLAND", now, 2);
      } else if (event.startsWith("landed:")) {
        const rawGrade = event.slice("landed:".length);
        const wet = gradeOnWetRunway(rawGrade, state.plane.speed, state.weather);
        const grade = wet.grade;
        if (state.mission.ringIndex >= 8 && state.mission.rescueDone
          && !state.mission.finished) {
          state.debrief = finishSortie(state.mission, grade, state.plane);
          state.mode = "landed";
          audio.thump(grade === "hard");
          audio.jingle();
          if (!state.best || state.mission.time < state.best) {
            state.best = Math.round(state.mission.time);
            localStorage.setItem("duskwing-best", String(state.best));
          }
        } else if (state.mission.ringIndex >= 8 && !state.mission.rescueDone) {
          say("TOUCHDOWN — BUT THE BOAT STILL WAITS. DROP SUPPLIES FIRST", now, 3.4);
          audio.thump(grade === "hard");
          resetToSafeAir(state.plane);
          state.plane.grounded = false;
        } else {
          say("TOUCHDOWN — " + grade.toUpperCase()
            + (wet.note ? ". " + wet.note : ". RINGS STILL WAITING"), now, 3);
          audio.thump(grade === "hard");
          resetToSafeAir(state.plane);
          state.plane.grounded = false;
        }
      } else if (event === "thunder") {
        audio.thunder();
      } else if (event.startsWith("crate-delivered:")) {
        const bonus = Number(event.slice("crate-delivered:".length));
        state.mission.rescueDone = true;
        state.mission.score += bonus;
        say("SUPPLIES ON THE BOAT! +" + bonus + " — NOW LAND ON RUNWAY 36", now, 4);
        audio.splash(true);
      } else if (event.startsWith("crate-splash:")) {
        const miss = event.slice("crate-splash:".length);
        say("CRATE SPLASHED " + miss + " M FROM THE FLARE — LEAD THE WIND, PRESS B AGAIN", now, 3.6);
        audio.splash(false);
      }
    }
  }

  function handlePresses(now) {
    for (const key of input.takePresses()) {
      state.poseHold = false;
      audio.ensureStarted();
      if (state.mode === "title" && (key === "enter" || key === "click" || key === " ")) {
        state.mode = "fly";
        say("RING 1 AHEAD — STORM RESCUE, PILOT", now, 2.8);
      } else if (key === "b" && state.mode === "fly") {
        if (state.mission.ringIndex < 8) {
          say("CRATE STAYS ABOARD — FINISH THE 8 RINGS FIRST", now, 2.4);
        } else if (state.mission.rescueDone) {
          say("SUPPLIES ALREADY DELIVERED — LAND ON RUNWAY 36", now, 2.4);
        } else {
          const result = dropCrate(state.rescue, state.plane);
          if (result === "dropped") {
            say("CRATE AWAY — WATCH THE DRIFT", now, 2.6);
            audio.crateDrop();
          } else {
            say("CRATE ALREADY FALLING", now, 1.8);
          }
        }
      } else if (key === "c" && state.mode === "fly") {
        state.view = state.view === "chase" ? "cockpit" : "chase";
        say(state.view === "cockpit" ? "COCKPIT VIEW" : "CHASE VIEW", now, 1.4);
      } else if (key === "p" && (state.mode === "fly" || state.mode === "paused")) {
        state.mode = state.mode === "fly" ? "paused" : "fly";
      } else if (key === "h") {
        state.mode = state.mode === "help" ? "fly" : "help";
      } else if (key === "m") {
        state.muted = audio.toggleMute();
        say(state.muted ? "SOUND OFF" : "SOUND ON", now, 1.4);
      } else if (key === "r" && state.mode !== "title") {
        restart(false);
        say("NEW SORTIE — RING 1 AHEAD", now, 2.4);
      } else if (state.mode === "landed" && (key === "enter" || key === "click")) {
        restart(false);
      }
    }
  }

  function update(now, dt) {
    handlePresses(now);
    if (state.poseHold && state.mode === "fly") return;
    if (state.mode === "title") {
      // A slow scenic circuit behind the title card, storm still raging.
      state.plane.heading = (state.plane.heading + dt * 2.2) % 360;
      state.camHeading += headingDelta(state.camHeading, state.plane.heading) * Math.min(1, dt * 1.6);
      state.camPitch += (-8 - state.camPitch) * Math.min(1, dt * 2);
      stepWeather(state.weather, null, dt);
      stepRescue(state.rescue, state.plane, state.weather, dt);
      audio.engine(0, 0, false);
      audio.rain(state.weather.rain, false);
      return;
    }
    if (state.mode !== "fly") {
      audio.engine(0, 0, false);
      return;
    }
    const controls = input.controls(now);
    // Physics substeps: game time stays real even on a slow frame,
    // and a ring crossing is never tunnelled through between frames.
    const steps = Math.max(1, Math.ceil(dt / 0.033));
    const stepDt = dt / steps;
    for (let i = 0; i < steps; i++) {
      const prev = { x: state.plane.x, y: state.plane.y, z: state.plane.z };
      const events = stepFlight(state.plane, controls, stepDt);
      state.mission.time += stepDt;
      const passed = checkRingPass(state.mission, prev, state.plane);
      if (passed) {
        audio.ringChime(passed.centred);
        if (passed.remaining > 0) {
          say("RING CLEAR  +" + passed.gained + (passed.centred ? "  DEAD CENTRE!" : ""), now, 2.6);
        } else {
          say("ALL 8 RINGS CLEAR — BOAT IN DISTRESS OFF THE LIGHTHOUSE. PRESS B OVER THE FLARE", now, 4);
        }
      }
      handleEvents(events, now);
      handleEvents(stepWeather(state.weather, state.plane, stepDt), now);
      handleEvents(stepRescue(state.rescue, state.plane, state.weather, stepDt), now);
      if (state.mode !== "fly") break;
    }
    if (state.plane.stalled && now - stallBeepAt > 1.1) {
      stallBeepAt = now;
      audio.stallBeep();
    }
    // Camera trails the nose with a little lag, never fighting it.
    state.camHeading += headingDelta(state.camHeading, state.plane.heading) * Math.min(1, dt * 3.2);
    const wantPitch = state.view === "cockpit"
      ? state.plane.pitch * 0.62 - 2
      : state.plane.pitch * 0.34 - 8;
    state.camPitch += (wantPitch - state.camPitch) * Math.min(1, dt * 3);
    audio.engine(state.plane.throttle, state.plane.speed, true);
    audio.rain(state.weather.rain, true);
  }

  function centred(text, y, size, colour = "#ffffff", weight = 800) {
    ctx.font = weight + " " + size + "px " + FONT;
    ctx.fillStyle = colour;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, VIEW_W / 2, y);
  }

  function drawTitle() {
    const shade = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    shade.addColorStop(0, "rgba(20,24,54,0.42)");
    shade.addColorStop(0.55, "rgba(20,24,54,0.05)");
    shade.addColorStop(1, "rgba(20,24,54,0.45)");
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    centred("✦  STORM RESCUE  ✦", 92, 24, "#ffd98a");
    centred("DUSKWING", 168, 104, "#ffffff");
    centred("ARCHIPELAGO", 252, 104, "#ffc93c");
    centred("Thread 8 glowing rings through the rain at blue hour,", 332, 27, "#ffffff", 600);
    centred("drop supplies on the stranded boat, then land on the wet runway.", 366, 27, "#ffffff", 600);
    panel(ctx, VIEW_W / 2 - 430, 548, 860, 118, 18);
    centred("CLICK OR PRESS ENTER TO FLY", 586, 34, "#ffc93c");
    centred(CONTROLS_LINE, 630, 21, "#eaf2ff", 600);
    if (state.best) centred("BEST SORTIE  " + formatTime(state.best), 512, 22, "#b8fff2");
  }

  function drawHelp() {
    ctx.fillStyle = "rgba(12,18,36,0.72)";
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    panel(ctx, VIEW_W / 2 - 400, 92, 800, 536, 20);
    centred("HOW TO FLY THE DUSKWING", 148, 38, "#ffc93c");
    const rows = [
      ["W / S  or  Shift / Ctrl", "throttle up / down"],
      ["A / D  or  ← / →", "bank left / right"],
      ["↑ / ↓", "pitch — climb / descend"],
      ["Mouse move or drag", "steer pitch and bank"],
      ["Space", "boost (burns fuel faster)"],
      ["B", "drop supply crate (after ring 8)"],
      ["C", "chase view / cockpit view"],
      ["P  ·  H  ·  M  ·  R", "pause · help · mute · restart"],
    ];
    rows.forEach(([key, what], i) => {
      const y = 202 + i * 42;
      ctx.font = "800 24px " + FONT;
      ctx.fillStyle = "#ffd98a";
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillText(key, VIEW_W / 2 - 24, y);
      ctx.font = "600 24px " + FONT;
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "left";
      ctx.fillText(what, VIEW_W / 2 + 24, y);
    });
    centred("Gold ring next, teal after. Drop on the orange flare, then land wet near 66 kt.", 560, 23, "#b8fff2", 600);
    centred("Press H to return to the sky", 596, 21, "#cfe3ff", 600);
  }

  function drawLanded() {
    ctx.fillStyle = "rgba(12,18,36,0.45)";
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    panel(ctx, VIEW_W / 2 - 380, 118, 760, 484, 22);
    const grade = state.mission.grade.toUpperCase();
    centred("✦  SORTIE COMPLETE  ✦", 176, 26, "#ffd98a");
    centred(grade + " LANDING", 240, 62, "#ffffff");
    centred("on runway 36 as the light went down", 292, 24, "#eaf2ff", 600);
    const d = state.debrief || {};
    const rows = [
      ["TIME", formatTime(state.mission.time)],
      ["SCORE", state.mission.score.toLocaleString("en-US")],
      ["LANDING BONUS", "+" + (d.gradeBonus || 0)],
      ["FUEL + HULL BONUS", "+" + ((d.fuelBonus || 0) + (d.hullBonus || 0))],
      ["BEST TIME", state.best ? formatTime(state.best) : "—"],
    ];
    rows.forEach(([name, value], i) => {
      const y = 352 + i * 44;
      ctx.font = "700 24px " + FONT;
      ctx.fillStyle = "#ffd98a";
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillText(name, VIEW_W / 2 - 30, y);
      ctx.font = "800 28px " + FONT;
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "left";
      ctx.fillText(value, VIEW_W / 2 + 30, y);
    });
    centred("PRESS R TO FLY AGAIN", 566, 28, "#ffc93c");
  }

  function draw(now) {
    drawScene(ctx, state, mesh, scenery, now);
    if (state.mode === "title") {
      drawTitle();
      return;
    }
    if (state.view === "cockpit") drawCockpitPanel(ctx, state);
    drawHud(ctx, state, now);
    if (state.mode === "help") drawHelp();
    else if (state.mode === "paused") {
      ctx.fillStyle = "rgba(12,18,36,0.55)";
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      centred("PAUSED", 330, 64, "#ffffff");
      centred("Press P to keep flying", 392, 25, "#ffd98a", 600);
    } else if (state.mode === "landed") drawLanded();
  }

  function frame() {
    const now = performance.now() / 1000;
    const dt = Math.min(0.25, Math.max(0.001, now - lastTime));
    lastTime = now;
    update(now, dt);
    draw(now);
    requestAnimationFrame(frame);
  }

  return { state, start: () => requestAnimationFrame(frame), drawOnce: draw };
}
