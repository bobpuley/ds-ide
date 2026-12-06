import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { EventEmitter } from 'events';
import * as vscode from 'vscode';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { makeTargetName, projectMakefile } from '../../../hardware/project-makefile';
import { buildForHardware, buildEnv } from '../../../commands/hardware-build';

// Mock toolchain module so tests don't depend on actual fs/execSync.
vi.mock('../../../hardware/toolchain', () => ({
  detectArmToolchain: vi.fn().mockResolvedValue('/opt/homebrew/bin/arm-none-eabi-gcc'),
  detectMake: vi.fn().mockResolvedValue('C:\\msys64\\usr\\bin\\make.exe'),
  armGccInstallHint: (platform?: string) => (platform === 'win32' ? 'WIN-ARM-HINT' : 'brew install arm-none-eabi-gcc'),
  makeInstallHint: (platform?: string) => (platform === 'win32' ? 'WIN-MAKE-HINT: MSYS2 pacman -S make' : 'MAC-MAKE-HINT'),
  NO_MAKEFILE_MESSAGE: 'No Makefile in this project. Build for Hardware needs a libDaisy-style Makefile; Add Makefile creates one for the effect source.',
}));

import { detectArmToolchain, detectMake } from '../../../hardware/toolchain';

// The suites below describe the macOS/Linux behaviour; the host platform is
// pinned so they hold on a Windows host too. Windows behaviour is tested
// separately with an explicit `platform` dependency (FR-WIN-TCH-2).
function pinHostPlatform(platform: NodeJS.Platform): () => void {
  const original = Object.getOwnPropertyDescriptor(process, 'platform')!;
  Object.defineProperty(process, 'platform', { value: platform });
  return () => Object.defineProperty(process, 'platform', original);
}

function makeDiagnostics() {
  return {
    set: vi.fn(),
    clear: vi.fn(),
    dispose: vi.fn(),
  } as unknown as vscode.DiagnosticCollection;
}

function makeChannel(): vscode.OutputChannel {
  return {
    appendLine: vi.fn(),
    show: vi.fn(),
    dispose: vi.fn(),
  } as unknown as vscode.OutputChannel;
}

function makeSpawn(exitCode = 0, stderr = ''): typeof import('child_process').spawn {
  return vi.fn(() => {
    const proc = new EventEmitter() as ReturnType<typeof import('child_process').spawn>;
    const stdout = new EventEmitter() as NodeJS.ReadableStream;
    const stderrStream = new EventEmitter() as NodeJS.ReadableStream;
    (proc as unknown as Record<string, unknown>)['stdout'] = stdout;
    (proc as unknown as Record<string, unknown>)['stderr'] = stderrStream;
    process.nextTick(() => {
      if (stderr) stderrStream.emit('data', Buffer.from(stderr));
      proc.emit('close', exitCode);
    });
    return proc;
  }) as unknown as typeof import('child_process').spawn;
}

