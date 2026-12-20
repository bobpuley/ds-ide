import { describe, it, expect } from 'vitest';
import * as cp from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { parseManifest, resolveArchiveRoot } from '../../../toolchain/manifest';

// FR-HW-7/FR-HW-10: resources/daisy-libs.json pins the prepared libDaisy v9.0.0 + DaisySP
// archive the extension downloads for hardware builds. Same shape as the Windows
// toolchain manifest, so the same validator and installer apply.

const REPO = path.join(__dirname, '../../../..');
const MANIFEST_PATH = path.join(REPO, 'resources', 'daisy-libs.json');

describe('resources/daisy-libs.json', () => {
  const manifest = parseManifest(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  const c = manifest.components[0]!;

  it('parses with the toolchain manifest validator and pins exactly one archive', () => {
    expect(manifest.components).toHaveLength(1);
    expect(c.name).toBe('daisy-libs');
  });

  it('downloads over HTTPS from the daisy-libs-<n> release of ds-ide', () => {
    const n = manifest.toolchainVersion;
    const expected = `https://github.com/bobpuley/ds-ide/releases/download/daisy-libs-${n}/daisy-libs-${n}.tar.gz`;
    expect(c.url).toBe(expected);
    expect(c.mirrorUrl).toMatch(/^https:\/\//);
  });

  it('pins libDaisy v9.0.0 in bundle daisy-libs-2 (FR-HW-10)', () => {
    expect(c.version).toMatch(/^libDaisy-v9\.0\.0\+DaisySP-[0-9a-f]{7,40}$/);
    expect(manifest.toolchainVersion).toBe('2');
  });

  it('pins the same libDaisy ref as the bundle script', () => {
    const script = fs.readFileSync(path.join(REPO, 'scripts', 'make-daisy-libs-bundle.mjs'), 'utf8');
    const ref = /const LIBDAISY_REF = '([^']+)'/.exec(script)?.[1];
    expect(ref).toBeDefined();
    expect(c.version.startsWith(`libDaisy-${ref}+`)).toBe(true);
  });

  it('pins DaisySP at the vendor/DaisySP commit', () => {
    const daisysp = /DaisySP-([0-9a-f]+)$/.exec(c.version)![1]!;
    // "160000 commit <sha>\tvendor/DaisySP": the commit the superproject pins.
    const tree = cp.execFileSync('git', ['-C', REPO, 'ls-tree', 'HEAD', 'vendor/DaisySP'], { encoding: 'utf8' });
    const gitlink = /commit ([0-9a-f]{40})/.exec(tree)?.[1];
    expect(gitlink).toBeDefined();
    expect(gitlink!.startsWith(daisysp)).toBe(true);
  });

  it('has a SHA-256, sizes and an archive root', () => {
    expect(c.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(c.size).toBeGreaterThan(0);
    expect(c.extractedSize).toBeGreaterThan(c.size);
    expect(resolveArchiveRoot(c)).toBe(`daisy-libs-${manifest.toolchainVersion}`);
  });

  it('names the libDaisy and DaisySP Makefiles among its required files', () => {
    expect(c.requiredFiles).toEqual(expect.arrayContaining(['libDaisy/core/Makefile', 'libDaisy/Makefile', 'DaisySP/Makefile']));
  });
});
