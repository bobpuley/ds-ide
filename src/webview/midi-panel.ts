import * as vscode from 'vscode';
import { randomBytes } from 'node:crypto';
import { EmulatorManager } from '../emulator/manager';
import { IpcMessage } from '../emulator/ipc-client';
import { getNumber, narrowMidiClockRequest } from '../ipc/narrow';
import type { MidiClockRequest } from '../ipc/narrow';
import { INITIAL_CLOCK_STATE, applyClockRequest, clockRequestOnReconnect } from './midi-clock';
import type { ClockState } from './midi-clock';
import { noteToBytes, programChangeToBytes, controlChangeToBytes } from './midi-monitor';
import { MidiWebviewMessage } from './messages';
import { hasKnownCommand, assertNever } from './message-guard';
import { themeCss } from './theme/theme-css';

// FR-EXT-33: see controls-editor-panel.ts's identical comment.
const MIDI_WEBVIEW_COMMANDS = new Set<MidiWebviewMessage['command']>([
  'webviewReady', 'noteOn', 'noteOff', 'programChange', 'controlChange', 'midiClock',
]);

// Program/CC numbers are 7-bit MIDI values (FR-MIDI-1) — same range every
// other MIDI byte in this shim is validated against.
const MIDI_7BIT_MAX = 127;
function isValid7Bit(n: number): boolean {
  return Number.isInteger(n) && n >= 0 && n <= MIDI_7BIT_MAX;
}

const PANEL_ID = 'daisy-midi';
const PANEL_TITLE = 'Daisy MIDI';

