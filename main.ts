// Emberline GP — the entrypoint (Node 22, standard library only). It hands the
// game in: it copies game/ and screenshots/ beside this file into /output (or
// MAKEFUN_OUTPUT_DIR outside the grader) and writes /output/dossier.json with
// buildDossier from the vendored make.fun library, so the dossier is byte for
// byte what the library writes from those files. Run it twice and both runs
// write the same bytes: the output directory is wiped first, and nothing in
// here reads the clock or the network.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// A fresh output directory every run, so a stale file can never survive into
// the second run and make the two runs differ. Clear only the entries inside
// the directory, never the directory itself: the grader's /output is a
// root-owned mount point, and removing it fails with EPERM.
mkdirSync(outDir, { recursive: true });
for (const entry of readdirSync(outDir)) {
  rmSync(join(outDir, entry), { recursive: true, force: true });
}
cpSync(join(repoRoot, 'game'), join(outDir, 'game'), { recursive: true });
if (existsSync(join(repoRoot, 'screenshots'))) {
  cpSync(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
}

// The scorer's own caps for this competition: the dossier text cap, at most
// 4 screenshots of 256 KiB, game/ at most 993 entries and 48 MiB, paths at
// most 1000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(outDir, caps);
  writeFileSync(join(outDir, 'dossier.json'), dossier);
  console.log(`dossier written: ${Buffer.byteLength(dossier)} bytes`);
} catch (error) {
  if (!(error instanceof DossierError)) throw error;
  console.error(`main.ts: no dossier.json written: ${error.message}`);
  for (const line of listViolations(outDir)) console.error(`  ${line}`);
  process.exitCode = 1;
}

// The same caps, checked directly, so a refusal names every file over a cap
// instead of only the first one buildDossier stopped at.
function listViolations(dir: string): string[] {
  const found: string[] = [];
  const gameDir = join(dir, 'game');
  let entries = 0;
  let bytes = 0;
  const walk = (path: string) => {
    for (const entry of readdirSync(path, { withFileTypes: true })) {
      const full = join(path, entry.name);
      entries += 1;
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) bytes += lstatSync(full).size;
      else found.push(`dossier: game/${full.slice(gameDir.length + 1)} is not a plain file`);
    }
  };
  if (!existsSync(gameDir)) found.push('dossier: game/ is missing');
  else walk(gameDir);
  if (entries > 993) found.push(`dossier cap: game/ has ${entries} entries (max 993)`);
  if (bytes > 50331648) found.push(`dossier cap: game/ is ${bytes} bytes (max 50331648)`);
  const shotsDir = join(dir, 'screenshots');
  if (!existsSync(shotsDir)) {
    found.push('dossier: screenshots/ is missing');
  } else {
    const shots = readdirSync(shotsDir).filter((name) => !name.startsWith('.')).sort();
    if (shots.length > 4) found.push(`dossier cap: screenshots/ has ${shots.length} files (max 4)`);
    for (const name of shots) {
      const size = lstatSync(join(shotsDir, name)).size;
      if (size > 262144) found.push(`dossier cap: screenshots/${name} is ${size} bytes (max 262144)`);
    }
  }
  return found;
}
