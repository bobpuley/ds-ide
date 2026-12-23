import * as assert from 'assert';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {
  collectUntil, emulatorOutput, PROGRAM, programChange, realEmulatorSuite, selectInput, sleep, waitForMessage, waitUntil,
} from '../helpers/emulator';
import { isReplayDone, startRecording, startReplay, stopRecording } from '../helpers/recording';
import { frequencyOf, scopeFrames, spectra, spectrumPeakHz } from '../helpers/scope-analysis';

realEmulatorSuite('Effect sample rate on the real emulator (FR-TEST-7, FR-TEST-11)', () => {
  /** Has the running effect call SetAudioSampleRate(). */
  async function switchRate(program: number, rate: number): Promise<void> {
    const status = waitForMessage(`status with ${rate} Hz`, (m) => m['type'] === 'status' && m['sampleRate'] === rate);
    programChange(program);
    await status;
  }

  teardown(async () => {
    programChange(PROGRAM.rate48k);
    await sleep(300);
  });

  test('a change to 96 kHz while running is applied, reported and printed', async () => {
    const event = waitForMessage('sample_rate_after_start event', (m) => m['kind'] === 'sample_rate_after_start');
    await switchRate(PROGRAM.rate96k, 96_000);
    assert.strictEqual((await event)['engineSampleRate'], 96_000);
    // PrintLine has to arrive while the effect runs, not when it exits.
    await waitUntil('PrintLine output "rate 96000 / 2000"', () => /^rate 96000 \/ 2000\r?$/m.test(emulatorOutput()), 3000);
  });

  for (const { program, rate, callbackRate } of [
    { program: PROGRAM.rate8k, rate: 8_000, callbackRate: 166 },
    { program: PROGRAM.rate192k, rate: 192_000, callbackRate: 4_000 },
  ]) {
    test(`a change to ${rate / 1000} kHz is reported and printed`, async () => {
      const printedBefore = emulatorOutput().length;
      await switchRate(program, rate);
      const line = new RegExp(`^rate ${rate} / ${callbackRate}\\r?$`, 'm');
      await waitUntil(`PrintLine output "rate ${rate} / ${callbackRate}"`, () => line.test(emulatorOutput().slice(printedBefore)), 3000);
    });
  }

  for (const { program, rate } of [
    { program: PROGRAM.rate8k, rate: 8_000 },
    { program: PROGRAM.rate48k, rate: 48_000 },
    { program: PROGRAM.rate96k, rate: 96_000 },
    { program: PROGRAM.rate192k, rate: 192_000 },
  ]) {
    test(`the scope and the spectrum show the generator's frequency at ${rate / 1000} kHz`, async () => {
      if (rate !== 48_000) await switchRate(program, rate);
      selectInput('sine', { freq: 1000, amp: 0.5 });
      await sleep(300);
      // The first message of each can still hold samples from before the change.
      const messages = await collectUntil('two scope and two spectrum frames', (_m, all) => scopeFrames(all).length >= 2 && spectra(all).length >= 2);
      const frame = scopeFrames(messages).at(-1)!;
      const measured = frequencyOf(frame.in, rate / frame.step);
      assert.ok(Math.abs(measured - 1000) < 5, `measured ${measured} Hz, expected 1000 ± 5`);
      assert.ok(rate / frame.step >= 8_000, `only ${rate / frame.step / 1000} points per cycle: the waveform looks jagged`);
      const spectrum = spectra(messages).at(-1)!;
      assert.ok(Math.abs(spectrum.binHz - rate / 1024) < 0.001, `${spectrum.binHz} Hz per bin at ${rate} Hz`);
      const peakHz = spectrumPeakHz(spectrum);
      assert.ok(Math.abs(peakHz - 1000) <= spectrum.binHz, `the spectrum peaks at ${peakHz} Hz, expected 1000 ± ${spectrum.binHz}`);
    });
  }

  test('replaying at another rate than the recording warns; at the same rate it does not', async () => {
    const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'ds-ide-e2e-rate-'));
    const file = path.join(dir, 'session.dsrec');
    const replay = async (): Promise<boolean> => {
      const played = collectUntil('replayDone', isReplayDone, 15_000);
      await startReplay(file);
      const messages = await played;
      assert.ok(scopeFrames(messages).length > 0, 'nothing was replayed');
      return messages.some((m) => m['kind'] === 'replay_rate_mismatch');
    };
    try {
      await switchRate(PROGRAM.rate96k, 96_000);
      await startRecording(file);
      await sleep(600);
      await stopRecording();
      assert.strictEqual(await replay(), false, 'a rate warning although the rates match');
      await switchRate(PROGRAM.rate48k, 48_000);
      assert.strictEqual(await replay(), true, 'no rate warning at 48 kHz for a 96 kHz recording');
    } finally {
      await fs.promises.rm(dir, { recursive: true, force: true });
    }
  });
});
