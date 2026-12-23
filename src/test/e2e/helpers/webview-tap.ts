import * as assert from 'assert';
import * as vscode from 'vscode';

// Lets a spec act as the page inside a Daisy panel, and see what the extension sends
// to its pages. Needed where the behaviour under test is the extension's own answer
// to its page (remembered generators, the clock after a redeploy, the SD card list).

type PanelId = 'daisy-scope' | 'daisy-midi';
type Message = { command: string } & Record<string, unknown>;
type Listener = (message: unknown) => unknown;

const pageListeners = new Map<string, Listener>();
const postListeners = new Set<(message: Message) => void>();
let installed = false;

/** Call before the first deploy, which opens the panels. */
export function tapWebviews(): void {
  if (installed) return;
  installed = true;
  const window = vscode.window as { createWebviewPanel: typeof vscode.window.createWebviewPanel };
  const original = window.createWebviewPanel;
  window.createWebviewPanel = (viewType, ...rest) => {
    const panel = original.call(vscode.window, viewType, ...rest);
    tapPosts(panel.webview);
    const subscribe = panel.webview.onDidReceiveMessage;
    Object.defineProperty(panel.webview, 'onDidReceiveMessage', {
      configurable: true,
      value: (listener: Listener, ...others: [unknown?, vscode.Disposable[]?]) => {
        pageListeners.set(viewType, listener);
        return subscribe(listener, ...others);
      },
    });
    return panel;
  };
}

// VS Code uses one webview class for panels and sidebar views, so patching it once,
// through the first panel, also covers the Controls Editor (which has no hook of its
// own: its view provider was registered when the extension activated).
let postsTapped = false;
function tapPosts(webview: vscode.Webview): void {
  if (postsTapped) return;
  const prototype = Object.getPrototypeOf(webview) as { postMessage?: (message: Message) => Thenable<boolean> };
  const original = prototype.postMessage;
  assert.ok(original, 'webview.postMessage is no longer a class method: adapt webview-tap.ts to this VS Code version');
  prototype.postMessage = function (message) {
    for (const listener of postListeners) listener(message);
    return original.call(this, message);
  };
  postsTapped = true;
}

/** Delivers `message` to the extension as if the panel's page had posted it. */
export function postToExtension(message: Message, panel: PanelId = 'daisy-scope'): void {
  const listener = pageListeners.get(panel);
  assert.ok(listener, `the ${panel} panel has not been opened`);
  listener(message);
}

/** The next message the extension sends to any of its pages that matches. */
export function waitForPost(what: string, matches: (message: Message) => boolean, timeoutMs = 10_000): Promise<Message> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      postListeners.delete(listener);
      reject(new Error(`no ${what} within ${timeoutMs} ms`));
    }, timeoutMs);
    const listener = (message: Message): void => {
      if (!matches(message)) return;
      clearTimeout(timer);
      postListeners.delete(listener);
      resolve(message);
    };
    postListeners.add(listener);
  });
}
