import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from '@vscode/test-cli';

// One test profile per configuration, spelled out: the hardware specs put stand-in
// managed libraries into its global storage, so they need its path.
const profileDir = (name) => path.join(path.dirname(fileURLToPath(import.meta.url)), '.vscode-test', name);

// `vscode-test` runs every configuration, each in its own VS Code; one alone with
// `npm run test:e2e -- --label <label>`.
const config = ({ label, files, fixture, profile, timeout }) => ({
  label,
  files,
  workspaceFolder: `src/test/e2e/fixtures/${fixture}`,
  launchArgs: [`--user-data-dir=${profileDir(profile)}`],
  // DS_IDE_E2E=1 makes activate() return the test API (FR-TEST-6).
  env: { DS_IDE_E2E: '1', DS_IDE_E2E_USER_DATA_DIR: profileDir(profile) },
  mocha: { timeout },
});

export default defineConfig([
  config({
    label: 'stubbed',
    files: 'out/test/e2e/*.test.js',
    fixture: 'basic-effect-project',
    profile: 'user-data',
    timeout: 30000,
  }),
  // Builds and runs the real emulator (FR-TEST-6); macOS only, skipped elsewhere.
  config({
    label: 'real-emulator',
    files: 'out/test/e2e/real-emulator/*.test.js',
    fixture: 'real-emulator-project',
    profile: 'user-data-emu',
    timeout: 60000,
  }),
]);
