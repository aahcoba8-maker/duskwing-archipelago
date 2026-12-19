# Duskwing Archipelago — storm-rescue flight game: 3/4 chase and cockpit views over a rain-lit island at blue hour, 8 rings, parachute supply drop on an SOS boat, wingman, lit instruments, HUD altitude/speed/heading, minimap, graded wet-runway landing

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/aahcoba8-maker/duskwing-archipelago/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/aahcoba8-maker/duskwing-archipelago/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)

Blue hour after the storm over a tropical archipelago. Rain is still
falling, lightning lights the cloud banks, and a fishing boat is
stranded off the lighthouse point with an orange flare burning. Thread
eight glowing rings around the island, drop a supply crate by parachute
onto the flare, then bring the little floatplane home onto the wet
coastal runway.

## How to play

Open `game/index.html` in a desktop browser (any static server works).
No network, no downloads: every sound is synthesised live with WebAudio
and every hillside is drawn by the game's own Canvas 2D projection.

Fly through the gold ring, then the next. The guide arrow and distance
readout always point at the active target; later rings glow teal. After
ring 8 the objective switches to the stranded boat: line up upwind of
the orange flare and press **B** — the crate drifts with the storm wind
under its parachute, so lead the drop. A splash close to the boat
scores; a miss can be re-dropped. Then land: heading 360, speed near
66 knots, sink gently — the wet runway lengthens the roll-out, so
arriving hot downgrades the grade. Gusts shove the plane sideways,
rain and thunder roll through, and your wingman holds station off the
port wing while harbour boats move below.

## Controls

| Input | Action |
| --- | --- |
| W / S or Shift / Ctrl | throttle up / down |
| A / D or Left / Right | bank left / right |
| Up / Down | pitch (climb / descend) |
| Mouse move or drag | steer pitch and bank |
| Space | boost |
| B | drop supply crate (after ring 8) |
| C | chase view / cockpit view |
| P | pause |
| H | help overlay |
| M | mute |
| R | restart the sortie |
| Enter or click | start from the title screen |

## What is in the sortie

- A 3/4 rear chase view of a banked floatplane — dihedral wing, lit
  cabin windows, prop blur, nav lights, contrail wisps — and a cockpit
  view with six lit gauges and rain crawling across the windscreen.
- Slim translucent HUD: altitude, speed and heading, compass tape,
  ring/time/score, fuel, hull, throttle, weather readout, objective
  line and a live minimap with the SOS boat marked orange.
- A blue-hour storm island: directional hill shading with field
  patches, foam along the coast, a reflective sea with a glitter path,
  lit town windows, a sweeping lighthouse beam, moving boats, and a
  wet runway whose edge lights reflect on the tarmac.
- Real systems: a flight model (throttle, bank turning, stall, fuel,
  hull), storm weather (rain squalls, gusts, lightning, wet-runway
  braking), and a rescue drop with parachute drift and splash scoring.
- Score, timer and a best time kept in localStorage; crash and stall
  recovery that never leaves you at a dead end.

## Layout

`game/src/` holds one job per file: `config`, `random`, `terrain`,
`flight`, `mission`, `weather`, `rescue`, `input`, `audio`, `hud`,
`render`, `game`, `shots` and `main`. `main.ts` at the root hands the
game in.
