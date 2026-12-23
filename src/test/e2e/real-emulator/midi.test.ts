import * as assert from 'assert';
import type { IpcMessage } from '../../../emulator/ipc-client';
import { collectFor, collectUntil, realEmulatorSuite, redeploy, sleep } from '../helpers/emulator';
import { postToExtension } from '../helpers/webview-tap';

const CLOCK = 0xf8, START = 0xfa, CONTINUE = 0xfb, STOP = 0xfc;
// libDaisy v9's MidiMessageType, as numbers on the wire.
const TYPE = { noteOff: 0, noteOn: 1, controlChange: 3, programChange: 4, systemRealTime: 8 } as const;

const PPQN = 24;
const TOLERANCE = 0.05;

const count = (messages: readonly IpcMessage[], type: 'midiRx' | 'midiTx', status: number): number =>
  messages.filter((m) => m['type'] === type && m['status'] === status).length;

realEmulatorSuite('MIDI on the real emulator (FR-TEST-8)', () => {
  const keyboard = (command: string, fields: Record<string, number>): void => postToExtension({ command, ...fields }, 'daisy-midi');
  const clock = (action: string, bpm: number): void => postToExtension({ command: 'midiClock', action, bpm, target: 'uart' }, 'daisy-midi');

  /**
   * Does `action`, then waits until the emulator has received that message and the
   * effect has sent it back through both of its MIDI outputs, TRS and USB.
   */
  async function roundTrip(action: () => void, status: number): Promise<{ received: IpcMessage; echoes: IpcMessage[] }> {
    const done = collectUntil(`MIDI message 0x${status.toString(16)} and its two echoes`, (_m, all) =>
      count(all, 'midiRx', status) >= 1 && count(all, 'midiTx', status) >= 2);
    action();
    const mine = (await done).filter((m) => m['status'] === status);
    return {
      received: mine.find((m) => m['type'] === 'midiRx')!,
      echoes: mine.filter((m) => m['type'] === 'midiTx'),
    };
  }

  teardown(() => clock('stop', 120));

  for (const { name, send, status, data1, data2, midiType } of [
    { name: 'Note On', send: () => keyboard('noteOn', { note: 60, velocity: 100 }), status: 0x90, data1: 60, data2: 100, midiType: TYPE.noteOn },
    { name: 'Note Off', send: () => keyboard('noteOff', { note: 60, velocity: 0 }), status: 0x80, data1: 60, data2: 0, midiType: TYPE.noteOff },
    { name: 'Control Change', send: () => keyboard('controlChange', { controller: 74, value: 33 }), status: 0xb0, data1: 74, data2: 33, midiType: TYPE.controlChange },
    { name: 'Program Change', send: () => keyboard('programChange', { program: 42 }), status: 0xc0, data1: 42, data2: 0, midiType: TYPE.programChange },
  ]) {
    test(`${name} from the on-screen keyboard reaches the effect`, async () => {
      const { received, echoes } = await roundTrip(send, status);
      assert.deepStrictEqual(received, { type: 'midiRx', status, data1, data2, channel: 0, midiType });
      for (const echo of echoes) assert.deepStrictEqual(echo, { type: 'midiTx', status, data1, data2, channel: 0, midiType });
    });
  }

  test('the effect sees Start, Stop and Continue', async () => {
    for (const [action, status] of [['start', START], ['stop', STOP], ['continue', CONTINUE]] as const) {
      const { received } = await roundTrip(() => clock(action, 120), status);
      assert.strictEqual(received['midiType'], TYPE.systemRealTime);
    }
  });

  /** Counts Timing Clocks at the emulator's input and at the effect for two seconds. */
  async function assertTempo(bpm: number): Promise<void> {
    const start = performance.now();
    const messages = await collectFor(2000);
    const expected = ((performance.now() - start) / 1000) * (bpm / 60) * PPQN;
    const received = count(messages, 'midiRx', CLOCK);
    const seen = count(messages, 'midiTx', CLOCK) / 2; // echoed through TRS and USB
    for (const [what, n] of [['received', received], ['seen by the effect', seen]] as const) {
      assert.ok(Math.abs(n - expected) <= expected * TOLERANCE + 1, `${bpm} BPM: ${n} clocks ${what}, expected about ${expected.toFixed(1)}`);
    }
  }

  test('Timing Clock runs at 24 PPQN, follows the tempo and stops', async () => {
    clock('start', 120);
    await sleep(200);
    await assertTempo(120);
    clock('tempo', 90);
    await sleep(200);
    await assertTempo(90);
    clock('stop', 90);
    await sleep(200);
    assert.strictEqual(count(await collectFor(500), 'midiRx', CLOCK), 0, 'clocks went on after Stop');
  });

  test('a running clock keeps running after a redeploy', async function () {
    this.timeout(120_000);
    clock('start', 150);
    await redeploy();
    await sleep(200);
    await assertTempo(150);
  });
});
