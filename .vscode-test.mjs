import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from '@vscode/test-cli';

// The test profile (the default location, spelled out): the hardware specs put
// stand-in managed libraries into its global storage, so they need its path.
const userDataDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '.vscode-test', 'user-data');

export default defineConfig({
  files: 'out/test/e2e/**/*.test.js',
  workspaceFolder: 'src/test/e2e/fixtures/basic-effect-project',
  launchArgs: [`--user-data-dir=${userDataDir}`],
  env: { DS_IDE_E2E_USER_DATA_DIR: userDataDir },
  mocha: {
    timeout: 30000,
  },
});
