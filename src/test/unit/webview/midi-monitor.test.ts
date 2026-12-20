import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  noteToBytes, pushMonitorEntry, MAX_MONITOR_ENTRIES, programChangeToBytes, controlChangeToBytes,
  MIDI_MESSAGE_TYPE_NAMES, midiTypeName, realTimeName, formatMonitorEntry, hiddenByRealTimeFilter,
} from '../../../webview/midi-monitor';
import type { MidiMonitorEntry } from '../../../webview/midi-monitor';

describe('noteToBytes (FR-DEV-18)', () => {
  it('encodes a NoteOn as status 0x90 on channel 0', () => {
    expect(noteToBytes('noteOn', 60, 100)).toEqual({ status: 0x90, data1: 60, data2: 100 });
  });

  it('encodes a NoteOff as status 0x80 on channel 0', () => {
    expect(noteToBytes('noteOff', 60, 0)).toEqual({ status: 0x80, data1: 60, data2: 0 });
  });
});

describe('programChangeToBytes (FR-MIDI-1)', () => {
  it('encodes a Program Change as status 0xC0 on channel 0 with data2 zeroed', () => {
    expect(programChangeToBytes(5)).toEqual({ status: 0xC0, data1: 5, data2: 0 });
  });
});

describe('controlChangeToBytes (FR-MIDI-1)', () => {
  it('encodes a Control Change as status 0xB0 on channel 0', () => {
    expect(controlChangeToBytes(7, 100)).toEqual({ status: 0xB0, data1: 7, data2: 100 });
  });
});

describe('pushMonitorEntry (FR-DEV-18)', () => {
  function entry(note: number): MidiMonitorEntry {
    return { direction: 'rx', status: 0x90, data1: note, data2: 100, channel: 0, midiType: 1, timestamp: note };
  }

  it('appends an entry to the history', () => {
    const history = pushMonitorEntry([], entry(60));
    expect(history).toHaveLength(1);
    expect(history[0]!.data1).toBe(60);
  });

  it('keeps the newest entry last', () => {
    const history = pushMonitorEntry([entry(60)], entry(64));
    expect(history.map(e => e.data1)).toEqual([60, 64]);
  });

  it('bounds history at MAX_MONITOR_ENTRIES, dropping the oldest', () => {
    let history: MidiMonitorEntry[] = [];
    for (let i = 0; i < MAX_MONITOR_ENTRIES + 5; i++) {
      history = pushMonitorEntry(history, entry(i));
    }
    expect(history).toHaveLength(MAX_MONITOR_ENTRIES);
    expect(history[0]!.data1).toBe(5);
    expect(history[history.length - 1]!.data1).toBe(MAX_MONITOR_ENTRIES + 4);
  });

  it('preserves direction across mixed rx/tx entries in one history (FR-MIDI-1)', () => {
    const txEntry: MidiMonitorEntry = { ...entry(64), direction: 'tx' };
    const history = pushMonitorEntry(pushMonitorEntry([], entry(60)), txEntry);
    expect(history.map(e => e.direction)).toEqual(['rx', 'tx']);
  });
});

// FR-DEV-50 / Risk R4: the monitor's type-name table is indexed by the
// position of daisy::MidiMessageType, so it is pinned to the C++ enum.
describe('MIDI_MESSAGE_TYPE_NAMES (FR-DEV-50)', () => {
  const header = fs.readFileSync(
    path.join(__dirname, '..', '..', '..', '..', 'emulator', 'shim', 'include', 'daisy', 'midi_event.h'), 'utf8');

  function enumNames(name: string): string[] {
    const body = new RegExp(`enum\\s+${name}\\s*\\{([^}]*)\\}`).exec(header)?.[1];
    if (body === undefined) throw new Error(`enum ${name} not found in midi_event.h`);
    return body.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, '')
      .split(',').map((s) => s.trim().split(/\s|=/)[0] ?? '').filter((s) => s.length > 0);
  }

  it('lists the enum values of daisy::MidiMessageType in order (MessageLast excluded)', () => {
    expect(enumNames('MidiMessageType')).toEqual([...MIDI_MESSAGE_TYPE_NAMES, 'MessageLast']);
  });

  it('matches libDaisy v9 order', () => {
    expect(MIDI_MESSAGE_TYPE_NAMES).toEqual([
      'NoteOff', 'NoteOn', 'PolyphonicKeyPressure', 'ControlChange', 'ProgramChange',
      'ChannelPressure', 'PitchBend', 'SystemCommon', 'SystemRealTime', 'ChannelMode',
    ]);
  });

  it('names a value by position and falls back to Unknown out of range', () => {
    expect(midiTypeName(3)).toBe('ControlChange');
    expect(midiTypeName(10)).toBe('Unknown');
    expect(midiTypeName(-1)).toBe('Unknown');
  });
});

// M103 (FR-MIDI-2): real-time messages in the monitor.
describe('monitor real-time rows (FR-MIDI-2)', () => {
  function rt(status: number): MidiMonitorEntry {
    return { direction: 'rx', status, data1: 0, data2: 0, channel: 0, midiType: 8, timestamp: 0 };
  }

  it('names every real-time status byte', () => {
    expect([0xF8, 0xF9, 0xFA, 0xFB, 0xFC, 0xFD, 0xFE, 0xFF].map(realTimeName)).toEqual([
      'Clock', 'Undefined (F9)', 'Start', 'Continue', 'Stop', 'Undefined (FD)', 'Active Sensing', 'Reset',
    ]);
    expect(realTimeName(0x90)).toBeUndefined();
  });

  it('labels a real-time row by its name, without channel or data bytes', () => {
    expect(formatMonitorEntry(rt(0xFA))).toBe('↓ Rx Start');
    expect(formatMonitorEntry({ ...rt(0xF8), direction: 'tx' })).toBe('↑ Tx Clock');
  });

  it('labels a channel message with channel, type and data bytes, as before', () => {
    const e: MidiMonitorEntry = { direction: 'rx', status: 0xE1, data1: 0, data2: 64, channel: 1, midiType: 6, timestamp: 0 };
    expect(formatMonitorEntry(e)).toBe('↓ Rx ch1 PitchBend 0 64');
  });

  it('the filter hides only Timing Clock and Active Sensing', () => {
    expect(hiddenByRealTimeFilter(rt(0xF8))).toBe(true);
    expect(hiddenByRealTimeFilter(rt(0xFE))).toBe(true);
    for (const s of [0xFA, 0xFB, 0xFC, 0xFF, 0x90]) expect(hiddenByRealTimeFilter(rt(s))).toBe(false);
  });
});
