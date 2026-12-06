// Writes the hardware-build probe effects (FR-HW-6) — see
// src/hardware/hardware-probe.ts for what each probe contains.
//
// Usage: tsx scripts/gen-hardware-probe.ts <out-dir>
// Writes <out-dir>/<probe>/<probe>.cpp for every probe and prints each dir.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PROBES, buildProbeSource } from '../src/hardware/hardware-probe';

const SKELETON_PATH = join(__dirname, '..', 'tests', 'hardware-probe', 'probe.cpp');

export function writeProbes(outDir: string): string[] {
  const skeleton = readFileSync(SKELETON_PATH, 'utf8');
  return PROBES.map((spec) => {
    const dir = join(outDir, spec.name);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, `${spec.name}.cpp`), buildProbeSource(skeleton, spec));
    return dir;
  });
}

if (require.main === module) {
  const outDir = process.argv[2];
  if (!outDir) {
    console.error('usage: tsx scripts/gen-hardware-probe.ts <out-dir>');
    process.exit(2);
  }
  for (const dir of writeProbes(outDir)) console.log(dir);
}