// Combines an on-screen keyboard (sends notes into the emulator) and a
// message monitor (renders every midiRx event the shim confirms it parsed —
// FR-DEV-15's "watch what the effect actually receives" principle, extended
// to MIDI). Mirrors OledPanel's lifecycle/webviewReady handshake, but carries
// no per-frame replay state — unlike a framebuffer, a MIDI monitor's history
// is inherently a stream of past events with no single "current" snapshot
// worth replaying on reveal.
export class MidiPanel {
  private panel: vscode.WebviewPanel | null = null;
  private msgDisposable: vscode.Disposable | null = null;
  // M103 (FR-MIDI-2): what the clock source was last asked to do.
  private clock: ClockState = INITIAL_CLOCK_STATE;

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly manager: EmulatorManager,
  ) {
    manager.on('message', this._onManagerMessage);
  }

  private readonly _onManagerMessage = (msg: IpcMessage): void => {
    if (msg['type'] === 'midiRx') this.postMidiRx(msg);
    if (msg['type'] === 'midiTx') this.postMidiTx(msg);
    // A new emulator connection starts with its clock stopped (redeploy,
    // restart): keep a running clock running.
    if (msg['type'] === 'protocolVersion') {
      const req = clockRequestOnReconnect(this.clock);
      if (req) this.manager.sendMidiClock(req);
    }
  };

  private sendClock(req: MidiClockRequest): void {
    this.clock = applyClockRequest(this.clock, req);
    this.manager.sendMidiClock(req);
  }

  show(): void {
    if (this.panel) {
      this.panel.reveal(vscode.ViewColumn.Two);
      return;
    }

    this.panel = vscode.window.createWebviewPanel(
      PANEL_ID,
      PANEL_TITLE,
      vscode.ViewColumn.Two,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [vscode.Uri.joinPath(this.extensionUri, 'dist')],
      },
    );
    this.panel.webview.html = this.html();

    this.msgDisposable = this.panel.webview.onDidReceiveMessage((raw: unknown) => {
      if (!hasKnownCommand<MidiWebviewMessage>(raw, MIDI_WEBVIEW_COMMANDS)) return;
      const msg = raw;
      switch (msg.command) {
        case 'webviewReady': {
          void this.panel?.webview.postMessage({ command: 'clockState', running: this.clock.running, bpm: this.clock.bpm });
          break;
        }
        case 'midiClock': {
          const req = narrowMidiClockRequest(msg);
          if (req) this.sendClock(req);
          break;
        }
        case 'noteOn':
        case 'noteOff': {
          const note = typeof msg.note === 'number' ? msg.note : undefined;
          const velocity = typeof msg.velocity === 'number' ? msg.velocity : undefined;
          if (note === undefined || velocity === undefined) return;
          const { status, data1, data2 } = noteToBytes(msg.command, note, velocity);
          this.manager.sendMidiEvent(status, data1, data2);
          break;
        }
        case 'programChange': {
          const program = typeof msg.program === 'number' ? msg.program : undefined;
          if (program === undefined || !isValid7Bit(program)) return;
          const { status, data1, data2 } = programChangeToBytes(program);
          this.manager.sendMidiEvent(status, data1, data2);
          break;
        }
        case 'controlChange': {
          const controller = typeof msg.controller === 'number' ? msg.controller : undefined;
          const value = typeof msg.value === 'number' ? msg.value : undefined;
          if (controller === undefined || value === undefined
            || !isValid7Bit(controller) || !isValid7Bit(value)) return;
          const { status, data1, data2 } = controlChangeToBytes(controller, value);
          this.manager.sendMidiEvent(status, data1, data2);
          break;
        }
        default:
          assertNever(msg, 'MidiPanel');
      }
    });

    this.panel.onDidDispose(() => {
      // The clock's controls go away with the panel, so the clock stops too.
      if (this.clock.running) this.sendClock({ action: 'stop', bpm: this.clock.bpm, target: 'uart' });
      this.msgDisposable?.dispose();
      this.msgDisposable = null;
      this.panel = null;
    });
  }

  dispose(): void {
    this.manager.off('message', this._onManagerMessage);
    this.msgDisposable?.dispose();
    this.msgDisposable = null;
    this.panel?.dispose();
    this.panel = null;
  }

  // Only whitelisted, type-checked fields are forwarded — msg originates
  // from the emulator's IPC socket (FR-IPC-2).
  private postMidiRx(msg: IpcMessage): void {
    const status = getNumber(msg, 'status');
    const data1 = getNumber(msg, 'data1');
    const data2 = getNumber(msg, 'data2');
    const channel = getNumber(msg, 'channel');
    const midiType = getNumber(msg, 'midiType');
    if (status === undefined || data1 === undefined || data2 === undefined
      || channel === undefined || midiType === undefined) return;
    this.panel?.webview.postMessage({ command: 'midiRx', status, data1, data2, channel, midiType });
  }

  // FR-MIDI-1: mirrors postMidiRx — same whitelisting (FR-IPC-2), the shim's
  // own SendMessage() outbound path instead of the inbound one.
  private postMidiTx(msg: IpcMessage): void {
    const status = getNumber(msg, 'status');
    const data1 = getNumber(msg, 'data1');
    const data2 = getNumber(msg, 'data2');
    const channel = getNumber(msg, 'channel');
    const midiType = getNumber(msg, 'midiType');
    if (status === undefined || data1 === undefined || data2 === undefined
      || channel === undefined || midiType === undefined) return;
    this.panel?.webview.postMessage({ command: 'midiTx', status, data1, data2, channel, midiType });
  }

  private html(): string {
    const nonce = randomBytes(16).toString('base64');
    const scriptUri = this.panel!.webview.asWebviewUri(
      vscode.Uri.joinPath(this.extensionUri, 'dist', 'webview', 'midi-webview.js'),
    ).toString();
    return buildHtml(nonce, scriptUri);
  }
}

