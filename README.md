# Duskwing Archipelago — sunset ring-run flight game: chase and cockpit views over an island, river and runway, 8 target rings, lit instruments, HUD altitude/speed/heading, minimap, graded landing

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/aahcoba8-maker/duskwing-archipelago/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/aahcoba8-maker/duskwing-archipelago/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)

Golden hour over a tropical archipelago. You are the evening mail pilot:
thread eight glowing rings around the island — over the river, past the
lighthouse, above the harbour town — then bring the little high-wing
prop plane home onto the coastal runway before the light goes.

## How to play

Open `game/index.html` in a desktop browser (any static server works).
No network, no downloads: every sound is synthesised live with WebAudio
and every hillside is drawn by the game's own Canvas 2D projection.

Fly through the gold ring, then the next. The guide arrow and distance
readout always point at the active ring; later rings glow teal. After
ring 8 the objective switches to the runway: line up on heading 360,
keep the speed near 65 knots, sink gently, and touch down for a graded
landing — smooth, firm or hard. Watch the fuel gauge and the hull:
a stall drops the nose, a hard arrival bends the airframe, and running
the tank dry leaves you gliding for the strip.

## Controls

| Input | Action |
| --- | --- |
| W / S or Shift / Ctrl | throttle up / down |
| A / D or Left / Right | bank left / right |
| Up / Down | pitch (climb / descend) |
| Mouse move or drag | steer pitch and bank |
| Space | boost |
| C | chase view / cockpit view |
| P | pause |
| H | help overlay |
| M | mute |
| R | restart the sortie |
| Enter or click | start from the title screen |

## What is in the sortie

- Chase view behind a detailed prop plane and a cockpit view with six
  lit gauges: airspeed, altimeter, artificial horizon, compass,
  vertical speed and fuel.
- HUD altitude, speed and heading with a compass tape, throttle bar,
  ring counter, objective line and a live minimap of the island.
- A heightfield island with green hills, a winding river, a lit harbour
  town, a lighthouse, palm groves, sun glitter on the sea and a paved
  runway with threshold markings, centreline, edge lights and windsock.
- A real little flight model: throttle, bank turning, lift against
  speed, stall warning with nose drop, fuel burn, hull damage,
  ring-plane pass detection and landing grading.
- Score, timer and a best time kept in localStorage; crash and stall
  recovery that never leaves you at a dead end.

## Layout

`game/src/` holds one job per file: `config`, `random`, `terrain`,
`flight`, `mission`, `input`, `audio`, `hud`, `render`, `game`,
`shots` and `main`. `main.ts` at the root hands the game in.
