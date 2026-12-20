import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {
  DaisyLibsService,
  describeDaisyLibsFailure,
  findDaisyLibs,
  installDaisyLibs,
  type DaisyLibsUi,
  type RunMake,
} from '../../../hardware/managed-daisy-libs';
import { ManagedToolchainError, type InstallDeps } from '../../../toolchain/managed-toolchain';
import type { ToolchainManifest } from '../../../toolchain/manifest';
import type { CancelToken } from '../../../toolchain/download';

// FR-HW-7: the managed libDaisy + DaisySP. Download, verification and
// extraction are the managed-toolchain installer's (injected here); this module
// adds the library build before the install is made final, and the messages.

const body = Buffer.from('daisy-libs archive');
const sha = crypto.createHash('sha256').update(body).digest('hex');
/** A daisy-libs manifest for bundle `daisy-libs-<n>` (FR-HW-7; n = 2 is libDaisy v9.0.0, FR-HW-10). */
function makeManifest(n: string, libDaisy: string): ToolchainManifest {
  const url = `https://github.com/bobpuley/ds-ide/releases/download/daisy-libs-${n}/daisy-libs-${n}.tar.gz`;
  return {
    schemaVersion: 1,
    toolchainVersion: n,
    components: [{
      name: 'daisy-libs', version: `libDaisy-${libDaisy}+DaisySP-a0494a3adb67`, url, mirrorUrl: url,
      sha256: sha, size: body.length, extractedSize: 1000, archiveRoot: `daisy-libs-${n}`, binDirs: [],
      requiredFiles: ['libDaisy/Makefile', 'libDaisy/core/Makefile', 'DaisySP/Makefile'],
    }],
  };
}

const manifest = makeManifest('2', 'v9.0.0');
/** The libDaisy v8.1.0 bundle that existing installs have. */
const manifestV1 = makeManifest('1', 'v8.1.0');

let storage: string;
beforeEach(() => { storage = fs.mkdtempSync(path.join(os.tmpdir(), 'ds-ide-dl-')); });
afterEach(() => fs.rmSync(storage, { recursive: true, force: true }));

const offline = (): Error => Object.assign(new Error('getaddrinfo ENOTFOUND github.com'), { code: 'ENOTFOUND' });

function installDeps(over: Partial<InstallDeps> = {}, m: ToolchainManifest = manifest): InstallDeps & { download: ReturnType<typeof vi.fn> } {
  const download = vi.fn(async (_u: string, dest: string) => { await fs.promises.writeFile(dest, body); });
  const extract = async (_a: string, dest: string): Promise<void> => {
    for (const f of m.components[0]!.requiredFiles) {
      const p = path.join(dest, m.components[0]!.archiveRoot!, f);
      await fs.promises.mkdir(path.dirname(p), { recursive: true });
      await fs.promises.writeFile(p, 'x');
    }
  };
  return { download, extract, freeBytes: async () => 1e12, ...over } as InstallDeps & { download: ReturnType<typeof vi.fn> };
}

/** A `make` that produces the library the directory builds. */
const goodMake: RunMake & ReturnType<typeof vi.fn> = vi.fn(async (cwd: string) => {
  const lib = path.basename(cwd) === 'libDaisy' ? 'libdaisy.a' : 'libdaisysp.a';
  await fs.promises.mkdir(path.join(cwd, 'build'), { recursive: true });
  await fs.promises.writeFile(path.join(cwd, 'build', lib), 'a');
}) as unknown as RunMake & ReturnType<typeof vi.fn>;

const leftovers = (): string[] => fs.readdirSync(storage).filter((n) => n.startsWith('.tmp'));

beforeEach(() => { goodMake.mockClear(); });

