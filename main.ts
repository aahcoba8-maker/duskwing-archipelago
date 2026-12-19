// Duskwing Archipelago hand-in program.
// Copies the static game and its screenshots to the output directory and
// writes the dossier the judge reads, using the kit library unchanged.
import { cpSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const here = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR || "/output";

// Caps from the competition rules: dossier text, screenshots, game size.
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function handInGame(): void {
  mkdirSync(out, { recursive: true });
  // Clear only what sits inside the output directory, never the
  // directory itself: it may be a mount point the grader owns.
  for (const child of readdirSync(out)) {
    rmSync(join(out, child), { recursive: true, force: true });
  }
  cpSync(join(here, "game"), join(out, "game"), { recursive: true });
  cpSync(join(here, "screenshots"), join(out, "screenshots"), { recursive: true });
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, "dossier.json"), dossier);
  console.log(
    "duskwing-archipelago: game, screenshots and " + dossier.length +
      " dossier bytes written to " + out,
  );
}

try {
  handInGame();
} catch (error) {
  console.error("duskwing-archipelago hand-in failed:", error);
  process.exit(1);
}
