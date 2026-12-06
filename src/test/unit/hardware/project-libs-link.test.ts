import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {
  ensureProjectLibsLink,
  LIBS_LINK_DIR,
  MAKE_LIB_ARGS,
  validateLibDaisyPath,
} from '../../../hardware/project-libs-link';

// FR-HW-7: projects reach the libraries through .ds-ide/libs/{libDaisy,DaisySP},
// links to wherever the libraries really are, so `make` never sees the global
// storage path (which contains a space on macOS).

let tmp: string;
let project: string;
let managed: string;

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ds-ide link '));
  project = path.join(tmp, 'My Project');
  managed = path.join(tmp, 'Application Support', 'daisy-libs', '1', 'daisy-libs');
  for (const d of [project, path.join(managed, 'libDaisy'), path.join(managed, 'DaisySP')]) fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(managed, 'libDaisy', 'marker'), 'managed');
});
afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }));

const targets = (): { libDaisy: string; daisySp: string } =>
  ({ libDaisy: path.join(managed, 'libDaisy'), daisySp: path.join(managed, 'DaisySP') });
const link = (name: string): string => path.join(project, '.ds-ide', 'libs', name);
const resolved = (p: string): string => fs.realpathSync(p);

describe('ensureProjectLibsLink()', () => {
  it('creates .ds-ide/libs/libDaisy and .ds-ide/libs/DaisySP pointing at the libraries', async () => {
    await ensureProjectLibsLink(project, targets());
    expect(fs.lstatSync(link('libDaisy')).isSymbolicLink()).toBe(true);
    expect(resolved(link('libDaisy'))).toBe(resolved(targets().libDaisy));
    expect(resolved(link('DaisySP'))).toBe(resolved(targets().daisySp));
    expect(fs.readFileSync(path.join(link('libDaisy'), 'marker'), 'utf8')).toBe('managed');
  });

  it('keeps a link that already points at the right place', async () => {
    await ensureProjectLibsLink(project, targets());
    const before = fs.lstatSync(link('libDaisy')).ino;
    await ensureProjectLibsLink(project, targets());
    expect(fs.lstatSync(link('libDaisy')).ino).toBe(before);
  });

  it('corrects a link that points elsewhere or is dangling', async () => {
    const other = path.join(tmp, 'own-libDaisy');
    fs.mkdirSync(other);
    fs.mkdirSync(path.join(project, '.ds-ide', 'libs'), { recursive: true });
    fs.symlinkSync(other, link('libDaisy'), 'dir');
    fs.symlinkSync(path.join(tmp, 'gone'), link('DaisySP'), 'dir');
    await ensureProjectLibsLink(project, targets());
    expect(resolved(link('libDaisy'))).toBe(resolved(targets().libDaisy));
    expect(resolved(link('DaisySP'))).toBe(resolved(targets().daisySp));
    expect(fs.existsSync(other)).toBe(true); // only the link is replaced
  });

  it('refuses to replace a real directory in its place', async () => {
    fs.mkdirSync(link('libDaisy'), { recursive: true });
    fs.writeFileSync(path.join(link('libDaisy'), 'mine.txt'), 'x');
    await expect(ensureProjectLibsLink(project, targets())).rejects.toThrow(/not a link/);
    expect(fs.existsSync(path.join(link('libDaisy'), 'mine.txt'))).toBe(true);
  });

  it('a file system that refuses links is reported with the ds-ide.libDaisyPath hint', async () => {
    const symlink = async (): Promise<void> => { throw Object.assign(new Error('operation not permitted'), { code: 'EPERM' }); };
    await expect(ensureProjectLibsLink(project, targets(), { symlink })).rejects.toThrow(/ds-ide\.libDaisyPath/);
  });

  it('uses a directory junction on Windows (no admin rights needed)', async () => {
    const calls: Array<[string, string, string | undefined]> = [];
    const symlink = async (t: string, p: string, type?: string): Promise<void> => { calls.push([t, p, type]); };
    await ensureProjectLibsLink(project, targets(), { symlink, platform: 'win32' });
    expect(calls.map((c) => c[2])).toEqual(['junction', 'junction']);
  });
});

describe('MAKE_LIB_ARGS', () => {
  it('passes relative, space-free paths to make whatever the real locations are', () => {
    expect(MAKE_LIB_ARGS).toEqual(['LIBDAISY_DIR=.ds-ide/libs/libDaisy', 'DAISYSP_DIR=.ds-ide/libs/DaisySP']);
    expect(LIBS_LINK_DIR).toBe('.ds-ide/libs');
    for (const a of MAKE_LIB_ARGS) expect(a).not.toMatch(/\s/);
  });
});

describe('validateLibDaisyPath()', () => {
  const own = (): string => path.join(tmp, 'libDaisy');

  it('accepts a built libDaisy checkout', async () => {
    fs.mkdirSync(path.join(own(), 'core'), { recursive: true });
    fs.mkdirSync(path.join(own(), 'build'));
    fs.writeFileSync(path.join(own(), 'core', 'Makefile'), '');
    fs.writeFileSync(path.join(own(), 'build', 'libdaisy.a'), '');
    expect(await validateLibDaisyPath(own(), project)).toEqual({ ok: true, dir: own() });
  });

  it('reports a path without core/Makefile', async () => {
    fs.mkdirSync(own());
    const r = await validateLibDaisyPath(own(), project);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.message).toMatch(/core\/Makefile/);
    expect(!r.ok && r.message).toMatch(/ds-ide\.libDaisyPath/);
  });

  it('reports an unbuilt checkout (no build/libdaisy.a)', async () => {
    fs.mkdirSync(path.join(own(), 'core'), { recursive: true });
    fs.writeFileSync(path.join(own(), 'core', 'Makefile'), '');
    const r = await validateLibDaisyPath(own(), project);
    expect(!r.ok && r.message).toMatch(/build\/libdaisy\.a/);
  });

  it('resolves ~ and project-relative paths', async () => {
    fs.mkdirSync(path.join(project, 'libs', 'libDaisy', 'core'), { recursive: true });
    fs.mkdirSync(path.join(project, 'libs', 'libDaisy', 'build'));
    fs.writeFileSync(path.join(project, 'libs', 'libDaisy', 'core', 'Makefile'), '');
    fs.writeFileSync(path.join(project, 'libs', 'libDaisy', 'build', 'libdaisy.a'), '');
    expect(await validateLibDaisyPath('libs/libDaisy', project)).toEqual({ ok: true, dir: path.join(project, 'libs', 'libDaisy') });
    const r = await validateLibDaisyPath('~/surely-not-a-libdaisy-dir', project);
    expect(!r.ok && r.message).toContain(path.join(os.homedir(), 'surely-not-a-libdaisy-dir'));
  });
});
