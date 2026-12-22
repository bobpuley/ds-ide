import * as assert from 'assert';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import type { IpcMessage } from '../../../emulator/ipc-client';
import { collectFor, collectUntil, POT, realEmulatorSuite, selectInput, setControl, sleep } from '../helpers/emulator';
import { isReplayDone, readRecordedInput, startRecording, startReplay, stopRecording } from '../helpers/recording';
import { peak, type ScopeFrame, scopeFrames } from '../helpers/scope-analysis';

/** Where in the recording the frame was taken, or -1; noise makes the place unique. */
function locate(frame: ScopeFrame, recorded: Float32Array): number {
  const last = recorded.length - (frame.in.length - 1) * frame.step;
  for (let at = 0; at < last; at++) {
    // The scope sends six significant digits.
    if (frame.in.every((s, i) => Math.abs(recorded[at + i * frame.step]! - s) < 1e-6)) return at;
  }
  return -1;
}

/** Output samples by their position in the recording. */
function outputByPosition(messages: readonly IpcMessage[], recorded: Float32Array): Map<number, number> {
  const output = new Map<number, number>();
  for (const frame of scopeFrames(messages)) {
    const at = locate(frame, recorded);
    if (at >= 0) frame.out.forEach((s, i) => output.set(at + i * frame.step, s));
  }
  return output;
}

realEmulatorSuite('Record and replay on the real emulator (FR-TEST-8)', () => {
  let dir: string;
  let file: string;

  suiteSetup(async () => {
    dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'ds-ide-e2e-rec-'));
    file = path.join(dir, 'session.dsrec');
  });

  suiteTeardown(async () => {
    if (dir) await fs.promises.rm(dir, { recursive: true, force: true });
  });

  teardown(() => setControl(POT, 1));

  async function replay(): Promise<IpcMessage[]> {
    const played = collectUntil('replayDone', isReplayDone, 15_000);
    await startReplay(file);
    return played;
  }

  test('the replayed output equals the recorded one, sample for sample', async () => {
    selectInput('noise', { amp: 0.5 });
    setControl(POT, 0.7);
    await sleep(300);
    await startRecording(file);
    const live = await collectFor(1500);
    await stopRecording();

    // Another input now, so the noise can only come from the recording.
    selectInput('sine');
    await sleep(300);
    const replayed = await replay();

    const recorded = await readRecordedInput(file);
    const liveOutput = outputByPosition(live, recorded);
    const replayedOutput = outputByPosition(replayed, recorded);
    const common = [...liveOutput.keys()].filter((at) => replayedOutput.has(at));
    // The scope sends every 4th sample: 1.5 s give about 18000 to compare.
    assert.ok(common.length > 10_000, `only ${common.length} samples to compare`);
    const different = common.filter((at) => liveOutput.get(at) !== replayedOutput.get(at));
    assert.strictEqual(different.length, 0, `${different.length} of ${common.length} samples differ, first at ${different[0]}`);
    assert.ok(peak([...replayedOutput.values()]) > 0.3, 'the replayed output is silent');
  });

  test('control movements are replayed too', async () => {
    selectInput('sine', { freq: 440, amp: 0.5 });
    setControl(POT, 0.8);
    await sleep(300);
    await startRecording(file);
    await sleep(500);
    setControl(POT, 0.2);
    await sleep(700);
    await stopRecording();

    setControl(POT, 1);
    const frames = scopeFrames(await replay());
    const last = frames.at(-1);
    assert.ok(last, 'nothing was replayed');
    assert.ok(Math.abs(peak(last.out) / peak(last.in) - 0.2) < 0.001, 'the pot did not move as recorded');
  });
});
