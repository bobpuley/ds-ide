import * as cp from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { EventEmitter } from 'events';

// On Windows the tool lookup (where.exe, then known folders) needs executables that
// exist, and a machine without a toolchain would otherwise be offered the managed
// toolchain download (a modal prompt that would hang this headless run). So the
// tools are stood in for by empty .exe files in a temporary folder placed first on
// PATH; they are never run, because spawn is stubbed below. Done when this module
// loads, before the extension activates.
let windowsToolsDir: string | undefined;
if (process.platform === 'win32') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ds-ide-e2e-tools-'));
  for (const tool of ['cmake', 'clang++', 'ninja', 'make', 'arm-none-eabi-gcc', 'dfu-util']) {
    fs.writeFileSync(path.join(dir, `${tool}.exe`), '');
  }
  process.env['Path'] = `${dir};${process.env['Path'] ?? ''}`;
  windowsToolsDir = dir;
  // Outside any suite(), so Mocha runs it once, after every spec file.
  suiteTeardown(() => fs.rmSync(dir, { recursive: true, force: true }));
}

/** The temporary folder holding the fake .exe tools; undefined on macOS/Linux. */
export const fakeWindowsToolsDir = windowsToolsDir;

/** The program a stubbed spawn was asked to run: its file name without folder or `.exe`. */
export const programOf = (command: string): string => path.basename(command).replace(/\.exe$/i, '');

export interface SpawnCall { command: string; args: string[] }

export interface SpawnStub {
  /** Every spawn since the stub was installed, oldest first. */
  readonly calls: SpawnCall[];
  /** The calls that ran `program` (e.g. `make`). */
  callsTo(program: string): SpawnCall[];
  restore(): void;
}

interface ActiveStub { calls: SpawnCall[]; stdout: Readonly<Record<string, string>> }
let active: ActiveStub | undefined;

function fakeChildProcess(stdout: string): cp.ChildProcess {
  const out = new EventEmitter();
  const proc = Object.assign(new EventEmitter(), { stdout: out, stderr: new EventEmitter(), kill: () => true });
  // Listeners are attached synchronously right after spawn() returns; defer
  // to the next macrotask so the output and 'close' come after they're in place.
  setImmediate(() => {
    if (stdout) out.emit('data', Buffer.from(stdout));
    proc.emit('close', 0);
  });
  return proc as unknown as cp.ChildProcess;
}

// `import * as cp` is a read-only namespace copy (esModuleInterop, on by default
// in TypeScript 7), so assigning to it throws; patch the real module object that
// `require` returns. The extension reads `cp.spawn` at call time, so it sees this.
// The patch stays for the whole run but only acts while a stub is active.
const childProcess = require('child_process') as { spawn: typeof cp.spawn };
const realSpawn = childProcess.spawn as (...args: unknown[]) => cp.ChildProcess;
childProcess.spawn = ((...spawnArgs: unknown[]) => {
  if (!active) return realSpawn(...spawnArgs);
  const command = String(spawnArgs[0]);
  const args = Array.isArray(spawnArgs[1]) ? spawnArgs[1].map(String) : [];
  active.calls.push({ command, args });
  return fakeChildProcess(active.stdout[programOf(command)] ?? '');
}) as typeof cp.spawn;

/**
 * Until `restore()`, no spawn starts a process: each one is recorded, prints
 * `stdout[program]` (nothing by default) and closes with exit code 0.
 */
export function stubSpawn(stdout: Readonly<Record<string, string>> = {}): SpawnStub {
  if (active) throw new Error('spawn is already stubbed; restore the previous stub first');
  const calls: SpawnCall[] = [];
  const mine: ActiveStub = { calls, stdout };
  active = mine;
  return {
    calls,
    callsTo: (program) => calls.filter((c) => programOf(c.command) === program),
    restore: () => { if (active === mine) active = undefined; },
  };
}
