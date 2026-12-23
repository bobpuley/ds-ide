import * as assert from 'assert';
import * as cp from 'child_process';
import * as path from 'path';
import * as vscode from 'vscode';
import type { DsIdeTestApi } from '../../../extension';
import type { IpcMessage } from '../../../emulator/ipc-client';
import { GENERATOR_DEFAULTS, type GeneratorId, type GeneratorParams } from '../../../webview/scope/scope-generators';
import { getTestApi } from '../test-api';
import { tapWebviews, postToExtension } from './webview-tap';

// The real effect_emu, built from the real-emulator fixture and driven through the
// extension's own commands. All spec files share one process: the first suite
// builds and starts it, the rest reuse it.

const BUILD_TIMEOUT_MS = 5 * 60_000;
export const POT = 'pot0';
export const NAN_BUTTON = 'btn28';
/** Program Change numbers the fixture effect acts on. */
export const PROGRAM = { rate48k: 1, rate96k: 2, writeSdFile: 3, boostOn: 4, boostOff: 5, rate8k: 6, rate192k: 7 } as const;
/** Output gain while the boost is on. */
export const BOOST = 3;

let api: DsIdeTestApi;
let child: cp.ChildProcess | undefined;
let stdout = '';

// Patched on the module object that `require` returns, as in stub-spawn.ts: the
// extension reads `cp.spawn` at call time. Every process still starts for real.
const childProcess = require('child_process') as { spawn: (...args: unknown[]) => cp.ChildProcess };
const realSpawn = childProcess.spawn;
childProcess.spawn = (...args) => {
  const proc = realSpawn(...args);
  if (path.basename(String(args[0])) === 'effect_emu') {
    child = proc;
    stdout = '';
    proc.stdout?.on('data', (chunk: Buffer) => { stdout += chunk.toString('utf8'); });
    proc.once('exit', () => { if (child === proc) child = undefined; });
  }
  return proc;
};

/** Everything the running emulator has printed (PrintLine and Logger). */
export const emulatorOutput = (): string => stdout;

export const projectDir = (): string => {
  const dir = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
  assert.ok(dir, 'expected the real-emulator fixture to be the workspace folder');
  return dir;
};

export const send = (msg: IpcMessage): void => api.send(msg);
export const setControl = (id: string, value: number): void => send({ type: 'controlValue', id, value });
export const sendMidi = (status: number, data1 = 0, data2 = 0): void => send({ type: 'midiEvent', status, data1, data2 });
export const programChange = (program: number): void => sendMidi(0xc0, program);

/** Collects messages from now on until `done` says so; fails after `timeoutMs`. */
export function collectUntil(
  what: string,
  done: (msg: IpcMessage, all: readonly IpcMessage[]) => boolean,
  timeoutMs = 10_000,
): Promise<IpcMessage[]> {
  return new Promise((resolve, reject) => {
    const all: IpcMessage[] = [];
    const finish = (settle: () => void): void => {
      clearTimeout(timer);
      subscription.dispose();
      settle();
    };
    const timer = setTimeout(() => {
      const types = [...new Set(all.map((m) => String(m['kind'] ?? m['type'])))].join(', ');
      finish(() => reject(new Error(`no ${what} within ${timeoutMs} ms (got: ${types || 'nothing'})`)));
    }, timeoutMs);
    const subscription = api.onMessage((msg) => {
      all.push(msg);
      if (done(msg, all)) finish(() => resolve(all));
    });
  });
}

/** The next message that matches. */
export async function waitForMessage(what: string, matches: (msg: IpcMessage) => boolean, timeoutMs?: number): Promise<IpcMessage> {
  return (await collectUntil(what, matches, timeoutMs)).at(-1)!;
}

/** Every message received during `ms`. */
export async function collectFor(ms: number): Promise<IpcMessage[]> {
  const all: IpcMessage[] = [];
  const subscription = api.onMessage((msg) => all.push(msg));
  await sleep(ms);
  subscription.dispose();
  return all;
}

export const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

export async function waitUntil(what: string, condition: () => boolean, timeoutMs = 10_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error(`${what}: not within ${timeoutMs} ms`);
    await sleep(20);
  }
}

export async function build(): Promise<void> {
  assert.strictEqual(await vscode.commands.executeCommand('ds-ide.build'), true, 'ds-ide.build failed (see the build output above)');
}

/** Runs the effect; resolves once the emulator has answered over IPC. */
export async function run(): Promise<void> {
  const handshake = waitForMessage('status message from the new emulator', (m) => m['type'] === 'status', BUILD_TIMEOUT_MS);
  handshake.catch(() => { /* reported by the await below, or by the assert before it */ });
  assert.strictEqual(await vscode.commands.executeCommand('ds-ide.runEffect'), true, 'ds-ide.runEffect did not start');
  await handshake;
}

export async function stop(): Promise<void> {
  const running = child;
  if (!running) return;
  await vscode.commands.executeCommand('ds-ide.stopEffect');
  await waitUntil('the emulator exits', () => running.exitCode !== null || running.signalCode !== null);
  await waitUntil('the run session ends', () => vscode.debug.activeDebugSession === undefined);
}

export async function redeploy(): Promise<void> {
  await stop();
  await run();
  await vscode.commands.executeCommand('ds-ide.start');
}

/** Selects an input in the Scope panel, as its Input menu does. */
export function selectInput(input: GeneratorId, params?: Partial<GeneratorParams>): void {
  if (input === 'sine') {
    const { freq = 440, amp = 0.5 } = params ?? {};
    postToExtension({ command: 'sine', freq, amplitude: amp });
  } else if (params) {
    postToExtension({ command: 'generator', kind: input, params: { ...GENERATOR_DEFAULTS, ...params } });
  }
  postToExtension({ command: 'audioSource', input, sampleRate: 48000, bufferSize: 256, wavLoop: true });
}

/** Audio running, input a 440 Hz sine at 0.5, pot fully up, button released, no boost, 48 kHz. */
async function resetState(): Promise<void> {
  await vscode.commands.executeCommand('ds-ide.start');
  selectInput('sine');
  setControl(POT, 1);
  setControl(NAN_BUTTON, 0);
  programChange(PROGRAM.boostOff);
  programChange(PROGRAM.rate48k);
  await waitForMessage('audio', (m) => m['type'] === 'scope');
}

let built = false;

/** A suite against the running emulator. macOS only: skipped with a message elsewhere. */
export function realEmulatorSuite(title: string, body: () => void): void {
  suite(title, () => {
    suiteSetup(async function () {
      if (process.platform !== 'darwin') {
        console.log(`    skipped: the real-emulator specs run on macOS only (this is ${process.platform})`);
        this.skip();
      }
      this.timeout(BUILD_TIMEOUT_MS);
      api = await getTestApi();
      tapWebviews();
      if (!built) {
        await build();
        built = true;
      }
      if (!child) await run();
      await resetState();
    });
    body();
  });
}

// Outside any suite(), so Mocha runs it once, after every spec file.
suiteTeardown(() => stop());
