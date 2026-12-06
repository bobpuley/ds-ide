#!/usr/bin/env node
// FR-HW-7: builds daisy-libs-<n>.tar.gz, the prepared libDaisy + DaisySP source
// archive Daisy IDE downloads for hardware builds (see docs/toolchain-mirror.md).
//
// libDaisy's GitHub tag archive lacks its submodules, so this script starts from
// pinned checkouts and keeps only what the libraries' Makefiles use:
//
//   libDaisy v8.1.0  every tracked file of Makefile, LICENSE, core/, src/,
//                    Drivers/ and Middlewares/ (libDaisy's own tree), plus from
//                    each submodule (tests/googletest excluded): its licence
//                    files, every file under an include directory named in
//                    Makefile or core/Makefile, and every file a full libDaisy
//                    build reads (from the compiler's .dep files)
//   DaisySP          Makefile, LICENSE and Source/ at the vendor/DaisySP commit
//
// The archive is then extracted into a fresh directory and both libraries are
// built from it with arm-none-eabi-gcc; the script fails unless build/libdaisy.a
// and build/libdaisysp.a appear. Unless --skip-examples, every bundled example
// and device probe is built against the extracted tree too
// (scripts/hardware-build-examples.sh), which proves no header a user project
// needs was pruned. It prints the SHA-256 and sizes, and --write-manifest
// records them in resources/daisy-libs.json.
//
//   node scripts/make-daisy-libs-bundle.mjs [--version <n>] [--work <dir>]
//        [--write-manifest] [--skip-examples]
//
// Needs git, make, tar and arm-none-eabi-gcc on PATH, and the vendor/DaisySP
// submodule checked out. Nothing is uploaded: publishing is a manual step.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MANIFEST = path.join(ROOT, 'resources', 'daisy-libs.json');
const LIBDAISY_URL = 'https://github.com/electro-smith/libDaisy.git';
const LIBDAISY_REF = 'v8.1.0';
const RELEASE_BASE = 'https://github.com/bobpuley/ds-ide/releases/download';
const REQUIRED_FILES = [
  'libDaisy/Makefile', 'libDaisy/core/Makefile', 'libDaisy/src/daisy_seed.h',
  'DaisySP/Makefile', 'DaisySP/Source/daisysp.h',
];
const LIBDAISY_OWN_PREFIXES = ['core/', 'src/', 'Drivers/', 'Middlewares/'];
const LIBDAISY_OWN_FILES = new Set(['Makefile', 'LICENSE', 'README.md', 'CHANGELOG.md']);
const LICENCE_RE = /^(licen[cs]e|copying)/i;

function fail(msg) {
  console.error(`error: ${msg}`);
  process.exit(1);
}

function parseArgs(argv) {
  const opts = { version: undefined, work: undefined, writeManifest: false, skipExamples: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--version') opts.version = argv[++i];
    else if (a === '--work') opts.work = argv[++i];
    else if (a === '--write-manifest') opts.writeManifest = true;
    else if (a === '--skip-examples') opts.skipExamples = true;
    else fail(`unknown argument ${a}`);
  }
  if (opts.version === undefined) {
    try { opts.version = JSON.parse(fs.readFileSync(MANIFEST, 'utf8')).toolchainVersion; } catch { opts.version = '1'; }
  }
  if (!/^\d+$/.test(String(opts.version))) fail('--version must be a positive integer');
  opts.version = String(opts.version);
  return opts;
}

const run = (cmd, args, cwd, extraEnv = {}) =>
  execFileSync(cmd, args, { cwd, stdio: ['ignore', 'inherit', 'inherit'], env: { ...process.env, ...extraEnv } });
const capture = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, encoding: 'utf8' });
const jobs = String(Math.max(2, os.cpus().length));

function step(msg) { console.log(`\n== ${msg}`); }

/** Every regular file under `dir`, as paths relative to `base` with forward slashes. */
function walk(dir, base, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== '.git') walk(p, base, out); }
    else if (e.isFile()) out.push(path.relative(base, p).split(path.sep).join('/'));
  }
  return out;
}

function treeBytes(dir) {
  let n = 0;
  for (const f of walk(dir, dir)) n += fs.statSync(path.join(dir, f)).size;
  return n;
}

