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

// The panel's handlers continue after the dialog's promise; let them.
const settled = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
