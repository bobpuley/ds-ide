import * as assert from 'assert';
import * as vscode from 'vscode';
import { prepareHardwareProject, setSetting } from './helpers/hardware-project';
import { stubSpawn, type SpawnStub } from './helpers/stub-spawn';
import { stubWindow, type WindowStub } from './helpers/stub-window';

// The process-spawn boundary is stubbed, which keeps these specs free of any real
// arm-none-eabi toolchain or cmake invocation (FR-TEST-2).
suite('Build command dispatch (stubbed process-spawn boundary)', () => {
  let undoProject: () => Promise<void>;
  let spawn: SpawnStub;
  let window: WindowStub;

  suiteSetup(async () => {
    undoProject = await prepareHardwareProject();
    // Set, so buildForHardware's first-build variant prompt is skipped
    // (hardware-variant.test.ts covers the prompt itself).
    await setSetting('hardwareVariant', 'base');
  });

  suiteTeardown(() => undoProject());

  setup(() => {
    spawn = stubSpawn();
    window = stubWindow();
  });

  teardown(() => {
    window.restore();
    spawn.restore();
  });

  test('"Daisy IDE: Build for Emulator" reaches the process-spawn boundary via cmake', async () => {
    const result = await vscode.commands.executeCommand('ds-ide.build');
    assert.strictEqual(result, true, 'buildForEmulator should report success with a stubbed spawn');
    assert.ok(spawn.callsTo('cmake').length > 0, `expected a cmake invocation, got: ${JSON.stringify(spawn.calls)}`);
  });

  test('"Daisy IDE: Build for Hardware" reaches the process-spawn boundary via make', async () => {
    const result = await vscode.commands.executeCommand('ds-ide.buildHardware');
    assert.strictEqual(result, true, `the hardware build failed: ${window.messages('showErrorMessage').join('; ')}`);
    assert.strictEqual(spawn.callsTo('make').length, 1, `expected one make invocation, got: ${JSON.stringify(spawn.calls)}`);
  });
});