describe('buildForHardware()', () => {
  let restorePlatform: () => void;
  beforeEach(() => {
    restorePlatform = pinHostPlatform('darwin');
    vi.clearAllMocks();
    (vscode.workspace.getConfiguration as ReturnType<typeof vi.fn>).mockReturnValue({
      get: vi.fn(() => undefined),
    });
  });
  afterEach(() => restorePlatform());

  it('shows success message when make exits with code 0', async () => {
    const spawn = makeSpawn(0);
    await buildForHardware('/project', makeDiagnostics(), makeChannel(), { makefileExists: async () => true, spawn });
    expect(vscode.window.showInformationMessage).toHaveBeenCalledWith(
      expect.stringContaining('hardware build succeeded'),
    );
  });

  it('shows error message when make exits with non-zero code', async () => {
    const spawn = makeSpawn(2);
    await buildForHardware('/project', makeDiagnostics(), makeChannel(), { makefileExists: async () => true, spawn });
    expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(
      expect.stringContaining('hardware build failed'),
    );
  });

  it('reports success / failure as its result so Build & Flash can stop on a failed build (FR-TRN-3)', async () => {
    expect(await buildForHardware('/project', makeDiagnostics(), makeChannel(), { makefileExists: async () => true, spawn: makeSpawn(0) })).toBe(true);
    expect(await buildForHardware('/project', makeDiagnostics(), makeChannel(), { makefileExists: async () => true, spawn: makeSpawn(2) })).toBe(false);
    (detectArmToolchain as ReturnType<typeof vi.fn>).mockResolvedValueOnce(undefined);
    expect(await buildForHardware('/project', makeDiagnostics(), makeChannel(), { makefileExists: async () => true, spawn: makeSpawn(0) })).toBe(false);
  });

  it('shows error and skips make when toolchain is not found', async () => {
    (detectArmToolchain as ReturnType<typeof vi.fn>).mockResolvedValueOnce(undefined);
    const spawn = makeSpawn(0);

    await buildForHardware('/project', makeDiagnostics(), makeChannel(), { makefileExists: async () => true, spawn });

    expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(
      expect.stringContaining('arm-none-eabi-gcc not found'),
    );
    expect(spawn).not.toHaveBeenCalled();
  });

  it('names the install hint in the notification and the output channel when the toolchain is missing (FR-PRE-2)', async () => {
    (detectArmToolchain as ReturnType<typeof vi.fn>).mockResolvedValueOnce(undefined);
    const channel = makeChannel();
    await buildForHardware('/project', makeDiagnostics(), channel, { makefileExists: async () => true, spawn: makeSpawn(0) });
    expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(expect.stringContaining('brew install arm-none-eabi-gcc'));
    expect(channel.appendLine).toHaveBeenCalledWith(expect.stringContaining('brew install arm-none-eabi-gcc'));
  });

  it('does not run make and says so when the project has no Makefile (FR-PRE-3)', async () => {
    const spawn = makeSpawn(0);
    const channel = makeChannel();
    const ok = await buildForHardware('/project', makeDiagnostics(), channel, { makefileExists: async () => false, spawn });
    expect(ok).toBe(false);
    expect(spawn).not.toHaveBeenCalled();
    const msg = 'No Makefile in this project. Build for Hardware needs a libDaisy-style Makefile; Add Makefile creates one for the effect source.';
    expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(expect.stringContaining(msg), 'Add Makefile');
    expect(channel.appendLine).toHaveBeenCalledWith(msg);
  });

  it('looks for the Makefile in the project root (FR-PRE-3)', async () => {
    const makefileExists = vi.fn(async () => true);
    await buildForHardware('/project', makeDiagnostics(), makeChannel(), { makefileExists, spawn: makeSpawn(0) });
    expect(makefileExists).toHaveBeenCalledWith('/project');
  });

  it('applies diagnostics after a failed build', async () => {
    const diagnosticLine =
      '/project/effect.cpp:10:5: error: use of undeclared identifier \'foo\'';
    const spawn = vi.fn(() => {
      const proc = new EventEmitter() as ReturnType<typeof import('child_process').spawn>;
      const stderr = new EventEmitter() as NodeJS.ReadableStream;
      (proc as unknown as Record<string, unknown>)['stdout'] = new EventEmitter();
      (proc as unknown as Record<string, unknown>)['stderr'] = stderr;
      process.nextTick(() => {
        stderr.emit('data', Buffer.from(diagnosticLine + '\n'));
        proc.emit('close', 1);
      });
      return proc;
    }) as unknown as typeof import('child_process').spawn;

    const diagnostics = makeDiagnostics();
    await buildForHardware('/project', diagnostics, makeChannel(), { makefileExists: async () => true, spawn });

    expect(diagnostics.clear).toHaveBeenCalled();
    expect(diagnostics.set).toHaveBeenCalled();
  });

  it('reads the arm toolchain path from the ds-ide configuration', async () => {
    (vscode.workspace.getConfiguration as ReturnType<typeof vi.fn>).mockReturnValue({
      get: vi.fn((key: string) => key === 'armToolchainPath' ? '/custom/bin' : undefined),
    });
    const spawn = makeSpawn(0);
    await buildForHardware('/project', makeDiagnostics(), makeChannel(), { makefileExists: async () => true, spawn });
    expect(detectArmToolchain).toHaveBeenCalledWith('/custom/bin');
  });

  it('invokes make in the project root', async () => {
    const spawn = makeSpawn(0);
    await buildForHardware('/my/project', makeDiagnostics(), makeChannel(), { makefileExists: async () => true, spawn });
    const call = (spawn as ReturnType<typeof vi.fn>).mock.calls[0]!;
    expect(call[0]).toBe('make');
    expect((call[2] as { cwd: string }).cwd).toBe('/my/project');
  });

  it('reuses the passed-in channel instead of creating a fallback', async () => {
    const spawn = makeSpawn(0);
    const channel = makeChannel();
    await buildForHardware('/project', makeDiagnostics(), channel, { makefileExists: async () => true, spawn });
    expect(vscode.window.createOutputChannel).not.toHaveBeenCalled();
    expect(channel.show).toHaveBeenCalled();
  });

  it('kills the make process when the cancellation token fires (FR-EXT-16)', async () => {
    let killed = false;
    let spawnedResolve!: () => void;
    const spawned = new Promise<void>((res) => { spawnedResolve = res; });
    const spawn = vi.fn(() => {
      const proc = new EventEmitter() as ReturnType<typeof import('child_process').spawn>;
      (proc as unknown as Record<string, unknown>)['stdout'] = new EventEmitter();
      (proc as unknown as Record<string, unknown>)['stderr'] = new EventEmitter();
      proc.kill = vi.fn(() => {
        killed = true;
        proc.emit('close', null);
        return true;
      });
      // Never closes on its own — simulates a hung `make`.
      spawnedResolve();
      return proc;
    }) as unknown as typeof import('child_process').spawn;

    const source = new vscode.CancellationTokenSource();
    const resultPromise = buildForHardware('/project', makeDiagnostics(), makeChannel(), { makefileExists: async () => true, spawn }, source.token);
    await spawned; // wait until runMake has spawned + wired the cancellation listener
    source.cancel();
    await resultPromise;

    expect(killed).toBe(true);
    expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(
      expect.stringContaining('hardware build failed'),
    );
  });

  it('prints the memory region table on a successful build (FR-HW-5b)', async () => {
    const regionOutput = [
      'Memory region         Used Size  Region Size  %age Used',
      '       FLASH:          0 GB       128 KB      0.00%',
      '     DTCMRAM:        7440 B       128 KB      5.68%',
    ].join('\n');
    const spawn = makeSpawn(0, regionOutput);
    const channel = makeChannel();
    await buildForHardware('/project', makeDiagnostics(), channel, { makefileExists: async () => true, spawn });

    const lines = (channel.appendLine as ReturnType<typeof vi.fn>).mock.calls.map((c) => c[0]);
    expect(lines.some((l: string) => l.includes('Memory region usage'))).toBe(true);
    expect(lines.some((l: string) => l.includes('FLASH'))).toBe(true);
    expect(vscode.window.showWarningMessage).not.toHaveBeenCalled();
  });

  it('shows a warning when a region is at or above 75% used (FR-HW-5b)', async () => {
    const regionOutput = [
      'Memory region         Used Size  Region Size  %age Used',
      '       FLASH:        100 KB       128 KB     78.13%',
    ].join('\n');
    const spawn = makeSpawn(0, regionOutput);
    await buildForHardware('/project', makeDiagnostics(), makeChannel(), { makefileExists: async () => true, spawn });

    expect(vscode.window.showWarningMessage).toHaveBeenCalledWith(
      expect.stringContaining('FLASH'),
    );
  });

  it('does not warn when all regions are below 75% used (FR-HW-5b)', async () => {
    const regionOutput = [
      'Memory region         Used Size  Region Size  %age Used',
      '       FLASH:         10 KB       128 KB      7.81%',
    ].join('\n');
    const spawn = makeSpawn(0, regionOutput);
    await buildForHardware('/project', makeDiagnostics(), makeChannel(), { makefileExists: async () => true, spawn });

    expect(vscode.window.showWarningMessage).not.toHaveBeenCalled();
  });

  it('shows a precise overflow error message on a region overflow (FR-HW-5b)', async () => {
    const overflowOutput = [
      "arm-none-eabi-ld: effect.elf section `.text' will not fit in region `FLASH'",
      "arm-none-eabi-ld: region `FLASH' overflowed by 1234 bytes",
    ].join('\n');
    const spawn = makeSpawn(1, overflowOutput);
    await buildForHardware('/project', makeDiagnostics(), makeChannel(), { makefileExists: async () => true, spawn });

    expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(
      expect.stringMatching(/FLASH.*overflowed by 1234 bytes/),
    );
  });

  it('shows a fallback overflow message when the precise pattern does not match (FR-HW-5b)', async () => {
    const overflowOutput = 'arm-none-eabi-ld: some future wording that mentions the region overflowed differently';
    const spawn = makeSpawn(1, overflowOutput);
    await buildForHardware('/project', makeDiagnostics(), makeChannel(), { makefileExists: async () => true, spawn });

    expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(
      expect.stringContaining("couldn't be parsed precisely"),
    );
  });

  it('hard-errors on any SDRAM usage when hardwareVariant is base, regardless of %age used (FR-HW-5c)', async () => {
    (vscode.workspace.getConfiguration as ReturnType<typeof vi.fn>).mockReturnValue({
      get: vi.fn((key: string) => key === 'hardwareVariant' ? 'base' : undefined),
    });
    const regionOutput = [
      'Memory region         Used Size  Region Size  %age Used',
      '       SDRAM:         10 MB        64 MB     15.63%',
    ].join('\n');
    const spawn = makeSpawn(0, regionOutput);
    await buildForHardware('/project', makeDiagnostics(), makeChannel(), { makefileExists: async () => true, spawn });

    expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(
      expect.stringContaining('SDRAM'),
    );
  });

  it('does not hard-error on SDRAM usage when hardwareVariant is 65mb-sdram (FR-HW-5c)', async () => {
    (vscode.workspace.getConfiguration as ReturnType<typeof vi.fn>).mockReturnValue({
      get: vi.fn((key: string) => key === 'hardwareVariant' ? '65mb-sdram' : undefined),
    });
    const regionOutput = [
      'Memory region         Used Size  Region Size  %age Used',
      '       SDRAM:         10 MB        64 MB     15.63%',
    ].join('\n');
    const spawn = makeSpawn(0, regionOutput);
    await buildForHardware('/project', makeDiagnostics(), makeChannel(), { makefileExists: async () => true, spawn });

    expect(vscode.window.showErrorMessage).not.toHaveBeenCalled();
    expect(vscode.window.showWarningMessage).not.toHaveBeenCalled();
  });

  it('never triggers the SDRAM rule when SDRAM usage is zero, regardless of variant (FR-HW-5c)', async () => {
    (vscode.workspace.getConfiguration as ReturnType<typeof vi.fn>).mockReturnValue({
      get: vi.fn((key: string) => key === 'hardwareVariant' ? 'base' : undefined),
    });
    const regionOutput = [
      'Memory region         Used Size  Region Size  %age Used',
      '       SDRAM:          0 GB        64 MB      0.00%',
    ].join('\n');
    const spawn = makeSpawn(0, regionOutput);
    await buildForHardware('/project', makeDiagnostics(), makeChannel(), { makefileExists: async () => true, spawn });

    expect(vscode.window.showErrorMessage).not.toHaveBeenCalled();
  });

  it('defaults hardwareVariant to base when unset (FR-HW-5c)', async () => {
    // beforeEach already stubs getConfiguration().get() to return undefined for every key.
    const regionOutput = [
      'Memory region         Used Size  Region Size  %age Used',
      '       SDRAM:         10 MB        64 MB     15.63%',
    ].join('\n');
    const spawn = makeSpawn(0, regionOutput);
    await buildForHardware('/project', makeDiagnostics(), makeChannel(), { makefileExists: async () => true, spawn });

    expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(
      expect.stringContaining('SDRAM'),
    );
  });

  it('prompts for hardware variant when unset, then persists the answer (FR-HW-5d)', async () => {
    const update = vi.fn(async () => undefined);
    (vscode.workspace.getConfiguration as ReturnType<typeof vi.fn>).mockReturnValue({
      get: vi.fn(() => undefined),
      inspect: vi.fn(() => ({
        key: 'ds-ide.hardwareVariant', defaultValue: 'base',
        globalValue: undefined, workspaceValue: undefined, workspaceFolderValue: undefined,
      })),
      update,
    });
    (vscode.window.showQuickPick as ReturnType<typeof vi.fn>).mockImplementation(
      async (items: { variant: string }[]) => items.find((i) => i.variant === '65mb-sdram'),
    );

    const spawn = makeSpawn(0);
    await buildForHardware('/project', makeDiagnostics(), makeChannel(), { makefileExists: async () => true, spawn });

    expect(vscode.window.showQuickPick).toHaveBeenCalledOnce();
    expect(update).toHaveBeenCalledWith('hardwareVariant', '65mb-sdram', vscode.ConfigurationTarget.WorkspaceFolder);
  });

  it('does not prompt when hardwareVariant is already set (FR-HW-5d)', async () => {
    (vscode.workspace.getConfiguration as ReturnType<typeof vi.fn>).mockReturnValue({
      get: vi.fn((key: string) => key === 'hardwareVariant' ? 'base' : undefined),
      inspect: vi.fn(() => ({
        key: 'ds-ide.hardwareVariant', defaultValue: 'base',
        globalValue: undefined, workspaceValue: undefined, workspaceFolderValue: 'base',
      })),
      update: vi.fn(async () => undefined),
    });

    const spawn = makeSpawn(0);
    await buildForHardware('/project', makeDiagnostics(), makeChannel(), { makefileExists: async () => true, spawn });

    expect(vscode.window.showQuickPick).not.toHaveBeenCalled();
  });

  it('defaults to base for this build only when the prompt is dismissed, without persisting (FR-HW-5d)', async () => {
    const update = vi.fn(async () => undefined);
    (vscode.workspace.getConfiguration as ReturnType<typeof vi.fn>).mockReturnValue({
      get: vi.fn(() => undefined),
      inspect: vi.fn(() => ({
        key: 'ds-ide.hardwareVariant', defaultValue: 'base',
        globalValue: undefined, workspaceValue: undefined, workspaceFolderValue: undefined,
      })),
      update,
    });
    (vscode.window.showQuickPick as ReturnType<typeof vi.fn>).mockResolvedValue(undefined);

    const spawn = makeSpawn(0);
    await buildForHardware('/project', makeDiagnostics(), makeChannel(), { makefileExists: async () => true, spawn });

    expect(update).not.toHaveBeenCalled();
    expect(vscode.window.showInformationMessage).toHaveBeenCalledWith(
      expect.stringContaining('hardware build succeeded'),
    );
  });

  it('still parses a diagnostic line split across two stderr chunks (FR-EXT-12)', async () => {
    const diagnosticLine =
      "/project/effect.cpp:10:5: error: use of undeclared identifier 'foo'";
    const spawn = vi.fn(() => {
      const proc = new EventEmitter() as ReturnType<typeof import('child_process').spawn>;
      const stderr = new EventEmitter() as NodeJS.ReadableStream;
      (proc as unknown as Record<string, unknown>)['stdout'] = new EventEmitter();
      (proc as unknown as Record<string, unknown>)['stderr'] = stderr;
      process.nextTick(() => {
        const splitPoint = diagnosticLine.indexOf('error:');
        stderr.emit('data', Buffer.from(diagnosticLine.slice(0, splitPoint)));
        stderr.emit('data', Buffer.from(diagnosticLine.slice(splitPoint) + '\n'));
        proc.emit('close', 1);
      });
      return proc;
    }) as unknown as typeof import('child_process').spawn;

    const diagnostics = makeDiagnostics();
    await buildForHardware('/project', diagnostics, makeChannel(), { makefileExists: async () => true, spawn });

    expect(diagnostics.set).toHaveBeenCalled();
    const setCall = (diagnostics.set as ReturnType<typeof vi.fn>).mock.calls[0];
    const diagArray = setCall?.[1] as { message: string }[];
    expect(diagArray?.[0]?.message).toContain("undeclared identifier 'foo'");
  });
});

