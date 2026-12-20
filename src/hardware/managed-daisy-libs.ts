import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import {
  defaultInstallDeps,
  findInstalledToolchain,
  installManagedToolchain,
  ManagedToolchainError,
  type InstallDeps,
} from '../toolchain/managed-toolchain';
import { parseManifest, type ToolchainManifest } from '../toolchain/manifest';
import type { CancelToken } from '../toolchain/download';
import {
  formatBytes, progressFraction, progressMessage, vscodeToolchainUi, type ToolchainUi,
} from '../toolchain/managed-toolchain-ui';

// FR-HW-7/FR-HW-10: the libDaisy v9.0.0 + DaisySP copy Build for Hardware uses when
// ds-ide.libDaisyPath is empty. The pinned bundle (resources/daisy-libs.json,
// docs/toolchain-mirror.md) goes through the managed-toolchain installer —
// download, SHA-256 check, extraction, required files, all inside a temporary
// directory — and both libraries are built there, with the toolchain Build for
// Hardware uses, before the install is renamed into place and marked complete:
//
//   <storage>/<n>/daisy-libs/libDaisy/build/libdaisy.a
//   <storage>/<n>/daisy-libs/DaisySP/build/libdaisysp.a
//
// so a cancelled, failed or offline attempt leaves nothing that could be used.

export const DAISY_LIBS_MANIFEST_RELATIVE_PATH = path.join('resources', 'daisy-libs.json');
const COMPONENT = 'daisy-libs';

const LIBRARIES = [
  { name: 'libDaisy', archive: 'libdaisy.a' },
  { name: 'DaisySP', archive: 'libdaisysp.a' },
] as const;

export interface DaisyLibsPaths {
  libDaisyDir: string;
  daisySpDir: string;
}

/** Runs `make` in `cwd` with the hardware toolchain; rejects when it fails or is cancelled. */
export type RunMake = (cwd: string, token?: CancelToken) => Promise<void>;

const exists = async (p: string): Promise<boolean> => { try { await fs.promises.access(p); return true; } catch { return false; } };

const pathsIn = (root: string): DaisyLibsPaths => ({
  libDaisyDir: path.join(root, 'libDaisy'),
  daisySpDir: path.join(root, 'DaisySP'),
});

async function librariesBuilt(root: string): Promise<string[]> {
  const missing: string[] = [];
  for (const lib of LIBRARIES) {
    if (!await exists(path.join(root, lib.name, 'build', lib.archive))) missing.push(`${lib.name}/build/${lib.archive}`);
  }
  return missing;
}

export async function loadDaisyLibsManifest(extensionPath: string): Promise<ToolchainManifest> {
  return parseManifest(await fs.promises.readFile(path.join(extensionPath, DAISY_LIBS_MANIFEST_RELATIVE_PATH), 'utf8'));
}

/** The complete install for this manifest (marker, required files and both built libraries), if any. Never throws. */
export async function findDaisyLibs(storageDir: string, manifest: ToolchainManifest): Promise<DaisyLibsPaths | undefined> {
  const installed = await findInstalledToolchain(storageDir, manifest);
  if (!installed) return undefined;
  const root = path.join(installed.dir, COMPONENT);
  return (await librariesBuilt(root)).length === 0 ? pathsIn(root) : undefined;
}

export interface InstallDaisyLibsOptions {
  storageDir: string;
  manifest: ToolchainManifest;
  runMake: RunMake;
  /** `percent` is the overall 0–100. */
  onProgress?: (message: string, percent: number) => void;
  token?: CancelToken;
}

// Share of the progress bar: the download and unpacking, then each library build.
const FETCH_SHARE = 30;
const BUILD_AT: Record<(typeof LIBRARIES)[number]['name'], number> = { libDaisy: 35, DaisySP: 85 };

/** Downloads, verifies, extracts and builds the bundle. Resolves immediately when it is already installed. */
export async function installDaisyLibs(
  opts: InstallDaisyLibsOptions,
  deps: InstallDeps = defaultInstallDeps(),
): Promise<DaisyLibsPaths> {
  const { storageDir, manifest, runMake, token } = opts;
  const report = opts.onProgress ?? ((): void => undefined);
  const existing = await findDaisyLibs(storageDir, manifest);
  if (existing) return existing;

  const installed = await installManagedToolchain({
    storageDir,
    manifest,
    token,
    onProgress: (e) => {
      if (e.phase !== 'finalize') report(progressMessage(e).replace(/ \(1\/1\)/, ''), progressFraction(e) * FETCH_SHARE);
    },
    beforeFinalize: async (stage, tok) => {
      const root = path.join(stage, COMPONENT);
      for (const lib of LIBRARIES) {
        report(`Building ${lib.name} (one time only, this can take a few minutes)…`, BUILD_AT[lib.name]);
        try {
          await runMake(path.join(root, lib.name), tok);
        } catch (err) {
          if (tok?.isCancellationRequested) throw new ManagedToolchainError('cancelled', 'libDaisy preparation cancelled');
          const detail = err instanceof Error ? err.message : String(err);
          throw new ManagedToolchainError('build-failed', `Building ${lib.name} failed`, { component: lib.name, detail });
        }
      }
      const missing = await librariesBuilt(root);
      if (missing.length) {
        throw new ManagedToolchainError('build-failed', 'The libraries were not built',
          { component: missing[0]!.split('/')[0], detail: `missing ${missing.join(', ')}` });
      }
    },
  }, deps);
  report('Ready', 100);
  return pathsIn(path.join(installed.dir, COMPONENT));
}

export type DaisyLibsFailureAction = 'retry' | 'settings';
export interface DaisyLibsFailure { message: string; actions: DaisyLibsFailureAction[] }

