// BotArena hand-in (Node 22, standard library only). The app is the game/
// folder beside this file — plain static files a desktop browser loads
// offline. This program copies game/ and screenshots/ to /output and
// writes /output/dossier.json with the vendored make.fun library, which is
// the summary the judge reads. Outside the grader, MAKEFUN_OUTPUT_DIR
// stands in for /output:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// To use the app instead: node serve.ts, then open http://localhost:8080.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

const caps: DossierCaps = {
  // The scorer's own caps: dossier text, screenshot count/size, app tree.
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('BotArena handed in: game/ (arena, replay, leaderboard, compare, developer), screenshots/ and dossier.json written.');
} catch (err) {
  console.error(`main.ts: no dossier.json written: ${(err as Error).message}`);
  process.exitCode = 1;
}
