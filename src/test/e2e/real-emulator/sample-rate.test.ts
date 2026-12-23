import * as assert from 'assert';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {
  collectUntil, emulatorOutput, PROGRAM, programChange, realEmulatorSuite, selectInput, sleep, waitForMessage, waitUntil,
} from '../helpers/emulator';
import { isReplayDone, startRecording, startReplay, stopRecording } from '../helpers/recording';
import { frequencyOf, type ScopeFrame, scopeFrames } from '../helpers/scope-analysis';

realEmulatorSuite('Effect sample rate on the real emulator (FR-TEST-7)', () => {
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

  for (const { program, rate } of [{ program: PROGRAM.rate48k, rate: 48_000 }, { program: PROGRAM.rate96k, rate: 96_000 }]) {
    test(`the scope shows the generator's frequency at ${rate / 1000} kHz`, async () => {
      if (rate !== 48_000) await switchRate(program, rate);
      selectInput('sine', { freq: 1000, amp: 0.5 });
      await sleep(300);
      const frame = (await waitForMessage('scope frame', (m) => m['type'] === 'scope')) as unknown as ScopeFrame;
      const measured = frequencyOf(frame.in, rate / frame.step);
      assert.ok(Math.abs(measured - 1000) < 5, `measured ${measured} Hz, expected 1000 ± 5`);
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
