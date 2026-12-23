import * as vscode from 'vscode';

// The extension's prompts and notifications, replaced on the `vscode.window`
// object. Tests and extension get the same `vscode` API object, because the
// compiled specs live inside the extension's own folder (Bet B4).
const NOTIFICATIONS = ['showInformationMessage', 'showWarningMessage', 'showErrorMessage'] as const;
const METHODS = ['showQuickPick', 'showOpenDialog', 'showSaveDialog', ...NOTIFICATIONS] as const;
type Method = (typeof METHODS)[number];

/** Gets the arguments of the call; what it returns is the user's answer (undefined = dismissed). */
export type Answer = (...args: unknown[]) => unknown;

export interface WindowStub {
  /** The arguments of every call to each method, oldest first. */
  readonly calls: Readonly<Record<Method, unknown[][]>>;
  /** The message text of every call to a notification method. */
  messages(method: (typeof NOTIFICATIONS)[number]): string[];
  restore(): void;
}

/** Until `restore()`, prompts and notifications are recorded and answered at once; unanswered ones are dismissed. */
export function stubWindow(answers: Partial<Record<Method, Answer>> = {}): WindowStub {
  const target = vscode.window as unknown as Record<Method, Answer>;
  const calls: Record<Method, unknown[][]> = {
    showQuickPick: [], showOpenDialog: [], showSaveDialog: [], showInformationMessage: [], showWarningMessage: [], showErrorMessage: [],
  };
  const originals = METHODS.map((method) => [method, target[method]] as const);
  for (const method of METHODS) {
    target[method] = async (...args) => {
      calls[method].push(args);
      return answers[method]?.(...args);
    };
  }
  return {
    calls,
    messages: (method) => calls[method].map(([message]) => String(message)),
    restore: () => { for (const [method, original] of originals) target[method] = original; },
  };
}
