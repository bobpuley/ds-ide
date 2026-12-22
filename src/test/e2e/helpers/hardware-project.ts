import * as assert from 'assert';
import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { fakeWindowsToolsDir } from './stub-spawn';

/** The folder the e2e run opens (see .vscode-test.mjs). */
export function fixtureDir(): string {
  const dir = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
  assert.ok(dir, 'expected the e2e run to open src/test/e2e/fixtures/basic-effect-project as its workspace folder');
  return dir;
}

/** The folder with the stand-in tools: they only have to exist, since spawn is stubbed. */
export const fakeToolchainDir = (): string => fakeWindowsToolsDir ?? path.join(fixtureDir(), 'fake-toolchain');

const settings = (): vscode.WorkspaceConfiguration =>
  vscode.workspace.getConfiguration('ds-ide', vscode.Uri.file(fixtureDir()));

export const inspectSetting = (key: string) => settings().inspect<string>(key);

/** Sets `key` for the fixture project only; `undefined` clears it at every scope. */
export async function setSetting(key: string, value: string | undefined): Promise<void> {
  if (value === undefined) {
    await settings().update(key, undefined, vscode.ConfigurationTarget.Global);
    await settings().update(key, undefined, vscode.ConfigurationTarget.Workspace);
  }
  await settings().update(key, value, vscode.ConfigurationTarget.WorkspaceFolder);
}

async function saveSetting(key: string): Promise<() => Promise<void>> {
  const before = inspectSetting(key);
  return async () => {
    await settings().update(key, before?.globalValue, vscode.ConfigurationTarget.Global);
    await settings().update(key, before?.workspaceValue, vscode.ConfigurationTarget.Workspace);
    await settings().update(key, before?.workspaceFolderValue, vscode.ConfigurationTarget.WorkspaceFolder);
  };
}

interface LibsManifest {
  toolchainVersion: string;
  components: { name: string; version: string; sha256: string; requiredFiles: string[] }[];
}

// Build for Hardware first makes sure the managed libDaisy + DaisySP are installed
// (FR-HW-7). In a fresh test profile that is a real download, which a stubbed
// spawn then can't unpack. So a complete-looking install made of empty files is put
// where the extension looks for one; a real one, if present, is left alone.
async function seedManagedLibs(): Promise<() => Promise<void>> {
  const userDataDir = process.env['DS_IDE_E2E_USER_DATA_DIR'];
  assert.ok(userDataDir, 'DS_IDE_E2E_USER_DATA_DIR is not set: run the specs with npm run test:e2e');
  const extension = vscode.extensions.getExtension('daisy-ide.ds-ide');
  assert.ok(extension, 'extension "daisy-ide.ds-ide" was not found in the test host');

  const manifest = JSON.parse(
    await fs.promises.readFile(path.join(extension.extensionPath, 'resources', 'daisy-libs.json'), 'utf8'),
  ) as LibsManifest;
  const dir = path.join(userDataDir, 'User', 'globalStorage', extension.id.toLowerCase(), 'daisy-libs', manifest.toolchainVersion);
  const marker = path.join(dir, '.managed-toolchain.json');
  if (fs.existsSync(marker)) return async () => undefined;

  const files = manifest.components.flatMap((c) => c.requiredFiles.map((f) => path.join(c.name, f)));
  files.push(
    path.join('daisy-libs', 'libDaisy', 'build', 'libdaisy.a'),
    path.join('daisy-libs', 'DaisySP', 'build', 'libdaisysp.a'),
  );
  for (const file of files) {
    await fs.promises.mkdir(path.dirname(path.join(dir, file)), { recursive: true });
    await fs.promises.writeFile(path.join(dir, file), '');
  }
  await fs.promises.writeFile(marker, JSON.stringify({
    toolchainVersion: manifest.toolchainVersion,
    components: manifest.components.map(({ name, version, sha256 }) => ({ name, version, sha256 })),
  }));
  return () => fs.promises.rm(dir, { recursive: true, force: true });
}

/**
 * Makes the fixture ready for `ds-ide.buildHardware` with a stubbed spawn: the fake
 * arm toolchain, and managed libraries that look installed. The returned function
 * undoes it, and also restores `ds-ide.hardwareVariant`, which specs may change.
 */
export async function prepareHardwareProject(): Promise<() => Promise<void>> {
  const undo = [await saveSetting('armToolchainPath'), await saveSetting('hardwareVariant'), await seedManagedLibs()];
  await setSetting('armToolchainPath', fakeToolchainDir());
  return async () => { for (const step of undo) await step(); };
}