// ── Windows (FR-WIN-TCH-2) ───────────────────────────────────────────────────

describe('buildEnv()', () => {
  it('prefixes PATH with the compiler directory, joined with ":" on macOS/Linux', () => {
    const env = buildEnv('/opt/arm/bin/arm-none-eabi-gcc', undefined, { PATH: '/usr/bin:/bin' }, 'darwin');
    expect(env['PATH']).toBe('/opt/arm/bin:/usr/bin:/bin');
  });

  it('prefixes PATH with ";" on Windows, compiler directory first, then make\'s', () => {
    const env = buildEnv(
      'C:\\arm\\bin\\arm-none-eabi-gcc.exe', 'C:\\msys64\\usr\\bin\\make.exe',
      { Path: 'C:\\Windows\\System32' }, 'win32',
    );
    expect(env['Path']).toBe('C:\\arm\\bin;C:\\msys64\\usr\\bin;C:\\Windows\\System32');
  });

  it('on Windows writes back to the existing "Path" key instead of adding a second "PATH"', () => {
    const env = buildEnv('C:\\arm\\bin\\arm-none-eabi-gcc.exe', undefined, { Path: 'C:\\x', Other: '1' }, 'win32');
    expect(Object.keys(env).filter((k) => k.toUpperCase() === 'PATH')).toEqual(['Path']);
    expect(env['Other']).toBe('1');
  });

  it('does not repeat a directory that holds both tools', () => {
    const env = buildEnv('C:\\t\\bin\\arm-none-eabi-gcc.exe', 'C:\\t\\bin\\make.exe', { Path: 'C:\\x' }, 'win32');
    expect(env['Path']).toBe('C:\\t\\bin;C:\\x');
  });

  it('leaves PATH alone when the compiler path has no directory (bare command)', () => {
    expect(buildEnv('arm-none-eabi-gcc', undefined, { PATH: '/usr/bin' }, 'darwin')['PATH']).toBe('/usr/bin');
  });

  it('does not modify the environment it was given', () => {
    const base = { PATH: '/usr/bin' };
    buildEnv('/opt/arm/bin/arm-none-eabi-gcc', undefined, base, 'darwin');
    expect(base.PATH).toBe('/usr/bin');
  });
});