export function buildHtml(nonce: string, scriptUri: string): string {
  return /* html */`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"/>
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline';"/>
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <title>Daisy MIDI</title>
  <style>
${themeCss({ surface: 'editor' })}
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { background: var(--ds-surface); color: var(--ds-text); font-family: monospace; font-size: 12px; display: flex; flex-direction: column; align-items: stretch; height: 100vh; gap: 8px; padding: 12px; }
    #keyboard { display: flex; height: 96px; gap: 2px; flex-shrink: 0; }
    .key { flex: 1; background: var(--ds-surface-raised); border: 1px solid var(--ds-border); border-radius: 0 0 4px 4px; cursor: pointer; user-select: none; }
    .key:active, .key.pressed { background: var(--ds-trace-in); }
    /* FR-MIDI-1: Program Change / Control Change sender — stacked below the
       keyboard, above the monitor (docs/mockups/m48-io-monitors.html Variant A). */
    #sender { flex-shrink: 0; border: 1px solid var(--ds-border); border-radius: 4px; padding: 8px; display: flex; flex-direction: column; gap: 6px; }
    .sender-row { display: flex; align-items: center; gap: 6px; }
    .sender-row label { width: 50px; color: var(--ds-text-muted); font-size: 10px; }
    .sender-row select, .sender-row input { background: var(--ds-input-bg); border: 1px solid var(--ds-border); color: var(--ds-input-fg); padding: 3px 5px; font-family: monospace; font-size: 11px; width: 64px; }
    .sender-row button { background: var(--ds-button-bg); border: 1px solid var(--ds-border); color: var(--ds-button-fg); padding: 3px 10px; border-radius: 2px; cursor: pointer; font-family: monospace; font-size: 10px; margin-left: auto; }
    .sender-row button:hover { background: var(--ds-button-hover-bg); }
    /* M103 (FR-MIDI-2): clock source box (docs/mockups/m103-midi-clock.html Variant B). */
    #clock { flex-shrink: 0; border: 1px solid var(--ds-border); border-radius: 4px; padding: 8px; display: flex; flex-direction: column; gap: 6px; }
    .box-title { font-size: 10px; color: var(--ds-text-muted); text-transform: uppercase; letter-spacing: .05em; display: flex; align-items: center; gap: 6px; }
    #clock-status { margin-left: auto; text-transform: none; letter-spacing: 0; }
    #clock-led { width: 8px; height: 8px; border-radius: 50%; background: var(--ds-border); display: inline-block; }
    #clock-led.run { background: var(--ds-trace-in); animation: ds-beat 0.5s steps(1) infinite; }
    @keyframes ds-beat { 50% { opacity: .25; } }
    .clock-unit { font-size: 10px; color: var(--ds-text-muted); }
    #clock .sender-row button { margin-left: 0; }
    #clock .sender-row button:disabled { opacity: .4; cursor: default; }
    #clock .sender-row button.active { outline: 1px solid var(--ds-focus); }
    #monitor { flex: 1; overflow-y: auto; border: 1px solid var(--ds-border); padding: 6px; font-size: 11px; }
    .monitor-row { white-space: pre; }
    .monitor-row.dir-rx { color: var(--ds-trace-in); }
    .monitor-row.dir-tx { color: var(--ds-trace-out); }
    #monitor-legend { flex-shrink: 0; display: flex; gap: 14px; font-size: 10px; color: var(--ds-text-muted); }
    #monitor-legend .sw { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 4px; }
    #monitor-legend .sw.rx { background: var(--ds-trace-in); } #monitor-legend .sw.tx { background: var(--ds-trace-out); }
    #monitor-legend label { display: flex; align-items: center; gap: 4px; margin-left: auto; cursor: pointer; }
  </style>
</head>
<body>
  <div id="keyboard"></div>
  <div id="sender">
    <div class="sender-row">
      <label>Program</label>
      <select id="pc-select"></select>
      <button id="pc-send">Send PC</button>
    </div>
    <div class="sender-row">
      <label>CC</label>
      <input id="cc-num" type="number" min="0" max="127" value="1"/>
      <input id="cc-val" type="number" min="0" max="127" value="64"/>
      <button id="cc-send">Send CC</button>
    </div>
  </div>
  <div id="clock">
    <div class="box-title"><span id="clock-led"></span>Clock<span id="clock-status">stopped</span></div>
    <div class="sender-row">
      <label>Tempo</label>
      <input id="clock-bpm" type="number" min="20" max="300" step="1" value="120"/>
      <span class="clock-unit">BPM · 24 PPQN</span>
    </div>
    <div class="sender-row">
      <label>Transport</label>
      <button id="clock-start">▶ Start</button>
      <button id="clock-continue">⏯ Continue</button>
      <button id="clock-stop" disabled>■ Stop</button>
    </div>
  </div>
  <div id="monitor"></div>
  <div id="monitor-legend"><span><span class="sw rx"></span>Rx</span><span><span class="sw tx"></span>Tx</span><label><input id="hide-rt" type="checkbox" checked/>Hide Clock &amp; Active Sensing</label></div>
  <script nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`;
}
