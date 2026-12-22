import * as assert from 'assert';
import * as vscode from 'vscode';
import { inspectSetting, prepareHardwareProject, setSetting } from './helpers/hardware-project';
import { memoryRegionTable } from './helpers/memory-table';
import { stubSpawn, type SpawnStub } from './helpers/stub-spawn';
import { stubWindow, type WindowStub } from './helpers/stub-window';

// SDRAM in use is an error on the base board only, so this build output shows
// which variant a build actually used.
const USES_SDRAM = memoryRegionTable([['FLASH', '64 KB', '128 KB', '50.00%'], ['SDRAM', '1 MB', '64 MB', '1.56%']]);

suite('Hardware-variant prompt and persistence (FR-TEST-3)', () => {
  let undoProject: () => Promise<void>;
  let spawn: SpawnStub;
  let window: WindowStub | undefined;

  suiteSetup(async () => { undoProject = await prepareHardwareProject(); });
  suiteTeardown(() => undoProject());

  setup(async () => {
    spawn = stubSpawn({ make: USES_SDRAM });
    await setSetting('hardwareVariant', undefined);
  });

  teardown(() => {
    window?.restore();
    window = undefined;
    spawn.restore();
  });

  /** Runs one build, answering the variant prompt with the item of that variant (undefined = dismissed). */
  async function build(answer: string | undefined): Promise<{ prompts: number; usedBase: boolean }> {
    window?.restore();
    window = stubWindow({
      showQuickPick: (items) => (items as { variant?: string }[]).find((i) => i.variant === answer),
    });
    const ok = await vscode.commands.executeCommand('ds-ide.buildHardware');
    const errors = window.messages('showErrorMessage');
    assert.strictEqual(ok, true, `the hardware build failed: ${errors.join('; ')}`);
    return {
      prompts: window.calls.showQuickPick.length,
      usedBase: errors.some((m) => m.includes('SDRAM used')),
    };
  }

  function assertUnset(): void {
    const setting = inspectSetting('hardwareVariant');
    assert.deepStrictEqual(
      [setting?.globalValue, setting?.workspaceValue, setting?.workspaceFolderValue],
      [undefined, undefined, undefined],
      'ds-ide.hardwareVariant should not be set at any scope',
    );
  }

  test('the first build asks, saves the picked variant for the folder, and later builds use it', async () => {
    assertUnset();

    assert.deepStrictEqual(await build('65mb-sdram'), { prompts: 1, usedBase: false });
    const saved = inspectSetting('hardwareVariant');
    assert.strictEqual(saved?.workspaceFolderValue, '65mb-sdram');
    assert.strictEqual(saved?.globalValue, undefined, 'the variant belongs to the project, not to the user settings');

    assert.deepStrictEqual(await build('base'), { prompts: 0, usedBase: false });
    assert.strictEqual(spawn.callsTo('make').length, 2);
  });

  test('dismissing the prompt builds with base, saves nothing, and the next build asks again', async () => {
    assertUnset();

    assert.deepStrictEqual(await build(undefined), { prompts: 1, usedBase: true });
    assertUnset();

    assert.deepStrictEqual(await build(undefined), { prompts: 1, usedBase: true });
  });
});
