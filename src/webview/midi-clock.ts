// MIDI panel clock source state (M103, FR-MIDI-2). Pure, shared by the panel
// host (midi-panel.ts) and the webview (midi-webview.ts). The clock itself
// runs in the emulator (emulator/runtime/midi_clock.cpp); this only tracks
// what the panel last asked for.
import { MIDI_CLOCK_BPM_DEFAULT } from '../ipc/narrow';
import type { MidiClockRequest } from '../ipc/narrow';

export interface ClockState {
  running: boolean;
  bpm: number;
}

export const INITIAL_CLOCK_STATE: ClockState = { running: false, bpm: MIDI_CLOCK_BPM_DEFAULT };

export function applyClockRequest(state: ClockState, req: MidiClockRequest): ClockState {
  switch (req.action) {
    case 'start':
    case 'continue': return { running: true, bpm: req.bpm };
    case 'stop': return { running: false, bpm: req.bpm };
    case 'tempo': return { ...state, bpm: req.bpm };
  }
}

/** A new emulator starts with its clock stopped: restart it if the panel's clock is running. */
export function clockRequestOnReconnect(state: ClockState): MidiClockRequest | undefined {
  return state.running ? { action: 'start', bpm: state.bpm, target: 'uart' } : undefined;
}

/** Which transport buttons are enabled. */
export function clockButtons(running: boolean): { start: boolean; continue: boolean; stop: boolean } {
  return { start: !running, continue: !running, stop: running };
}
