import * as assert from 'assert';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';
import type { IpcMessage } from '../../../emulator/ipc-client';
import {
  BOOST, collectFor, collectUntil, NAN_BUTTON, POT, PROGRAM, programChange, realEmulatorSuite, redeploy, selectInput, send, setControl, sleep,
  waitForMessage, waitUntil,
} from '../helpers/emulator';
import {
  type Capture, fitTones, frequencyOf, innerRuns, octaveLevels, peak, risingZeroCrossings, scopeFrames, type Spectrum, spectra, spectrumPeakHz,
} from '../helpers/scope-analysis';
import { stubWindow } from '../helpers/stub-window';
import { postToExtension, waitForPost } from '../helpers/webview-tap';

const RATE = 48_000;
const SCOPE_RATE = RATE / 4; // the scope sends every 4th sample at 48 kHz

/** Audio in flight when a control or the input changes is gone after this. */
const SETTLE_MS = 300;

async function settledFrames(ms: number): Promise<IpcMessage[]> {
  await sleep(SETTLE_MS);
  return collectFor(ms);
}

/** One full-rate window of the input, starting shortly before a rise through half of `amp`. */
async function captureInput(amp: number): Promise<Capture> {
  await sleep(SETTLE_MS);
  const captured = waitForMessage('scope_capture', (m) => m['type'] === 'scope_capture');
  send({ type: 'scopeCapture', action: 'arm', source: 'in', edge: 'rise', level: amp / 2 });
  return (await captured) as unknown as Capture;
}

/** The cycles of a running sweep, and the indexes of the first cycle after each restart. */
async function sweepCycles(ms: number): Promise<{ cycles: { start: number; hz: number }[]; restarts: number[] }> {
  const crossings = risingZeroCrossings(scopeFrames(await settledFrames(ms)).flatMap((f) => f.in));
  const cycles = crossings.slice(1).map((end, i) => ({ start: crossings[i]!, hz: SCOPE_RATE / (end - crossings[i]!) }));
  const restarts = cycles.flatMap((c, i) => (i >= 1 && c.hz < 1000 && cycles[i - 1]!.hz > 1500 ? [i] : []));
  assert.ok(restarts.length >= 2, `expected at least two restarts in ${ms} ms, got ${restarts.length}`);
  return { cycles, restarts };
}