describe('installDaisyLibs()', () => {
  it('downloads, extracts, builds libDaisy then DaisySP, and installs under <storage>/<n>/', async () => {
    const libs = await installDaisyLibs({ storageDir: storage, manifest, runMake: goodMake }, installDeps());
    expect(libs.libDaisyDir).toBe(path.join(storage, '2', 'daisy-libs', 'libDaisy'));
    expect(libs.daisySpDir).toBe(path.join(storage, '2', 'daisy-libs', 'DaisySP'));
    expect(fs.existsSync(path.join(libs.libDaisyDir, 'build', 'libdaisy.a'))).toBe(true);
    expect(fs.existsSync(path.join(libs.daisySpDir, 'build', 'libdaisysp.a'))).toBe(true);
    expect(goodMake.mock.calls.map((c) => path.basename(c[0]))).toEqual(['libDaisy', 'DaisySP']);
    // built inside the temporary directory, never in the final one
    expect(goodMake.mock.calls[0]![0]).toContain(`${path.sep}.tmp-`);
    expect(await findDaisyLibs(storage, manifest)).toEqual(libs);
  });

  it('a present install is reused without any network access or build', async () => {
    await installDaisyLibs({ storageDir: storage, manifest, runMake: goodMake }, installDeps());
    goodMake.mockClear();
    const deps = installDeps();
    await installDaisyLibs({ storageDir: storage, manifest, runMake: goodMake }, deps);
    expect(deps.download).not.toHaveBeenCalled();
    expect(goodMake).not.toHaveBeenCalled();
  });

  it('replaces an existing daisy-libs-1 (libDaisy v8.1.0) install with daisy-libs-2 (FR-HW-10)', async () => {
    const old = await installDaisyLibs({ storageDir: storage, manifest: manifestV1, runMake: goodMake }, installDeps({}, manifestV1));
    expect(old.libDaisyDir).toBe(path.join(storage, '1', 'daisy-libs', 'libDaisy'));
    expect(await findDaisyLibs(storage, manifest)).toBeUndefined();
    goodMake.mockClear();

    const deps = installDeps();
    const libs = await installDaisyLibs({ storageDir: storage, manifest, runMake: goodMake }, deps);
    expect(deps.download.mock.calls[0]![0]).toBe(manifest.components[0]!.url);
    expect(goodMake).toHaveBeenCalledTimes(2);
    expect(libs.libDaisyDir).toBe(path.join(storage, '2', 'daisy-libs', 'libDaisy'));
    expect(fs.existsSync(path.join(storage, '1'))).toBe(false);
    expect(await findDaisyLibs(storage, manifest)).toEqual(libs);
    expect(leftovers()).toEqual([]);
  });

  it('a checksum mismatch installs nothing', async () => {
    const deps = installDeps({ download: vi.fn(async (_u: string, dest: string) => { await fs.promises.writeFile(dest, 'tampered!!!!!!!!!!'); }) });
    const err = await installDaisyLibs({ storageDir: storage, manifest, runMake: goodMake }, deps).catch((e: unknown) => e);
    expect((err as ManagedToolchainError).kind).toBe('hash-mismatch');
    expect(goodMake).not.toHaveBeenCalled();
    expect(fs.existsSync(path.join(storage, '2'))).toBe(false);
    expect(leftovers()).toEqual([]);
  });

  it('a build failure leaves no partial directory and names the library', async () => {
    const make: RunMake = async (cwd) => {
      if (path.basename(cwd) === 'DaisySP') throw new Error('make exited with code 2');
      await goodMake(cwd);
    };
    const err = await installDaisyLibs({ storageDir: storage, manifest, runMake: make }, installDeps()).catch((e: unknown) => e);
    expect((err as ManagedToolchainError).kind).toBe('build-failed');
    expect((err as ManagedToolchainError).component).toBe('DaisySP');
    expect((err as ManagedToolchainError).detail).toMatch(/code 2/);
    expect(fs.existsSync(path.join(storage, '2'))).toBe(false);
    expect(leftovers()).toEqual([]);
    expect(await findDaisyLibs(storage, manifest)).toBeUndefined();
  });

  it('a make that succeeds without producing the library is a build failure', async () => {
    const err = await installDaisyLibs({ storageDir: storage, manifest, runMake: async () => undefined }, installDeps())
      .catch((e: unknown) => e);
    expect((err as ManagedToolchainError).kind).toBe('build-failed');
    expect((err as ManagedToolchainError).detail).toMatch(/libdaisy\.a/);
  });

  it('cancelling during the build stops it and leaves nothing behind', async () => {
    let cancelled = false;
    const token: CancelToken = { get isCancellationRequested() { return cancelled; }, onCancellationRequested: () => ({ dispose() {} }) };
    const make: RunMake = async () => { cancelled = true; throw new Error('make cancelled'); };
    const err = await installDaisyLibs({ storageDir: storage, manifest, runMake: make, token }, installDeps()).catch((e: unknown) => e);
    expect((err as ManagedToolchainError).kind).toBe('cancelled');
    expect(fs.existsSync(path.join(storage, '2'))).toBe(false);
    expect(leftovers()).toEqual([]);
  });

  it('an offline attempt reports "offline"', async () => {
    const deps = installDeps({ download: vi.fn(async () => { throw offline(); }) });
    const err = await installDaisyLibs({ storageDir: storage, manifest, runMake: goodMake }, deps).catch((e: unknown) => e);
    expect((err as ManagedToolchainError).kind).toBe('offline');
  });

  it('reports progress from download through both builds', async () => {
    const steps: string[] = [];
    await installDaisyLibs({
      storageDir: storage, manifest, runMake: goodMake, onProgress: (m) => steps.push(m),
    }, installDeps());
    const iLib = steps.findIndex((s) => /Building libDaisy/.test(s));
    const iSp = steps.findIndex((s) => /Building DaisySP/.test(s));
    expect(steps.findIndex((s) => /Downloading|Unpacking/.test(s))).toBeLessThan(iLib);
    expect(iLib).toBeLessThan(iSp);
  });
});