describe('buildForHardware() on Windows (FR-WIN-TCH-2)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (vscode.workspace.getConfiguration as ReturnType<typeof vi.fn>).mockReturnValue({ get: vi.fn(() => undefined) });
    (detectArmToolchain as ReturnType<typeof vi.fn>).mockResolvedValue('C:\\arm\\bin\\arm-none-eabi-gcc.exe');
    (detectMake as ReturnType<typeof vi.fn>).mockResolvedValue('C:\\msys64\\usr\\bin\\make.exe');
  });

  it('says make is missing, and how to get one, without spawning anything', async () => {
    (detectMake as ReturnType<typeof vi.fn>).mockResolvedValueOnce(undefined);
    const spawn = makeSpawn(0);
    const channel = makeChannel();
    const ok = await buildForHardware('C:\\proj', makeDiagnostics(), channel,
      { makefileExists: async () => true, spawn, platform: 'win32' });
    expect(ok).toBe(false);
    expect(spawn).not.toHaveBeenCalled();
    expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(expect.stringContaining('make not found'));
    expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(expect.stringContaining('MSYS2 pacman -S make'));
    expect(channel.appendLine).toHaveBeenCalledWith(expect.stringContaining('WIN-MAKE-HINT'));
  });

  it('runs the make it found (full path) with both tool directories on PATH', async () => {
    const spawn = makeSpawn(0);
    const original = process.env['Path'];
    const ok = await buildForHardware('C:\\proj', makeDiagnostics(), makeChannel(),
      { makefileExists: async () => true, spawn, platform: 'win32' });
    expect(ok).toBe(true);
    const call = (spawn as ReturnType<typeof vi.fn>).mock.calls[0]!;
    expect(call[0]).toBe('C:\\msys64\\usr\\bin\\make.exe');
    const env = (call[2] as { env: Record<string, string> }).env;
    const key = Object.keys(env).find((k) => k.toUpperCase() === 'PATH')!;
    expect(env[key]!.startsWith('C:\\arm\\bin;C:\\msys64\\usr\\bin')).toBe(true);
    expect(process.env['Path']).toBe(original);
  });

  it('uses the Windows install hint when the toolchain is missing', async () => {
    (detectArmToolchain as ReturnType<typeof vi.fn>).mockResolvedValueOnce(undefined);
    const channel = makeChannel();
    await buildForHardware('C:\\proj', makeDiagnostics(), channel,
      { makefileExists: async () => true, spawn: makeSpawn(0), platform: 'win32' });
    expect(channel.appendLine).toHaveBeenCalledWith(expect.stringContaining('WIN-ARM-HINT'));
  });
});

