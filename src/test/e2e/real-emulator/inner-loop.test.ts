import * as assert from 'assert';
import * as fs from 'fs';
import * as path from 'path';
import { build, projectDir, realEmulatorSuite, run, selectInput, stop, waitForMessage } from '../helpers/emulator';
import { peak, scopeFrames } from '../helpers/scope-analysis';
import * as vscode from 'vscode';

const BUDGET_MS = 30_000;

/** The output peak for a 0.5 sine with the pot fully up: 0.5 times the effect's kTrim. */
async function outputPeak(): Promise<number> {
  await vscode.commands.executeCommand('ds-ide.start');
  selectInput('sine');
  // The first frame can hold audio from before the input was selected.
  await waitForMessage('scope frame', (m) => m['type'] === 'scope');
  const frame = await waitForMessage('scope frame', (m) => m['type'] === 'scope');
  return peak(scopeFrames([frame])[0]!.out);
}

realEmulatorSuite('Inner loop on the real emulator (FR-TEST-6)', () => {
  const source = (): string => path.join(projectDir(), 'effect.cpp');
  let original: string;

  suiteSetup(async function () {
    if (process.platform !== 'darwin') this.skip();
    original = await fs.promises.readFile(source(), 'utf8');
  });

  suiteTeardown(async () => {
    if (original === undefined) return;
    await stop();
    await fs.promises.writeFile(source(), original);
  });

  test(`edit, build, run and IPC handshake take under ${BUDGET_MS / 1000} s`, async function () {
    this.timeout(2 * BUDGET_MS);
    assert.ok(Math.abs((await outputPeak()) - 0.5) < 0.01);
    await stop();

    const edited = original.replace('kTrim = 1.0f', 'kTrim = 0.5f');
    assert.notStrictEqual(edited, original, 'the line to edit was not found in effect.cpp');
    const start = Date.now();
    await fs.promises.writeFile(source(), edited);
    await build();
    await run();
    const elapsed = Date.now() - start;
    console.log(`      edit → build → run → handshake: ${(elapsed / 1000).toFixed(1)} s`);

    assert.ok(elapsed < BUDGET_MS, `took ${elapsed} ms`);
    const after = await outputPeak();
    assert.ok(Math.abs(after - 0.25) < 0.01, `the edit did not reach the running effect: peak ${after}`);
  });
});