const OWN_COPY = 'or set ds-ide.libDaisyPath to your own built libDaisy checkout.';

/** The message for a failed or cancelled attempt: what went wrong and what to do next. */
export function describeDaisyLibsFailure(err: unknown, storageDir: string): DaisyLibsFailure {
  const actions: DaisyLibsFailureAction[] = ['retry', 'settings'];
  const what = 'libDaisy and DaisySP for the hardware build';
  if (!(err instanceof ManagedToolchainError)) {
    return { message: `Could not prepare ${what}: ${err instanceof Error ? err.message : String(err)}. Retry, ${OWN_COPY}`, actions };
  }
  let cause: string;
  switch (err.kind) {
    case 'offline':
      cause = `Could not reach github.com to download ${what}. Check your internet connection or proxy and retry,`;
      break;
    case 'http':
      cause = `The download of ${what} failed (${err.detail ?? 'no details'}). Retry later,`;
      break;
    case 'hash-mismatch':
      cause = `The downloaded libDaisy bundle does not match its pinned checksum, so it was discarded. Retry,`;
      break;
    case 'disk-full':
      cause = err.requiredBytes !== undefined && err.availableBytes !== undefined
        ? `Not enough free disk space for ${what}: about ${formatBytes(err.requiredBytes)} is needed and ` +
          `${formatBytes(err.availableBytes)} is available in ${storageDir}. Free some space and retry,`
        : `The disk filled up while preparing ${what}. Free some space in ${storageDir} and retry,`;
      break;
    case 'extract-failed':
    case 'incomplete':
      cause = `Could not unpack the libDaisy bundle (${err.detail ?? 'unknown error'}). Retry,`;
      break;
    case 'build-failed':
      cause = `Building ${err.component ?? 'libDaisy'} failed (${err.detail ?? 'see the output'}); ` +
        'the compiler output is in the Daisy Hardware output channel. Retry,';
      break;
    case 'cancelled':
      cause = `Preparing ${what} was cancelled; nothing was kept. Build for Hardware will start it again,`;
      break;
    default:
      cause = `Could not prepare ${what}: ${err.detail ?? err.message}. Retry,`;
  }
  return { message: `${cause} ${OWN_COPY}`, actions };
}

export interface DaisyLibsUi {
  withProgress: ToolchainUi['withProgress'];
  showFailure(message: string, actions: readonly DaisyLibsFailureAction[]): Promise<DaisyLibsFailureAction | undefined>;
  openLibDaisyPathSetting(): void;
}

export interface DaisyLibsServiceDeps {
  loadManifest?: (extensionPath: string) => Promise<ToolchainManifest>;
  installDeps?: InstallDeps;
}

/** Makes sure the managed libraries exist, with progress and recovery. One install at a time. */
export class DaisyLibsService {
  private inFlight: Promise<DaisyLibsPaths | undefined> | undefined;
  private readonly loadManifest: (extensionPath: string) => Promise<ToolchainManifest>;
  private readonly installDeps: InstallDeps | undefined;

  constructor(
    private readonly config: { storageDir: string; extensionPath: string },
    private readonly ui: DaisyLibsUi,
    deps: DaisyLibsServiceDeps = {},
  ) {
    this.loadManifest = deps.loadManifest ?? loadDaisyLibsManifest;
    this.installDeps = deps.installDeps;
  }

  /** The installed libraries, without fetching anything. */
  async installed(): Promise<DaisyLibsPaths | undefined> {
    try {
      return await findDaisyLibs(this.config.storageDir, await this.loadManifest(this.config.extensionPath));
    } catch { return undefined; }
  }

  /**
   * The library paths, installing them first if needed. `undefined` when the
   * user gave up (after the failure message) or cancelled.
   */
  ensure(runMake: RunMake): Promise<DaisyLibsPaths | undefined> {
    if (this.inFlight) return this.inFlight;
    const p = this.run(runMake).finally(() => { this.inFlight = undefined; });
    this.inFlight = p;
    return p;
  }

  private async run(runMake: RunMake): Promise<DaisyLibsPaths | undefined> {
    const manifest = await this.loadManifest(this.config.extensionPath);
    const ready = await findDaisyLibs(this.config.storageDir, manifest);
    if (ready) return ready;
    for (;;) {
      try {
        return await this.ui.withProgress('Daisy IDE: preparing libDaisy for hardware builds', (report, token) =>
          installDaisyLibs({ storageDir: this.config.storageDir, manifest, runMake, token, onProgress: report },
            this.installDeps));
      } catch (err) {
        const failure = describeDaisyLibsFailure(err, this.config.storageDir);
        const action = await this.ui.showFailure(failure.message, failure.actions);
        if (action === 'retry') continue;
        if (action === 'settings') this.ui.openLibDaisyPathSetting();
        return undefined;
      }
    }
  }
}

/** The real notification implementation: the toolchain installer's progress, plus the libDaisyPath setting. */
export function vscodeDaisyLibsUi(): DaisyLibsUi {
  const label: Record<DaisyLibsFailureAction, string> = { retry: 'Retry', settings: 'Set ds-ide.libDaisyPath…' };
  return {
    withProgress: vscodeToolchainUi().withProgress,
    async showFailure(message, actions) {
      const pick = await vscode.window.showErrorMessage(`ds-ide: ${message}`, ...actions.map((a) => label[a]));
      return actions.find((a) => label[a] === pick);
    },
    openLibDaisyPathSetting() {
      void vscode.commands.executeCommand('workbench.action.openSettings', 'ds-ide.libDaisyPath');
    },
  };
}
