import type { IpcMessage } from '../../../emulator/ipc-client';

export interface ScopeFrame { in: number[]; out: number[]; step: number }

export const scopeFrames = (messages: readonly IpcMessage[]): ScopeFrame[] =>
  messages.filter((m) => m['type'] === 'scope').map((m) => m as unknown as ScopeFrame);

export const peak = (samples: readonly number[]): number => samples.reduce((max, s) => Math.max(max, Math.abs(s)), 0);
