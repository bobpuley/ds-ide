import * as assert from 'assert';
import * as vscode from 'vscode';
import { prepareHardwareProject, setSetting } from './helpers/hardware-project';
import { memoryRegionTable, type RegionRow } from './helpers/memory-table';
import { stubSpawn } from './helpers/stub-spawn';
import { stubWindow } from './helpers/stub-window';

const FLASH_LOW: RegionRow = ['FLASH', '64 KB', '128 KB', '50.00%'];
const SRAM_LOW: RegionRow = ['SRAM', '51200 B', '512 KB', '9.77%'];
const SDRAM_UNUSED: RegionRow = ['SDRAM', '0 GB', '64 MB', '0.00%'];
const SDRAM_USED: RegionRow = ['SDRAM', '1 MB', '64 MB', '1.56%'];

suite('Hardware memory-budget alerting (FR-TEST-4)', () => {
  let undoProject: () => Promise<void>;

  suiteSetup(async () => { undoProject = await prepareHardwareProject(); });
  suiteTeardown(() => undoProject());

  /** Builds with `make` printing that memory table; returns the warnings and errors shown. */
  async function build(variant: 'base' | '65mb-sdram', rows: RegionRow[]): Promise<{ warnings: string[]; errors: string[] }> {
    await setSetting('hardwareVariant', variant);
    const spawn = stubSpawn({ make: memoryRegionTable(rows) });
    const window = stubWindow();
    try {
      await vscode.commands.executeCommand('ds-ide.buildHardware');
      assert.strictEqual(spawn.callsTo('make').length, 1, `expected one make invocation, got: ${JSON.stringify(spawn.calls)}`);
      return { warnings: window.messages('showWarningMessage'), errors: window.messages('showErrorMessage') };
    } finally {
      window.restore();
      spawn.restore();
    }
  }

  // 75 % is the threshold itself: "at or above" has to include it.
  for (const [used, percent] of [['384 KB', '75.00%'], ['448 KB', '87.50%']] as const) {
    test(`a region at ${percent} gives one near-limit warning naming only that region`, async () => {
      const { warnings, errors } = await build('base', [FLASH_LOW, ['SRAM', used, '512 KB', percent], SDRAM_UNUSED]);
      assert.strictEqual(warnings.length, 1, `expected one warning, got: ${JSON.stringify(warnings)}`);
      assert.match(warnings[0]!, /memory usage near limit/);
      assert.ok(warnings[0]!.includes(`SRAM (${percent})`), warnings[0]);
      assert.doesNotMatch(warnings[0]!, /FLASH|SDRAM/);
      assert.deepStrictEqual(errors, []);
    });
  }

  test('SDRAM in use on the base board gives the SDRAM error', async () => {
    const { warnings, errors } = await build('base', [FLASH_LOW, SRAM_LOW, SDRAM_USED]);
    assert.strictEqual(errors.length, 1, `expected one error, got: ${JSON.stringify(errors)}`);
    assert.match(errors[0]!, /SDRAM used \(1048576 bytes\).*no physical SDRAM chip/);
    assert.deepStrictEqual(warnings, []);
  });

  test('SDRAM in use on the 65 MB board gives no error', async () => {
    assert.deepStrictEqual(await build('65mb-sdram', [FLASH_LOW, SRAM_LOW, SDRAM_USED]), { warnings: [], errors: [] });
  });

  test('every region well below its limit gives neither', async () => {
    assert.deepStrictEqual(await build('base', [FLASH_LOW, SRAM_LOW, SDRAM_UNUSED]), { warnings: [], errors: [] });
  });
});