function sha256(file) {
  return createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function daisyspCommit() {
  const tree = capture('git', ['-C', ROOT, 'ls-tree', 'HEAD', 'vendor/DaisySP']);
  const m = /commit ([0-9a-f]{40})/.exec(tree);
  if (!m) fail('vendor/DaisySP is not a submodule of this checkout');
  return m[1];
}

function checkoutLibDaisy(dir) {
  if (fs.existsSync(path.join(dir, 'Makefile'))) {
    const tag = capture('git', ['-C', dir, 'describe', '--tags', '--exact-match', 'HEAD']).trim();
    if (tag !== LIBDAISY_REF) fail(`${dir} is at ${tag}, expected ${LIBDAISY_REF}`);
    return;
  }
  run('git', ['clone', '--quiet', '--depth', '1', '--branch', LIBDAISY_REF, LIBDAISY_URL, dir]);
  const subs = submodulePaths(dir);
  run('git', ['-C', dir, 'submodule', 'update', '--init', '--depth', '1', '--', ...subs]);
}

/** Submodule paths of libDaisy, without the test-only googletest. */
function submodulePaths(dir) {
  const out = capture('git', ['-C', dir, 'config', '-f', '.gitmodules', '--get-regexp', '^submodule\\..*\\.path$']);
  return out.trim().split('\n').map((l) => l.split(/\s+/)[1]).filter((p) => p && !p.startsWith('tests/'));
}

function checkoutDaisySP(dir, commit) {
  const vendor = path.join(ROOT, 'vendor', 'DaisySP');
  if (!fs.existsSync(path.join(vendor, '.git'))) fail('vendor/DaisySP is not checked out (git submodule update --init)');
  fs.mkdirSync(dir, { recursive: true });
  const archive = execFileSync('git', ['-C', vendor, 'archive', '--format=tar', commit, 'Makefile', 'LICENSE', 'Source'],
    { maxBuffer: 256 * 1024 * 1024 });
  execFileSync('tar', ['-xf', '-', '-C', dir], { input: archive });
}

/** Include directories (relative to libDaisy) named in libDaisy's Makefile and core/Makefile. */
function includeDirs(libDaisy) {
  const dirs = new Set();
  for (const mk of ['Makefile', 'core/Makefile']) {
    const text = fs.readFileSync(path.join(libDaisy, mk), 'utf8');
    for (const m of text.matchAll(/-I\s*(\S+)/g)) {
      const d = m[1].replace('$(LIBDAISY_DIR)/', '').replace('$(MODULE_DIR)', 'src').replace(/\/$/, '');
      if (!d.includes('$(') && d !== '.' && d !== '') dirs.add(d);
    }
  }
  return [...dirs];
}

/** Files a full build of libDaisy read, from the compiler's .dep files. */
function depFiles(libDaisy) {
  const files = new Set();
  const build = path.join(libDaisy, 'build');
  for (const f of walk(build, build).filter((p) => p.endsWith('.dep'))) {
    const text = fs.readFileSync(path.join(build, f), 'utf8').replace(/\\\n/g, ' ');
    for (const tok of text.split(/\s+/)) {
      if (!tok || tok.endsWith(':') || path.isAbsolute(tok) || tok.startsWith('build/')) continue;
      const rel = path.posix.normalize(tok);
      if (!rel.startsWith('..') && fs.existsSync(path.join(libDaisy, rel))) files.add(rel);
    }
  }
  return files;
}

function libDaisyKeepList(libDaisy) {
  const keep = new Set();
  const subs = submodulePaths(libDaisy);
  const inSub = (f) => subs.some((s) => f === s || f.startsWith(`${s}/`));

  // libDaisy's own files (submodule gitlinks are directories and are skipped).
  for (const f of capture('git', ['-C', libDaisy, 'ls-files']).trim().split('\n')) {
    const own = LIBDAISY_OWN_FILES.has(f) || LIBDAISY_OWN_PREFIXES.some((p) => f.startsWith(p));
    if (own && !inSub(f) && fs.statSync(path.join(libDaisy, f)).isFile()) keep.add(f);
  }
  for (const s of subs) {
    for (const e of fs.readdirSync(path.join(libDaisy, s))) if (LICENCE_RE.test(e)) keep.add(`${s}/${e}`);
  }
  for (const d of includeDirs(libDaisy)) {
    if (inSub(d)) for (const f of walk(path.join(libDaisy, d), libDaisy)) keep.add(f);
  }
  for (const f of depFiles(libDaisy)) keep.add(f);
  return [...keep].sort();
}

function copyFiles(fromDir, toDir, files) {
  for (const f of files) {
    const dest = path.join(toDir, f);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(path.join(fromDir, f), dest);
  }
}

function buildLibraries(root) {
  run('make', ['-C', path.join(root, 'libDaisy'), `-j${jobs}`]);
  run('make', ['-C', path.join(root, 'DaisySP'), `-j${jobs}`]);
  for (const f of ['libDaisy/build/libdaisy.a', 'DaisySP/build/libdaisysp.a']) {
    if (!fs.existsSync(path.join(root, f))) fail(`${f} was not built from the pruned tree`);
  }
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  for (const tool of ['git', 'make', 'tar', 'arm-none-eabi-gcc']) {
    try { capture(tool, ['--version']); } catch { fail(`${tool} not found on PATH`); }
  }
  const n = opts.version;
  const rootName = `daisy-libs-${n}`;
  const work = path.resolve(opts.work ?? fs.mkdtempSync(path.join(os.tmpdir(), 'daisy-libs-')));
  const src = path.join(work, 'src');
  const stage = path.join(work, 'stage');
  const verify = path.join(work, 'verify');
  const archive = path.join(work, `${rootName}.tar.gz`);
  const commit = daisyspCommit();
  console.log(`work directory: ${work}`);

  step(`libDaisy ${LIBDAISY_REF} with submodules`);
  checkoutLibDaisy(path.join(src, 'libDaisy'));
  step(`full libDaisy build (for the list of files it reads)`);
  run('make', ['-C', path.join(src, 'libDaisy'), `-j${jobs}`]);

  step(`DaisySP at ${commit.slice(0, 12)} (vendor/DaisySP)`);
  fs.rmSync(path.join(src, 'DaisySP'), { recursive: true, force: true });
  checkoutDaisySP(path.join(src, 'DaisySP'), commit);

  step('pruning');
  fs.rmSync(stage, { recursive: true, force: true });
  const libFiles = libDaisyKeepList(path.join(src, 'libDaisy'));
  copyFiles(path.join(src, 'libDaisy'), path.join(stage, rootName, 'libDaisy'), libFiles);
  const spFiles = walk(path.join(src, 'DaisySP'), path.join(src, 'DaisySP'));
  copyFiles(path.join(src, 'DaisySP'), path.join(stage, rootName, 'DaisySP'), spFiles);
  console.log(`libDaisy: ${libFiles.length} files kept; DaisySP: ${spFiles.length} files`);

  step(`archive ${path.basename(archive)}`);
  fs.rmSync(archive, { force: true });
  run('tar', ['--no-xattrs', '-czf', archive, '-C', stage, rootName], ROOT, { COPYFILE_DISABLE: '1' });

  step('build both libraries from the extracted archive');
  fs.rmSync(verify, { recursive: true, force: true });
  fs.mkdirSync(verify, { recursive: true });
  run('tar', ['-xzf', archive, '-C', verify]);
  const extracted = path.join(verify, rootName);
  for (const f of REQUIRED_FILES) if (!fs.existsSync(path.join(extracted, f))) fail(`archive lacks ${f}`);
  const sourceBytes = treeBytes(extracted);
  buildLibraries(extracted);
  const builtBytes = treeBytes(extracted);

  if (!opts.skipExamples) {
    step('build every example and device probe against the extracted tree');
    run('bash', [path.join(ROOT, 'scripts', 'hardware-build-examples.sh'), path.join(work, 'examples')], ROOT, {
      LIBDAISY_DIR: path.join(extracted, 'libDaisy'),
      DAISYSP_DIR: path.join(extracted, 'DaisySP'),
    });
  }

  const url = `${RELEASE_BASE}/${rootName}/${rootName}.tar.gz`;
  const manifest = {
    schemaVersion: 1,
    toolchainVersion: n,
    components: [{
      name: 'daisy-libs',
      version: `libDaisy-${LIBDAISY_REF}+DaisySP-${commit.slice(0, 12)}`,
      url,
      mirrorUrl: url,
      sha256: sha256(archive),
      size: fs.statSync(archive).size,
      extractedSize: builtBytes,
      archiveRoot: rootName,
      binDirs: [],
      requiredFiles: REQUIRED_FILES,
    }],
  };

  step('result');
  console.log(`archive:   ${archive}`);
  console.log(`sha256:    ${manifest.components[0].sha256}`);
  console.log(`size:      ${manifest.components[0].size} bytes`);
  console.log(`extracted: ${sourceBytes} bytes (${builtBytes} bytes with both libraries built)`);
  if (opts.writeManifest) {
    fs.writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
    console.log(`wrote ${path.relative(ROOT, MANIFEST)}`);
  } else {
    console.log(JSON.stringify(manifest, null, 2));
  }
  console.log(`\nPublish: gh release create ${rootName} --prerelease --title "${rootName}" ${archive}`);
}

main();
