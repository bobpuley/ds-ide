import type { IpcMessage } from '../../../emulator/ipc-client';

// Measurements on the emulator's scope, scope_capture and spectrum messages.

export interface ScopeFrame { in: number[]; out: number[]; step: number }
export interface Capture { in: number[]; out: number[]; rate: number; trigger: number }
export interface Spectrum { in_fft: number[]; out_fft: number[]; binHz: number }

const ofType = <T>(type: string) => (messages: readonly IpcMessage[]): T[] =>
  messages.filter((m) => m['type'] === type).map((m) => m as unknown as T);

export const scopeFrames = ofType<ScopeFrame>('scope');
export const spectra = ofType<Spectrum>('spectrum');

export const peak = (samples: readonly number[]): number => samples.reduce((max, s) => Math.max(max, Math.abs(s)), 0);

/** Positions (in samples, interpolated) where the signal rises through zero. */
export function risingZeroCrossings(samples: readonly number[]): number[] {
  const crossings: number[] = [];
  for (let i = 1; i < samples.length; i++) {
    const before = samples[i - 1]!;
    const after = samples[i]!;
    if (before < 0 && after >= 0) crossings.push(i - 1 + before / (before - after));
  }
  return crossings;
}

/** Frequency of a periodic signal, averaged over all its whole cycles. */
export function frequencyOf(samples: readonly number[], sampleRate: number): number {
  const crossings = risingZeroCrossings(samples);
  if (crossings.length < 2) throw new Error('fewer than two cycles to measure');
  return ((crossings.length - 1) * sampleRate) / (crossings.at(-1)! - crossings[0]!);
}

/** The frequency of the highest spectrum bin. */
export const spectrumPeakHz = ({ in_fft, binHz }: Spectrum): number => in_fft.indexOf(Math.max(...in_fft)) * binHz;

/** Lengths of the runs of equal samples, without the first and last one (cut by the window). */
export function innerRuns(samples: readonly number[]): { value: number; length: number }[] {
  const runs: { value: number; length: number }[] = [];
  for (const value of samples) {
    const last = runs.at(-1);
    if (last?.value === value) last.length++;
    else runs.push({ value, length: 1 });
  }
  return runs.slice(1, -1);
}
