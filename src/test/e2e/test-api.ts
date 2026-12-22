import * as assert from 'assert';
import * as vscode from 'vscode';
import type { DsIdeTestApi } from '../../extension';

/** The extension's gated test API (FR-TEST-6); needs DS_IDE_E2E=1, set by .vscode-test.mjs. */
export async function getTestApi(): Promise<DsIdeTestApi> {
  const extension = vscode.extensions.getExtension<DsIdeTestApi | undefined>('daisy-ide.ds-ide');
  assert.ok(extension, 'extension "daisy-ide.ds-ide" was not found in the test host');
  const api = await extension.activate();
  assert.ok(api, 'activate() returned no test API: run the specs with npm run test:e2e');
  return api;
}
