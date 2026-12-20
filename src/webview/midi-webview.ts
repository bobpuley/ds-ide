/// <reference lib="dom" />
import type { MidiHostMessage } from './messages';
import { pushMonitorEntry, MAX_MONITOR_ENTRIES, formatMonitorEntry, hiddenByRealTimeFilter } from './midi-monitor';
import { clockButtons } from './midi-clock';
import { MIDI_CLOCK_BPM_MIN, MIDI_CLOCK_BPM_MAX, MIDI_CLOCK_BPM_DEFAULT } from '../ipc/narrow';
import { hasKnownCommand } from './message-guard';
import type { MidiMonitorEntry } from './midi-monitor';
import { el } from './dom-lookup';
import { createRafCoalescer } from './raf-coalesce';

const vscode = acquireVsCodeApi();
const keyboardEl = el<HTMLElement>('keyboard');
const monitorEl = el<HTMLElement>('monitor');
const pcSelectEl = el<HTMLSelectElement>('pc-select');
const ccNumEl = el<HTMLInputElement>('cc-num');
const ccValEl = el<HTMLInputElement>('cc-val');
const clockBpmEl = el<HTMLInputElement>('clock-bpm');
const clockStartEl = el<HTMLButtonElement>('clock-start');
const clockContinueEl = el<HTMLButtonElement>('clock-continue');
const clockStopEl = el<HTMLButtonElement>('clock-stop');
const clockLedEl = el<HTMLElement>('clock-led');
const clockStatusEl = el<HTMLElement>('clock-status');
const hideRtEl = el<HTMLInputElement>('hide-rt');

// One octave (C4-B4, MIDI notes 60-71) — the DoD's "at least one octave".
const FIRST_NOTE = 60;
const OCTAVE_LENGTH = 12;
const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const DEFAULT_VELOCITY = 100;

for (let i = 0; i < OCTAVE_LENGTH; i++) {
  const note = FIRST_NOTE + i;
  const key = document.createElement('div');
  key.className = 'key';
  key.title = (NOTE_NAMES[i] ?? '') + Math.floor(note / 12 - 1);
  key.addEventListener('mousedown', () => {
    key.classList.add('pressed');
    vscode.postMessage({ command: 'noteOn', note, velocity: DEFAULT_VELOCITY });
  });
  const release = () => {
    if (!key.classList.contains('pressed')) return;
    key.classList.remove('pressed');
    vscode.postMessage({ command: 'noteOff', note, velocity: 0 });
  };
  key.addEventListener('mouseup', release);
  key.addEventListener('mouseleave', release);
  keyboardEl.appendChild(key);
}

let history: MidiMonitorEntry[] = [];

function renderMonitor(): void {
  monitorEl.innerHTML = '';
  for (const entry of history) {
    if (hideRtEl.checked && hiddenByRealTimeFilter(entry)) continue;
    const row = document.createElement('div');
    row.className = 'monitor-row dir-' + entry.direction;
    row.textContent = formatMonitorEntry(entry);
    monitorEl.appendChild(row);
  }
  monitorEl.scrollTop = monitorEl.scrollHeight;
}

const MIDI_HOST_COMMANDS = new Set<MidiHostMessage['command']>(['midiRx', 'midiTx', 'clockState']);

// FR-EXT-35: a rapid CC stream can post several midiRx/midiTx messages per
// frame; renderMonitor() clears and rebuilds up to MAX_MONITOR_ENTRIES rows,
// so batching it to one rebuild per animation frame avoids full DOM
// teardown/rebuild per message (mirrors scope-webview.ts's FR-EXT-34 fix).
const flushRenderMonitor = createRafCoalescer<void>(() => renderMonitor(), (cb) => requestAnimationFrame(cb));

window.addEventListener('message', (e: MessageEvent<unknown>) => {
  if (!hasKnownCommand(e.data, MIDI_HOST_COMMANDS)) return;
  const msg = e.data as MidiHostMessage;
  if (msg.command === 'midiRx' || msg.command === 'midiTx') {
    const entry: MidiMonitorEntry = {
      direction: msg.command === 'midiRx' ? 'rx' : 'tx',
      status: msg.status, data1: msg.data1, data2: msg.data2,
      channel: msg.channel, midiType: msg.midiType, timestamp: performance.now(),
    };
    // FR-MIDI-2: filtered entries are not even stored — a running clock
    // (48 per second at 120 BPM) would otherwise push every other message out
    // of the bounded history within a second.
    if (hideRtEl.checked && hiddenByRealTimeFilter(entry)) return;
    history = pushMonitorEntry(history, entry, MAX_MONITOR_ENTRIES);
    flushRenderMonitor();
  } else if (msg.command === 'clockState') {
    clockBpmEl.value = String(msg.bpm);
    setClockRunning(msg.running);
  }
});

// M103 (FR-MIDI-2): clock source. The clock runs in the emulator; the panel
// sends commands and shows the state it asked for.
let clockRunning = false;

function clockBpm(): number {
  const v = Number(clockBpmEl.value);
  const bpm = Number.isFinite(v) && clockBpmEl.value !== ''
    ? Math.min(MIDI_CLOCK_BPM_MAX, Math.max(MIDI_CLOCK_BPM_MIN, v))
    : MIDI_CLOCK_BPM_DEFAULT;
  clockBpmEl.value = String(bpm);
  return bpm;
}

function setClockRunning(running: boolean): void {
  clockRunning = running;
  const enabled = clockButtons(running);
  clockStartEl.disabled = !enabled.start;
  clockContinueEl.disabled = !enabled.continue;
  clockStopEl.disabled = !enabled.stop;
  clockStartEl.classList.toggle('active', running);
  clockLedEl.classList.toggle('run', running);
  const bpm = clockBpm();
  clockLedEl.style.animationDuration = `${60 / bpm}s`;
  clockStatusEl.textContent = running ? `running · ${bpm} BPM` : 'stopped';
}

function sendClock(action: 'start' | 'stop' | 'continue' | 'tempo'): void {
  vscode.postMessage({ command: 'midiClock', action, bpm: clockBpm() });
}

clockStartEl.addEventListener('click', () => { sendClock('start'); setClockRunning(true); });
clockContinueEl.addEventListener('click', () => { sendClock('continue'); setClockRunning(true); });
clockStopEl.addEventListener('click', () => { sendClock('stop'); setClockRunning(false); });
clockBpmEl.addEventListener('change', () => { sendClock('tempo'); setClockRunning(clockRunning); });
hideRtEl.addEventListener('change', () => flushRenderMonitor());
setClockRunning(false);

// FR-MIDI-1: Program Change / Control Change sender.
for (let i = 0; i <= 127; i++) {
  const opt = document.createElement('option');
  opt.value = String(i);
  opt.textContent = String(i);
  pcSelectEl.appendChild(opt);
}

el<HTMLElement>('pc-send').addEventListener('click', () => {
  const program = parseInt(pcSelectEl.value, 10);
  vscode.postMessage({ command: 'programChange', program });
});

el<HTMLElement>('cc-send').addEventListener('click', () => {
  const controller = parseInt(ccNumEl.value, 10);
  const value = parseInt(ccValEl.value, 10);
  vscode.postMessage({ command: 'controlChange', controller, value });
});

vscode.postMessage({ command: 'webviewReady' });
