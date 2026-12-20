import { describe, it, expect } from 'vitest';
import {
  narrowMidiClockRequest, MIDI_CLOCK_BPM_MIN, MIDI_CLOCK_BPM_MAX, MIDI_CLOCK_BPM_DEFAULT,
} from '../../../ipc/narrow';
import {
  INITIAL_CLOCK_STATE, applyClockRequest, clockRequestOnReconnect, clockButtons,
} from '../../../webview/midi-clock';

// M103 (FR-MIDI-2): the MIDI panel's clock source.
describe('narrowMidiClockRequest (FR-MIDI-2)', () => {
  it('accepts every action with a BPM in range', () => {
    for (const action of ['start', 'stop', 'continue', 'tempo'] as const) {
      expect(narrowMidiClockRequest({ action, bpm: 120 })).toEqual({ action, bpm: 120, target: 'uart' });
    }
  });

  it('keeps an explicit usb target and rejects any other target', () => {
    expect(narrowMidiClockRequest({ action: 'start', bpm: 90, target: 'usb' })?.target).toBe('usb');
    expect(narrowMidiClockRequest({ action: 'start', bpm: 90, target: 'serial' })).toBeUndefined();
  });

  it('rejects an unknown action, a missing/non-numeric/non-finite BPM, or one out of range', () => {
    expect(narrowMidiClockRequest({ action: 'jump', bpm: 120 })).toBeUndefined();
    expect(narrowMidiClockRequest({ action: 'start' })).toBeUndefined();
    expect(narrowMidiClockRequest({ action: 'start', bpm: '120' })).toBeUndefined();
    expect(narrowMidiClockRequest({ action: 'start', bpm: Number.NaN })).toBeUndefined();
    expect(narrowMidiClockRequest({ action: 'start', bpm: MIDI_CLOCK_BPM_MIN - 1 })).toBeUndefined();
    expect(narrowMidiClockRequest({ action: 'start', bpm: MIDI_CLOCK_BPM_MAX + 1 })).toBeUndefined();
  });

  it('accepts fractional tempos at the range limits', () => {
    expect(narrowMidiClockRequest({ action: 'tempo', bpm: MIDI_CLOCK_BPM_MIN })?.bpm).toBe(MIDI_CLOCK_BPM_MIN);
    expect(narrowMidiClockRequest({ action: 'tempo', bpm: 128.5 })?.bpm).toBe(128.5);
  });

  it('uses the same range as the emulator (20-300 BPM, default 120)', () => {
    expect([MIDI_CLOCK_BPM_MIN, MIDI_CLOCK_BPM_MAX, MIDI_CLOCK_BPM_DEFAULT]).toEqual([20, 300, 120]);
  });
});

describe('clock state (FR-MIDI-2)', () => {
  it('starts stopped at the default tempo', () => {
    expect(INITIAL_CLOCK_STATE).toEqual({ running: false, bpm: 120 });
  });

  it('start/continue run, stop stops, tempo only changes the BPM', () => {
    let s = applyClockRequest(INITIAL_CLOCK_STATE, { action: 'start', bpm: 100, target: 'uart' });
    expect(s).toEqual({ running: true, bpm: 100 });
    s = applyClockRequest(s, { action: 'tempo', bpm: 140, target: 'uart' });
    expect(s).toEqual({ running: true, bpm: 140 });
    s = applyClockRequest(s, { action: 'stop', bpm: 140, target: 'uart' });
    expect(s).toEqual({ running: false, bpm: 140 });
    s = applyClockRequest(s, { action: 'continue', bpm: 140, target: 'uart' });
    expect(s.running).toBe(true);
  });

  it('re-sends start at the current tempo after the emulator reconnects, only if running', () => {
    expect(clockRequestOnReconnect(INITIAL_CLOCK_STATE)).toBeUndefined();
    expect(clockRequestOnReconnect({ running: true, bpm: 96 })).toEqual({ action: 'start', bpm: 96, target: 'uart' });
  });

  it('enables Start/Continue only when stopped and Stop only when running', () => {
    expect(clockButtons(false)).toEqual({ start: true, continue: true, stop: false });
    expect(clockButtons(true)).toEqual({ start: false, continue: false, stop: true });
  });
});
