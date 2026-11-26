import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

process.umask(0o022);

const rootDir = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

function ensureReadableTree(dirPath: string): void {
  chmodSync(dirPath, 0o755);
  for (const entry of readdirSync(dirPath)) {
    const full = join(dirPath, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      ensureReadableTree(full);
    } else if (st.isFile()) {
      chmodSync(full, 0o644);
    }
  }
}

mkdirSync(outDir, { recursive: true });
const outGame = join(outDir, 'game');
const outShots = join(outDir, 'screenshots');
cpSync(join(rootDir, 'game'), outGame, { recursive: true });
mkdirSync(outShots, { recursive: true });
if (existsSync(join(rootDir, 'screenshots'))) {
  cpSync(join(rootDir, 'screenshots'), outShots, { recursive: true });
}

ensureReadableTree(outGame);
ensureReadableTree(outShots);

const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});

const dossierPath = join(outDir, 'dossier.json');
writeFileSync(dossierPath, dossier);
chmodSync(dossierPath, 0o644);