describe('buildForHardware() when make cannot be started (any platform)', () => {
  let restorePlatform: () => void;
  beforeEach(() => {
    restorePlatform = pinHostPlatform('darwin');
    vi.clearAllMocks();
    (vscode.workspace.getConfiguration as ReturnType<typeof vi.fn>).mockReturnValue({ get: vi.fn(() => undefined) });
    (detectArmToolchain as ReturnType<typeof vi.fn>).mockResolvedValue('/opt/homebrew/bin/arm-none-eabi-gcc');
  });
  afterEach(() => restorePlatform());

  it('maps a spawn ENOENT to "make not found" with the install hint, not a bare spawn error', async () => {
    const spawn = vi.fn(() => {
      const proc = new EventEmitter() as ReturnType<typeof import('child_process').spawn>;
      (proc as unknown as Record<string, unknown>)['stdout'] = new EventEmitter();
      (proc as unknown as Record<string, unknown>)['stderr'] = new EventEmitter();
      process.nextTick(() => proc.emit('error', Object.assign(new Error('spawn make ENOENT'), { code: 'ENOENT' })));
      return proc;
    }) as unknown as typeof import('child_process').spawn;
    await buildForHardware('/project', makeDiagnostics(), makeChannel(), { makefileExists: async () => true, spawn });
    expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(expect.stringContaining('make not found'));
    expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(expect.stringContaining('MAC-MAKE-HINT'));
  });

  it('keeps spawning plain `make` on macOS/Linux (no detection step)', async () => {
    const spawn = makeSpawn(0);
    await buildForHardware('/project', makeDiagnostics(), makeChannel(), { makefileExists: async () => true, spawn });
    expect(detectMake).not.toHaveBeenCalled();
    expect((spawn as ReturnType<typeof vi.fn>).mock.calls[0]![0]).toBe('make');
  });
});

