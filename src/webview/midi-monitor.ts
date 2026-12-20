// Pure MIDI panel helpers (FR-DEV-18) — no DOM access, unit-testable
// directly (FR-IPC-6's convention, mirroring oled-frame.ts).

// Translates an on-screen keyboard action into the raw byte triplet
// emulator/runtime/ipc_server.cpp's `midiEvent` handler expects. Fixed to
// channel 0 — the virtual keyboard has no channel selector.
export function noteToBytes(
  kind: 'noteOn' | 'noteOff',
  note: number,
  velocity: number,
): { status: number; data1: number; data2: number } {
  const status = kind === 'noteOn' ? 0x90 : 0x80;
  return { status, data1: note, data2: velocity };
}

// FR-MIDI-1: Program Change/Control Change sender — same fixed-channel-0
// convention as noteToBytes (no channel selector in the UI). Program Change
// is a real 2-byte MIDI message (status, program) but the `midiEvent` wire
// message is a fixed 3-number triplet (M47), so data2 is sent as 0. The
// emulator feeds the parser only the bytes the status byte's message has
// (runtime/midi_bytes.h), so data2 is never read.
export function programChangeToBytes(program: number): { status: number; data1: number; data2: number } {
  return { status: 0xC0, data1: program, data2: 0 };
}

export function controlChangeToBytes(
  controller: number,
  value: number,
): { status: number; data1: number; data2: number } {
  return { status: 0xB0, data1: controller, data2: value };
}

// Mirrors messages.ts's MidiHostMessage 'midiRx'/'midiTx' payload plus a
// client-side arrival timestamp for display ordering and a `direction` tag
// so the monitor can distinguish the two in one unified list (FR-MIDI-1).
export interface MidiMonitorEntry {
  direction: 'rx' | 'tx';
  status: number;
  data1: number;
  data2: number;
  channel: number;
  midiType: number;
  timestamp: number;
}

export const MAX_MONITOR_ENTRIES = 50;

// Appends `entry`, dropping the oldest once the bounded history is full —
// newest entry last, so the monitor's newest-visible-without-scrolling
// requirement (DoD) reads straightforwardly by rendering the list in order.
export function pushMonitorEntry(
  history: readonly MidiMonitorEntry[],
  entry: MidiMonitorEntry,
  max = MAX_MONITOR_ENTRIES,
): MidiMonitorEntry[] {
  const next = [...history, entry];
  return next.length > max ? next.slice(next.length - max) : next;
}

// FR-DEV-50: the names of daisy::MidiMessageType's values, in enum order
// (libDaisy v9; emulator/shim/include/daisy/midi_event.h, MessageLast
// excluded). `midiType` on the wire is that enum value, so this table is
// indexed by position; a unit test pins it to the C++ enum (Risk R4).
export const MIDI_MESSAGE_TYPE_NAMES = [
  'NoteOff', 'NoteOn', 'PolyphonicKeyPressure', 'ControlChange', 'ProgramChange',
  'ChannelPressure', 'PitchBend', 'SystemCommon', 'SystemRealTime', 'ChannelMode',
] as const;

/** The type name for a `midiType` value, or 'Unknown' outside the enum. */
export function midiTypeName(midiType: number): string {
  return MIDI_MESSAGE_TYPE_NAMES[midiType] ?? 'Unknown';
}

// M103 (FR-MIDI-2): System Real-Time messages (F8-FF) in the monitor.
const REAL_TIME_NAMES = [
  'Clock', 'Undefined (F9)', 'Start', 'Continue', 'Stop', 'Undefined (FD)', 'Active Sensing', 'Reset',
] as const;

/** The name of a real-time status byte, or undefined for any other byte. */
export function realTimeName(status: number): string | undefined {
  return status >= 0xF8 && status <= 0xFF ? REAL_TIME_NAMES[status - 0xF8] : undefined;
}

/** One monitor row. Real-time rows carry no channel or data bytes. */
export function formatMonitorEntry(entry: MidiMonitorEntry): string {
  const dir = entry.direction === 'rx' ? '↓ Rx' : '↑ Tx';
  const rt = realTimeName(entry.status);
  if (rt !== undefined) return `${dir} ${rt}`;
  return `${dir} ch${entry.channel} ${midiTypeName(entry.midiType)} ${entry.data1} ${entry.data2}`;
}

/** True for the two high-rate real-time messages the monitor filter hides. */
export function hiddenByRealTimeFilter(entry: MidiMonitorEntry): boolean {
  return entry.status === 0xF8 || entry.status === 0xFE;
}