describe('findDaisyLibs()', () => {
  it('does not trust an install whose built library has gone missing', async () => {
    const libs = await installDaisyLibs({ storageDir: storage, manifest, runMake: goodMake }, installDeps());
    fs.rmSync(path.join(libs.daisySpDir, 'build', 'libdaisysp.a'));
    expect(await findDaisyLibs(storage, manifest)).toBeUndefined();
  });
});

describe('describeDaisyLibsFailure()', () => {
  const kinds = ['offline', 'http', 'hash-mismatch', 'build-failed', 'extract-failed', 'cancelled'] as const;
  it.each(kinds)('%s says what went wrong and offers retry and ds-ide.libDaisyPath', (kind) => {
    const f = describeDaisyLibsFailure(new ManagedToolchainError(kind, 'x', { component: 'DaisySP', detail: 'd' }), storage);
    expect(f.message.length).toBeGreaterThan(20);
    expect(f.message).toMatch(/ds-ide\.libDaisyPath/);
    expect(f.actions).toEqual(['retry', 'settings']);
  });

  it('names the library that failed to build', () => {
    expect(describeDaisyLibsFailure(new ManagedToolchainError('build-failed', 'x', { component: 'DaisySP' }), storage).message)
      .toMatch(/DaisySP/);
  });
});

function fakeUi(answers: Array<'retry' | 'settings' | undefined> = []): DaisyLibsUi & { failures: string[]; settings: number } {
  const failures: string[] = [];
  const ui = {
    failures,
    settings: 0,
    withProgress: async <T>(_t: string, run: (r: (m: string, p: number) => void, t: CancelToken) => Promise<T>): Promise<T> =>
      run(() => undefined, { isCancellationRequested: false, onCancellationRequested: () => ({ dispose() {} }) }),
    showFailure: async (message: string) => { failures.push(message); return answers.shift(); },
    openLibDaisyPathSetting: () => { ui.settings++; },
  };
  return ui;
}

describe('DaisyLibsService.ensure()', () => {
  const config = { storageDir: '', extensionPath: '/ext' };
  beforeEach(() => { config.storageDir = storage; });

  it('installs on first use and returns the library paths', async () => {
    const ui = fakeUi();
    const svc = new DaisyLibsService(config, ui, { loadManifest: async () => manifest, installDeps: installDeps() });
    const libs = await svc.ensure(goodMake);
    expect(libs?.libDaisyDir).toBe(path.join(storage, '2', 'daisy-libs', 'libDaisy'));
    expect(ui.failures).toEqual([]);
  });

  it('on failure shows the cause; Retry tries again', async () => {
    let calls = 0;
    const download = vi.fn(async (_u: string, dest: string) => {
      if (calls++ < 2) throw offline(); // primary and mirror of the first attempt
      await fs.promises.writeFile(dest, body);
    });
    const ui = fakeUi(['retry']);
    const svc = new DaisyLibsService(config, ui, { loadManifest: async () => manifest, installDeps: installDeps({ download }) });
    expect(await svc.ensure(goodMake)).toBeDefined();
    expect(ui.failures).toHaveLength(1);
    expect(ui.failures[0]).toMatch(/internet/i);
  });

  it('"Set ds-ide.libDaisyPath" opens the setting and gives up this build', async () => {
    const ui = fakeUi(['settings']);
    const svc = new DaisyLibsService(config, ui, {
      loadManifest: async () => manifest, installDeps: installDeps({ download: vi.fn(async () => { throw offline(); }) }),
    });
    expect(await svc.ensure(goodMake)).toBeUndefined();
    expect(ui.settings).toBe(1);
  });

  it('dismissing the failure gives up without retrying', async () => {
    const deps = installDeps({ download: vi.fn(async () => { throw offline(); }) });
    const ui = fakeUi([undefined]);
    const svc = new DaisyLibsService(config, ui, { loadManifest: async () => manifest, installDeps: deps });
    expect(await svc.ensure(goodMake)).toBeUndefined();
    expect(deps.download).toHaveBeenCalledTimes(2); // primary + mirror, once
  });
});