const near = (actual: number, expected: number, tolerance: number, what: string): void =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${what}: ${actual}, expected ${expected} ± ${tolerance}`);

/** 48 kHz mono 16-bit WAV holding one constant value. */
function constantWav(value: number, frames: number): Buffer {
  const wav = Buffer.alloc(44 + frames * 2);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + frames * 2, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); // PCM
  wav.writeUInt16LE(1, 22); // mono
  wav.writeUInt32LE(RATE, 24);
  wav.writeUInt32LE(RATE * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(frames * 2, 40);
  for (let i = 0; i < frames; i++) wav.writeInt16LE(Math.round(value * 32768), 44 + i * 2);
  return wav;
}

realEmulatorSuite('Signal path on the real emulator (FR-TEST-7, FR-TEST-10)', () => {
  teardown(() => {
    setControl(POT, 1);
    setControl(NAN_BUTTON, 0);
    programChange(PROGRAM.boostOff);
    selectInput('sine');
  });

  test('the pot scales the output', async () => {
    const outputPeak = async (pot: number): Promise<number> => {
      setControl(POT, pot);
      return peak(scopeFrames(await settledFrames(300)).flatMap((f) => f.out));
    };
    near(await outputPeak(1), 0.5, 0.01, 'peak with the pot at 1');
    near(await outputPeak(0.25), 0.125, 0.01, 'peak with the pot at 0.25');
    near(await outputPeak(0.75), 0.375, 0.01, 'peak with the pot at 0.75');
  });

  test('NaN in the output raises the nan event and the warning, and clears with its cause', async () => {
    const window = stubWindow();
    try {
      const nan = waitForMessage('nan event', (m) => m['type'] === 'event' && m['kind'] === 'nan');
      setControl(NAN_BUTTON, 1);
      await nan;
      await waitUntil('the NaN warning', () => window.messages('showWarningMessage').some((m) => /audio NAN detected/.test(m)));
      setControl(NAN_BUTTON, 0);
      await sleep(SETTLE_MS);
      const after = await collectFor(300);
      assert.ok(scopeFrames(after).length > 0, 'no scope frames after the NaN');
      assert.ok(!after.some((m) => m['kind'] === 'nan'), 'nan events went on after the button was released');
    } finally {
      window.restore();
    }
  });

  test('output above full scale raises the clip event and reaches the Scope panel, and stops with its cause', async () => {
    const event = waitForMessage('clip event', (m) => m['type'] === 'event' && m['kind'] === 'clip');
    const posted = waitForPost('clip event in the Scope panel', (m) => m.command === 'event' && m['kind'] === 'clip');
    // The samples the panel's meter reads: above full scale, not limited to it.
    const samples = waitForPost('samples above 1 in the Scope panel', (m) => m.command === 'scope' && peak(m['out'] as number[]) > 1);
    programChange(PROGRAM.boostOn);
    await Promise.all([event, posted, samples]);
    near(peak(scopeFrames(await settledFrames(300)).flatMap((f) => f.out)), 0.5 * BOOST, 0.02, 'output peak with the boost on');

    programChange(PROGRAM.boostOff);
    const after = await settledFrames(300);
    near(peak(scopeFrames(after).flatMap((f) => f.out)), 0.5, 0.01, 'output peak with the boost off');
    assert.ok(!after.some((m) => m['kind'] === 'clip'), 'clip events went on after the boost was switched off');
  });

  test('Sine is a clean sine of the set Freq and Amp', async () => {
    selectInput('sine', { freq: 997, amp: 0.6 });
    const { in: samples, rate } = await captureInput(0.6);
    const { amps, maxError } = fitTones(samples, rate, [997]);
    near(amps[0]!, 0.6, 1e-4, 'amplitude');
    assert.ok(maxError < 1e-4, `the signal differs from an ideal 997 Hz sine by up to ${maxError}`);
  });

  test('White noise is flat; Pink falls by 3 dB per octave', async () => {
    for (const { color, slope } of [{ color: 'white', slope: 0 }, { color: 'pink', slope: -3.01 }] as const) {
      selectInput('noise', { color, amp: 0.5 });
      const frames = spectra(await settledFrames(4000));
      assert.ok(frames.length >= 100, `only ${frames.length} spectrum frames to average`);
      const levels = octaveLevels(frames);
      levels.forEach((level, octave) => near(level - levels[0]!, slope * octave, 1.5, `${color}: dB from the lowest octave to octave ${octave}`));
    }
  });

  test('Two-tone is 60 Hz and 7 kHz at 4:1', async () => {
    selectInput('twotone', { amp: 0.5 });
    const { in: samples, rate } = await captureInput(0.5);
    const { amps: [low, high], maxError } = fitTones(samples, rate, [60, 7000]);
    near(low! / high!, 4, 0.01, 'amplitude ratio');
    assert.ok(maxError < 1e-4, `the signal differs from the two tones by up to ${maxError}`);
    const spectrum = (await waitForMessage('spectrum', (m) => m['type'] === 'spectrum')) as unknown as Spectrum;
    near(spectrumPeakHz(spectrum, 0, 1000), 60, spectrum.binHz, 'low peak (Hz)');
    near(spectrumPeakHz(spectrum, 1000), 7000, spectrum.binHz, 'high peak (Hz)');
  });

  test('Log sweep rises from From to To', async () => {
    selectInput('sweep', { from: 100, to: 2000, time: 1, amp: 0.5 });
    const { cycles, restarts } = await sweepCycles(3500);
    // The last cycle of a sweep can be cut short by the restart.
    const sweep = cycles.slice(restarts[0], restarts[1]! - 1);
    near(sweep[0]!.hz, 100, 15, 'first cycle (Hz)');
    near(sweep.at(-1)!.hz, 2000, 60, 'last cycle (Hz)');
    for (let i = 1; i < sweep.length; i++) {
      assert.ok(sweep[i]!.hz > sweep[i - 1]!.hz * 0.99, `the frequency falls from ${sweep[i - 1]!.hz} to ${sweep[i]!.hz} Hz`);
    }
    // Logarithmic: half way through the time, half way through the octaves.
    const middle = sweep.find((c) => c.start >= sweep[0]!.start + SCOPE_RATE / 2)!;
    near(middle.hz, Math.sqrt(100 * 2000), 25, 'frequency half way (Hz)');
  });

  test('Impulse is one sample of Amp every Period', async () => {
    selectInput('impulse', { amp: 0.8, period: 10 });
    const { in: samples, rate } = await captureInput(0.8);
    assert.strictEqual(rate, RATE);
    const hits = samples.flatMap((s, i) => (s === 0 ? [] : [i]));
    assert.ok(hits.length >= 2, `expected several impulses in the window, got ${hits.length}`);
    for (const i of hits) near(samples[i]!, 0.8, 1e-5, 'impulse height');
    for (let i = 1; i < hits.length; i++) assert.strictEqual(hits[i]! - hits[i - 1]!, 480, 'samples between impulses (10 ms)');
  });

  test('Step alternates between 0 and Amp, each for one Period', async () => {
    selectInput('step', { amp: 0.6, period: 10 });
    const runs = innerRuns((await captureInput(0.6)).in);
    assert.ok(runs.length >= 2, `expected both levels in the window, got ${JSON.stringify(runs)}`);
    for (const { value, length } of runs) {
      assert.strictEqual(length, 480, 'samples per level (10 ms)');
      near(value, value === 0 ? 0 : 0.6, 1e-5, 'level');
    }
  });

  test('Silence is exactly zero, in and out', async () => {
    selectInput('silence', {});
    const frames = scopeFrames(await settledFrames(500));
    assert.ok(frames.length > 0, 'no scope frames');
    for (const f of frames) assert.ok([...f.in, ...f.out].every((s) => s === 0), 'a sample is not zero');
  });

  test('a sweep restarts at its start frequency', async () => {
    selectInput('sweep', { from: 100, to: 2000, time: 0.5, amp: 0.5 });
    const { cycles, restarts: indexes } = await sweepCycles(2000);
    const restarts = indexes.map((i) => cycles[i]!);
    // That cycle can include the rest of the one the restart cut short (at most 0.5 ms).
    for (const r of restarts) near(r.hz, 100, 15, 'first cycle after a restart (Hz)');
    near((restarts[1]!.start - restarts[0]!.start) / SCOPE_RATE, 0.5, 0.02, 'time between restarts (s)');
  });

  test('generator parameters survive External input and a redeploy', async function () {
    this.timeout(120_000);
    const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'ds-ide-e2e-wav-'));
    const wavPath = path.join(dir, 'constant.wav');
    await fs.promises.writeFile(wavPath, constantWav(0.125, RATE));
    const expectStep = async (when: string): Promise<void> => {
      const runs = innerRuns((await captureInput(0.3)).in);
      assert.ok(runs.length > 0, `${when}: no complete level in the window`);
      for (const { value, length } of runs) {
        assert.strictEqual(length, 576, `${when}: samples per level (12 ms)`);
        near(value, value === 0 ? 0 : 0.3, 1e-5, `${when}: level`);
      }
    };
    const expectWav = async (when: string): Promise<void> => {
      const samples = scopeFrames(await settledFrames(300)).flatMap((f) => f.in);
      assert.ok(samples.length > 0 && samples.every((s) => s === 0.125), `${when}: the input is not the WAV file`);
    };
    const window = stubWindow({ showOpenDialog: () => [vscode.Uri.file(wavPath)] });
    try {
      selectInput('step', { amp: 0.3, period: 12 });
      await expectStep('selected');

      postToExtension({ command: 'pickWav' });
      await expectWav('external');
      await redeploy();
      await expectWav('external, after a redeploy');

      selectInput('step');
      await expectStep('back from external');
      await redeploy();
      await expectStep('after a redeploy');
    } finally {
      window.restore();
      selectInput('sine');
      await fs.promises.rm(dir, { recursive: true, force: true });
    }
  });

  test('scope and spectrum follow the generator', async () => {
    const measure = async (freq: number): Promise<void> => {
      selectInput('sine', { freq, amp: 0.5 });
      await sleep(SETTLE_MS);
      const messages = await collectUntil('scope and spectrum frames', (_m, all) => scopeFrames(all).length > 0 && spectra(all).length > 0);
      near(frequencyOf(scopeFrames(messages)[0]!.in, SCOPE_RATE), freq, freq * 0.005, 'scope frequency');
      const spectrum = spectra(messages)[0]!;
      near(spectrumPeakHz(spectrum), freq, spectrum.binHz, 'spectrum peak');
    };
    await measure(500);
    await measure(3000);
    selectInput('silence', {});
    const silent = spectra(await settledFrames(200));
    assert.ok(silent.length > 0 && silent.every((s) => peak(s.in_fft) === 0), 'the spectrum still shows a signal in Silence');
  });
});