// FR-HW-7: Build for Hardware against the managed libDaisy + DaisySP (or the
// user's own libDaisy) through .ds-ide/libs.
describe('buildForHardware() — managed libraries', () => {
  let restorePlatform: () => void;
  const managed = { libDaisyDir: '/gs/daisy-libs/1/daisy-libs/libDaisy', daisySpDir: '/gs/daisy-libs/1/daisy-libs/DaisySP' };
  let settings: Record<string, string | undefined>;

  beforeEach(() => {
    restorePlatform = pinHostPlatform('darwin');
    vi.clearAllMocks();
    settings = {};
    (vscode.workspace.getConfiguration as ReturnType<typeof vi.fn>).mockReturnValue({ get: vi.fn((k: string) => settings[k]) });
    (detectArmToolchain as ReturnType<typeof vi.fn>).mockResolvedValue('/opt/homebrew/bin/arm-none-eabi-gcc');
    (detectMake as ReturnType<typeof vi.fn>).mockResolvedValue('/usr/bin/make');
  });
  afterEach(() => restorePlatform());

  const deps = (over: Record<string, unknown> = {}) => ({
    makefileExists: async () => true,
    spawn: makeSpawn(0),
    daisyLibs: { ensure: vi.fn(async () => managed) },
    linkLibs: vi.fn(async () => undefined),
    validateLibDaisyPath: vi.fn(async (p: string) => ({ ok: true as const, dir: `/abs/${p}` })),
    ...over,
  });

  it('links the project to the managed copy and passes the link paths to make', async () => {
    const d = deps();
    expect(await buildForHardware('/project', makeDiagnostics(), makeChannel(), d)).toBe(true);
    expect(d.linkLibs).toHaveBeenCalledWith('/project', { libDaisy: managed.libDaisyDir, daisySp: managed.daisySpDir });
    const [cmd, args, opts] = (d.spawn as ReturnType<typeof vi.fn>).mock.calls[0]!;
    expect(cmd).toBe('make');
    expect(args).toEqual(['LIBDAISY_DIR=.ds-ide/libs/libDaisy', 'DAISYSP_DIR=.ds-ide/libs/DaisySP']);
    expect(opts.cwd).toBe('/project');
  });

  it('a project path with spaces never reaches make: only relative link paths do', async () => {
    const d = deps();
    await buildForHardware('/Users/a b/My Effect', makeDiagnostics(), makeChannel(), d);
    const [, args, opts] = (d.spawn as ReturnType<typeof vi.fn>).mock.calls[0]!;
    for (const a of args as string[]) expect(a).not.toMatch(/\s/);
    expect(opts.cwd).toBe('/Users/a b/My Effect');
  });

  it('builds the libraries with the same make and toolchain, streaming to the output channel', async () => {
    const channel = makeChannel();
    let libBuild: Promise<void> | undefined;
    const d = deps({
      daisyLibs: { ensure: vi.fn(async (runMake: (cwd: string) => Promise<void>) => { libBuild = runMake('/tmp/x/libDaisy'); await libBuild; return managed; }) },
      spawn: makeSpawn(0, 'compiling libDaisy'),
    });
    await buildForHardware('/project', makeDiagnostics(), channel, d);
    const first = (d.spawn as ReturnType<typeof vi.fn>).mock.calls[0]!;
    expect(first[0]).toBe('make');
    expect(first[2].cwd).toBe('/tmp/x/libDaisy');
    expect(String(first[2].env.PATH)).toContain('/opt/homebrew/bin');
    expect(channel.appendLine).toHaveBeenCalledWith('compiling libDaisy');
  });

  it('stops without running make when the libraries are not available (failure already reported)', async () => {
    const d = deps({ daisyLibs: { ensure: vi.fn(async () => undefined) } });
    expect(await buildForHardware('/project', makeDiagnostics(), makeChannel(), d)).toBe(false);
    expect(d.spawn).not.toHaveBeenCalled();
    expect(d.linkLibs).not.toHaveBeenCalled();
  });

  it('a missing ARM toolchain is reported before anything is fetched', async () => {
    (detectArmToolchain as ReturnType<typeof vi.fn>).mockResolvedValueOnce(undefined);
    const d = deps();
    expect(await buildForHardware('/project', makeDiagnostics(), makeChannel(), d)).toBe(false);
    expect(d.daisyLibs.ensure).not.toHaveBeenCalled();
    expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(expect.stringContaining('arm-none-eabi-gcc not found'));
  });

  it('a missing make on macOS is reported with the install hint before anything is fetched', async () => {
    (detectMake as ReturnType<typeof vi.fn>).mockResolvedValueOnce(undefined);
    const d = deps();
    expect(await buildForHardware('/project', makeDiagnostics(), makeChannel(), d)).toBe(false);
    expect(d.daisyLibs.ensure).not.toHaveBeenCalled();
    expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(expect.stringContaining('MAC-MAKE-HINT'));
  });

  it('ds-ide.libDaisyPath: libDaisy is linked to the user\'s checkout, DaisySP stays the managed copy', async () => {
    settings['libDaisyPath'] = '~/libDaisy';
    const d = deps();
    expect(await buildForHardware('/project', makeDiagnostics(), makeChannel(), d)).toBe(true);
    expect(d.validateLibDaisyPath).toHaveBeenCalledWith('~/libDaisy', '/project');
    expect(d.linkLibs).toHaveBeenCalledWith('/project', { libDaisy: '/abs/~/libDaisy', daisySp: managed.daisySpDir });
  });

  it('an invalid ds-ide.libDaisyPath is reported and nothing is fetched or built', async () => {
    settings['libDaisyPath'] = '/nope';
    const channel = makeChannel();
    const d = deps({ validateLibDaisyPath: vi.fn(async () => ({ ok: false as const, message: 'ds-ide.libDaisyPath (/nope) is not a libDaisy checkout: core/Makefile not found.' })) });
    expect(await buildForHardware('/project', makeDiagnostics(), channel, d)).toBe(false);
    expect(d.daisyLibs.ensure).not.toHaveBeenCalled();
    expect(d.spawn).not.toHaveBeenCalled();
    expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(expect.stringContaining('core/Makefile not found'), 'Open Setting');
    expect(channel.appendLine).toHaveBeenCalledWith(expect.stringContaining('core/Makefile not found'));
  });

  it('the invalid-libDaisyPath error offers Open Setting, which opens the setting', async () => {
    settings['libDaisyPath'] = '/nope';
    (vscode.window.showErrorMessage as ReturnType<typeof vi.fn>).mockResolvedValueOnce('Open Setting');
    const d = deps({ validateLibDaisyPath: vi.fn(async () => ({ ok: false as const, message: 'ds-ide.libDaisyPath (/nope) is not a libDaisy checkout' })) });
    await buildForHardware('/project', makeDiagnostics(), makeChannel(), d);
    expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(expect.stringContaining('/nope'), 'Open Setting');
    expect(vscode.commands.executeCommand).toHaveBeenCalledWith('workbench.action.openSettings', 'ds-ide.libDaisyPath');
  });

  it('dismissing the invalid-libDaisyPath error opens nothing', async () => {
    settings['libDaisyPath'] = '/nope';
    (vscode.window.showErrorMessage as ReturnType<typeof vi.fn>).mockResolvedValueOnce(undefined);
    const d = deps({ validateLibDaisyPath: vi.fn(async () => ({ ok: false as const, message: 'bad' })) });
    await buildForHardware('/project', makeDiagnostics(), makeChannel(), d);
    expect(vscode.commands.executeCommand).not.toHaveBeenCalledWith('workbench.action.openSettings', expect.anything());
  });

  it('an empty ds-ide.libDaisyPath means the managed copy', async () => {
    settings['libDaisyPath'] = '  ';
    const d = deps();
    await buildForHardware('/project', makeDiagnostics(), makeChannel(), d);
    expect(d.validateLibDaisyPath).not.toHaveBeenCalled();
    expect(d.linkLibs).toHaveBeenCalledWith('/project', { libDaisy: managed.libDaisyDir, daisySp: managed.daisySpDir });
  });

  it('a link that cannot be created is reported and make does not run', async () => {
    const d = deps({ linkLibs: vi.fn(async () => { throw new Error('Could not create the link … set ds-ide.libDaisyPath'); }) });
    expect(await buildForHardware('/project', makeDiagnostics(), makeChannel(), d)).toBe(false);
    expect(d.spawn).not.toHaveBeenCalled();
    expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(expect.stringContaining('ds-ide.libDaisyPath'));
  });
});

