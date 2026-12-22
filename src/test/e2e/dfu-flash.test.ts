import * as assert from 'assert';
import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { fakeToolchainDir, fixtureDir } from './helpers/hardware-project';
import { stubSpawn, type SpawnStub } from './helpers/stub-spawn';
import { stubWindow, type WindowStub } from './helpers/stub-window';

// Only the dispatch: flashing a real board stays in the manual checklist.
suite('DFU flash dispatch (FR-TEST-5)', () => {
  // On Windows the fake tools are on PATH already (see stub-spawn.ts).
  const pathBefore = process.env['PATH'];
  let buildDir: string;
  let binPath: string;
  let createdBuildDir = false;
  let spawn: SpawnStub;
  let window: WindowStub | undefined;

  suiteSetup(async () => {
    if (process.platform !== 'win32') {
      process.env['PATH'] = [fakeToolchainDir(), pathBefore].filter(Boolean).join(path.delimiter);
    }
    buildDir = path.join(fixtureDir(), 'build');
    binPath = path.join(buildDir, 'e2e-effect.bin');
    createdBuildDir = (await fs.promises.mkdir(buildDir, { recursive: true })) !== undefined;
    await fs.promises.writeFile(binPath, 'not a real firmware image');
  });

  suiteTeardown(async () => {
    if (process.platform !== 'win32') {
      if (pathBefore === undefined) delete process.env['PATH'];
      else process.env['PATH'] = pathBefore;
    }
    await fs.promises.rm(binPath, { force: true });
    if (createdBuildDir) await fs.promises.rmdir(buildDir);
  });

  setup(() => { spawn = stubSpawn(); });

  teardown(() => {
    window?.restore();
    window = undefined;
    spawn.restore();
  });

  /** Runs the flash command, clicking `button` in the bootloader prompt. */
  async function flash(button: 'Flash' | 'Cancel'): Promise<WindowStub> {
    window = stubWindow({ showInformationMessage: (_message, ...buttons) => buttons.find((b) => b === button) });
    await vscode.commands.executeCommand('ds-ide.flash');
    assert.deepStrictEqual(window.messages('showErrorMessage'), []);
    assert.match(window.messages('showInformationMessage')[0] ?? '', /bootloader mode/);
    return window;
  }

  test('"Flash" runs dfu-util once, writing the built .bin to internal flash', async () => {
    const shown = await flash('Flash');
    assert.strictEqual(spawn.calls.length, 1, `expected one spawn, got: ${JSON.stringify(spawn.calls)}`);
    const { command, args } = spawn.calls[0]!;
    const exe = process.platform === 'win32' ? 'dfu-util.exe' : 'dfu-util';
    assert.strictEqual(command, path.join(fakeToolchainDir(), exe), 'the fake dfu-util on PATH should be the one found');
    assert.strictEqual(args[args.indexOf('-s') + 1], '0x08000000:leave');
    assert.strictEqual(args[args.indexOf('-D') + 1], binPath);
    assert.match(shown.messages('showInformationMessage')[1] ?? '', /flash succeeded/);
  });

  test('"Cancel" in the bootloader prompt runs nothing', async () => {
    const shown = await flash('Cancel');
    assert.deepStrictEqual(spawn.calls, []);
    assert.strictEqual(shown.calls.showInformationMessage.length, 1);
  });
});
