// Boot: size the glass, wire input and sound, honour a screenshot
// state if the address asks for one, and start the evening.
import { createAudio } from "./audio.js";
import { createGame } from "./game.js";
import { createInput } from "./input.js";
import { applyShot, shotFromUrl } from "./shots.js";

const canvas = document.getElementById("glass");
const input = createInput(canvas);
const audio = createAudio();
const game = createGame(canvas, input, audio);

const shot = shotFromUrl();
if (shot) applyShot(game.state, shot);

// A small handle for play-testing the real state from the console.
window.duskwing = game;

game.start();