// FR-HW-9: a project without a Makefile gets one in one click.
describe('buildForHardware() — Add Makefile', () => {
  let restorePlatform: () => void;
  let dir: string;
  beforeEach(() => {
    restorePlatform = pinHostPlatform('darwin');
    vi.clearAllMocks();
    (vscode.workspace.getConfiguration as ReturnType<typeof vi.fn>).mockReturnValue({ get: vi.fn(() => undefined) });
    (detectArmToolchain as ReturnType<typeof vi.fn>).mockResolvedValue('/opt/homebrew/bin/arm-none-eabi-gcc');
    dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ds-ide-addmk-')), 'My Effect');
    fs.mkdirSync(dir);
  });
  afterEach(() => { restorePlatform(); fs.rmSync(path.dirname(dir), { recursive: true, force: true }); });

  const pick = (answer: string | undefined): void => {
    (vscode.window.showErrorMessage as ReturnType<typeof vi.fn>).mockResolvedValueOnce(answer);
  };
  const makefile = (): string => path.join(dir, 'Makefile');

  it('offers Add Makefile on the missing-Makefile error', async () => {
    pick(undefined);
    await buildForHardware(dir, makeDiagnostics(), makeChannel(), { spawn: makeSpawn(0) });
    expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(expect.stringContaining('No Makefile'), 'Add Makefile');
  });

  it('Add Makefile writes the project Makefile for the effect source, then builds', async () => {
    fs.writeFileSync(path.join(dir, 'fx.cpp'), '// effect');
    pick('Add Makefile');
    const spawn = makeSpawn(0);
    expect(await buildForHardware(dir, makeDiagnostics(), makeChannel(), { spawn })).toBe(true);
    expect(fs.readFileSync(makefile(), 'utf8')).toBe(projectMakefile({ target: makeTargetName('My Effect'), source: 'fx.cpp' }));
    expect(fs.readFileSync(makefile(), 'utf8')).toMatch(/^TARGET = My_Effect$/m);
    expect(spawn).toHaveBeenCalledTimes(1);
    expect((spawn as ReturnType<typeof vi.fn>).mock.calls[0]![2].cwd).toBe(dir);
  });

  it('names an effect source under src/ by its relative path', async () => {
    fs.mkdirSync(path.join(dir, 'src'));
    fs.writeFileSync(path.join(dir, 'src', 'fx.cpp'), '// effect');
    pick('Add Makefile');
    await buildForHardware(dir, makeDiagnostics(), makeChannel(), { spawn: makeSpawn(0) });
    expect(fs.readFileSync(makefile(), 'utf8')).toMatch(/^CPP_SOURCES = src\/fx\.cpp$/m);
  });

  it('never overwrites an existing Makefile', async () => {
    fs.writeFileSync(path.join(dir, 'fx.cpp'), '// effect');
    fs.writeFileSync(makefile(), 'mine\n');
    pick('Add Makefile');
    // the detection missed it (e.g. it appeared after the check)
    await buildForHardware(dir, makeDiagnostics(), makeChannel(), { spawn: makeSpawn(0), makefileExists: async () => false });
    expect(fs.readFileSync(makefile(), 'utf8')).toBe('mine\n');
  });

  it('with no effect source it says so and writes nothing', async () => {
    pick('Add Makefile');
    const spawn = makeSpawn(0);
    expect(await buildForHardware(dir, makeDiagnostics(), makeChannel(), { spawn })).toBe(false);
    expect(fs.existsSync(makefile())).toBe(false);
    expect(spawn).not.toHaveBeenCalled();
    expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(expect.stringMatching(/effect source/i));
  });

  it('dismissing the error writes nothing and builds nothing', async () => {
    fs.writeFileSync(path.join(dir, 'fx.cpp'), '// effect');
    pick(undefined);
    const spawn = makeSpawn(0);
    expect(await buildForHardware(dir, makeDiagnostics(), makeChannel(), { spawn })).toBe(false);
    expect(fs.readdirSync(dir)).toEqual(['fx.cpp']);
    expect(spawn).not.toHaveBeenCalled();
  });
});
