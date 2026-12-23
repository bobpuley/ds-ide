import * as fs from 'fs';
import * as vscode from 'vscode';
import { waitForMessage } from './emulator';
import { stubWindow } from './stub-window';
import { postToExtension } from './webview-tap';

// The Scope panel's Record and Replay buttons, with the file dialogs answered.

export async function startRecording(file: string): Promise<void> {
  const window = stubWindow({ showSaveDialog: () => vscode.Uri.file(file) });
  try {
    postToExtension({ command: 'recordStart' });
    await settled();
  } finally {
    window.restore();
  }
}

export async function stopRecording(): Promise<void> {
  const stopped = waitForMessage('record_stopped event', (m) => m['kind'] === 'record_stopped');
  postToExtension({ command: 'recordStop' });
  await stopped;
}

export async function startReplay(file: string): Promise<void> {
  const window = stubWindow({ showOpenDialog: () => [vscode.Uri.file(file)] });
  try {
    postToExtension({ command: 'replayStart' });
    await settled();
  } finally {
    window.restore();
  }
}

export const isReplayDone = (m: { type?: unknown }): boolean => m.type === 'replayDone';

/** The left input channel of a .dsrec v2 file (format: emulator/runtime/session_recorder.h). */
export async function readRecordedInput(file: string): Promise<Float32Array> {
  const data = await fs.promises.readFile(file);
  if (data.toString('latin1', 0, 5) !== 'DSREC' || data[6] !== 2) throw new Error('not a .dsrec v2 file');
  const samples: number[] = [];
  let at = 16;
  for (;;) {
    const type = data.readUInt8(at++);
    if (type === 0xff) return Float32Array.from(samples);
    if (type === 0x02) at += 5; // pot
    else if (type === 0x03) at += 2; // button
    else if (type === 0x01) {
      const frames = data.readUInt32LE(at);
      at += 4;
      for (let i = 0; i < frames; i++) samples.push(data.readFloatLE(at + i * 8));
      at += frames * 8;
    } else throw new Error(`unknown record type ${type} at byte ${at - 1}`);
  }
}

// The panel's handlers continue after the dialog's promise; let them.
const settled = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
