import * as assert from 'assert';
import * as vscode from 'vscode';

// Lets a spec act as the Scope panel's webview: the extension keeps the generator
// and input choices in response to its messages, not to IPC.

type Listener = (message: unknown) => unknown;
let scopeListener: Listener | undefined;
let installed = false;

/** Call before the first deploy, which opens the panel. */
export function captureScopePanel(): void {
  if (installed) return;
  installed = true;
  const window = vscode.window as { createWebviewPanel: typeof vscode.window.createWebviewPanel };
  const original = window.createWebviewPanel;
  window.createWebviewPanel = (viewType, ...rest) => {
    const panel = original.call(vscode.window, viewType, ...rest);
    if (viewType !== 'daisy-scope') return panel;
    const subscribe = panel.webview.onDidReceiveMessage;
    Object.defineProperty(panel.webview, 'onDidReceiveMessage', {
      configurable: true,
      value: (listener: Listener, ...others: [unknown?, vscode.Disposable[]?]) => {
        scopeListener = listener;
        return subscribe(listener, ...others);
      },
    });
    return panel;
  };
}

/** Delivers `message` to the extension as if the Scope panel's page had posted it. */
export function postToExtension(message: { command: string } & Record<string, unknown>): void {
  assert.ok(scopeListener, 'the Scope panel has not been opened');
  scopeListener(message);
}
