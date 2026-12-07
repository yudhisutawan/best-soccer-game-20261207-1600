// main.ts — hands this entry in. It copies game/ and screenshots/ from beside
// this file to /output (or $MAKEFUN_OUTPUT_DIR outside the grader) and writes
// /output/dossier.json with buildDossier from vendor/makefun-game.ts, the kit's
// library copied unchanged. Node 22, standard library only; it runs twice and
// both runs must write the same bytes, so it does nothing time- or
// randomness-dependent: a plain copy and a deterministic dossier build.

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps, as the kit documents them: the dossier text is
// capped at 160 KiB; at most 4 screenshots of 256 KiB each; game/ holds at
// most 993 files and directories and 48 MiB in all, with no path over
// 1,000 bytes. buildDossier refuses anything over them, and the refusal
// report below says which file broke which cap.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  console.error(refusalReport(out));
  process.exitCode = 1;
}

// A short, concrete list of what buildDossier would refuse, so a local run
// names the file and the cap instead of only the first refusal: how many
// screenshots there are and how big each is, and how many files game/ holds.
function refusalReport(dir: string): string {
  const lines: string[] = ['main.ts: dossier refusals:'];
  try {
    const shots = readdirSync(join(dir, 'screenshots'))
      .filter((n: string) => !n.startsWith('.'))
      .sort();
    lines.push(`  screenshots/: ${shots.length} file(s) (max 4)`);
    for (const name of shots) {
      const bytes = lstatSync(join(dir, 'screenshots', name)).size;
      lines.push(`    ${name}: ${bytes.toLocaleString('en-US')} bytes (max 262,144)`);
    }
  } catch {
    lines.push('  screenshots/: cannot be read');
  }
  let files = 0;
  let bytes = 0;
  const walk = (d: string): void => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.isFile()) { files++; bytes += lstatSync(p).size; }
    }
  };
  try {
    walk(join(dir, 'game'));
    lines.push(`  game/: ${files} file(s), ${bytes.toLocaleString('en-US')} bytes (max 993 files, 50,331,648 bytes)`);
  } catch {
    lines.push('  game/: cannot be read');
  }
  return lines.join('\n');
}
