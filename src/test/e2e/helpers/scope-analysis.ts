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

/** The frequency of the highest spectrum bin, optionally looking only at [fromHz, toHz). */
export function spectrumPeakHz({ in_fft, binHz }: Spectrum, fromHz = 0, toHz = Infinity): number {
  const inRange = in_fft.map((level, i) => (i * binHz >= fromHz && i * binHz < toHz ? level : -1));
  return inRange.indexOf(Math.max(...inRange)) * binHz;
}

/** Mean power per bin in dB, over all frames, in the octaves of bins 4-7, 8-15, ... 256-511. */
export function octaveLevels(frames: readonly Spectrum[]): number[] {
  const levels: number[] = [];
  for (let first = 4; first < 512; first *= 2) {
    const powers = frames.flatMap((f) => f.in_fft.slice(first, 2 * first).map((magnitude) => magnitude ** 2));
    levels.push(10 * Math.log10(powers.reduce((sum, p) => sum + p, 0) / powers.length));
  }
  return levels;
}

/**
 * Least-squares fit of a sum of sines of known frequencies and unknown phases: the
 * amplitude of each, and the largest difference between the signal and the fit.
 */
export function fitTones(samples: readonly number[], sampleRate: number, freqs: readonly number[]): { amps: number[]; maxError: number } {
  const basis = freqs.flatMap((hz) => [Math.sin, Math.cos].map((wave) => samples.map((_s, i) => wave((2 * Math.PI * hz * i) / sampleRate))));
  const dot = (a: readonly number[], b: readonly number[]): number => a.reduce((sum, v, i) => sum + v * b[i]!, 0);
  // Normal equations, solved by Gauss-Jordan elimination (positive definite: no pivoting).
  const rows = basis.map((b) => [...basis.map((other) => dot(b, other)), dot(b, samples)]);
  rows.forEach((pivotRow, p) => {
    const pivot = pivotRow[p]!;
    pivotRow.forEach((v, c) => { pivotRow[c] = v / pivot; });
    rows.forEach((row, r) => {
      const factor = row[p]!;
      if (r !== p) row.forEach((v, c) => { row[c] = v - factor * pivotRow[c]!; });
    });
  });
  const weights = rows.map((row) => row.at(-1)!);
  const errors = samples.map((s, i) => s - weights.reduce((sum, w, k) => sum + w * basis[k]![i]!, 0));
  return { amps: freqs.map((_hz, k) => Math.hypot(weights[2 * k]!, weights[2 * k + 1]!)), maxError: peak(errors) };
}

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
