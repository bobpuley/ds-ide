import { describe, it, expect, vi, beforeEach } from 'vitest';
import { EventEmitter } from 'events';
import * as vscode from 'vscode';
import { MidiPanel, buildHtml } from '../../../webview/midi-panel';
import { EmulatorManager } from '../../../emulator/manager';

// M103 (FR-MIDI-2): the clock source controls of the MIDI panel.
function makeManager() {
  const em = new EventEmitter();
  return Object.assign(em, { sendMidiEvent: vi.fn(), sendMidiClock: vi.fn() }) as unknown as EmulatorManager
    & { sendMidiClock: ReturnType<typeof vi.fn> };
}

interface CreatedPanel {
  webview: { onDidReceiveMessage: ReturnType<typeof vi.fn>; postMessage: ReturnType<typeof vi.fn> };
  onDidDispose: ReturnType<typeof vi.fn>;
}

describe('MidiPanel clock (FR-MIDI-2)', () => {
  let manager: ReturnType<typeof makeManager>;
  let created: CreatedPanel;
  let send: (msg: unknown) => void;

  beforeEach(() => {
    vi.clearAllMocks();
    manager = makeManager();
    const panel = new MidiPanel({ fsPath: '/ext' } as unknown as vscode.Uri, manager);
    panel.show();
    const createMock = vscode.window.createWebviewPanel as ReturnType<typeof vi.fn>;
    created = createMock.mock.results[0]?.value as CreatedPanel;
    send = created.webview.onDidReceiveMessage.mock.calls[0]![0] as (msg: unknown) => void;
  });

  it('forwards a valid clock request to the emulator with target uart', () => {
    send({ command: 'midiClock', action: 'start', bpm: 100 });
    expect(manager.sendMidiClock).toHaveBeenCalledWith({ action: 'start', bpm: 100, target: 'uart' });
  });

  it('drops a malformed clock request', () => {
    send({ command: 'midiClock', action: 'start', bpm: 1000 });
    send({ command: 'midiClock', action: 'rewind', bpm: 120 });
    expect(manager.sendMidiClock).not.toHaveBeenCalled();
  });

  it('re-sends start after the emulator reconnects while the clock runs', () => {
    send({ command: 'midiClock', action: 'start', bpm: 90 });
    send({ command: 'midiClock', action: 'tempo', bpm: 110 });
    manager.sendMidiClock.mockClear();
    manager.emit('message', { type: 'protocolVersion', version: 2 });
    expect(manager.sendMidiClock).toHaveBeenCalledWith({ action: 'start', bpm: 110, target: 'uart' });
  });

  it('sends nothing on reconnect while the clock is stopped', () => {
    send({ command: 'midiClock', action: 'start', bpm: 90 });
    send({ command: 'midiClock', action: 'stop', bpm: 90 });
    manager.sendMidiClock.mockClear();
    manager.emit('message', { type: 'protocolVersion', version: 2 });
    expect(manager.sendMidiClock).not.toHaveBeenCalled();
  });

  it('tells a (re)loaded webview the clock state', () => {
    send({ command: 'midiClock', action: 'start', bpm: 133 });
    send({ command: 'webviewReady' });
    expect(created.webview.postMessage).toHaveBeenCalledWith({ command: 'clockState', running: true, bpm: 133 });
  });

  it('stops a running clock when the panel is closed', () => {
    send({ command: 'midiClock', action: 'start', bpm: 120 });
    manager.sendMidiClock.mockClear();
    const onDispose = created.onDidDispose.mock.calls[0]![0] as () => void;
    onDispose();
    expect(manager.sendMidiClock).toHaveBeenCalledWith({ action: 'stop', bpm: 120, target: 'uart' });
  });
});

describe('MIDI panel HTML clock controls (FR-MIDI-2)', () => {
  const html = buildHtml('nonce', 'script.js');
  it('has a Clock box with tempo, Start, Continue, Stop, beat LED and status', () => {
    for (const id of ['clock-bpm', 'clock-start', 'clock-continue', 'clock-stop', 'clock-led', 'clock-status']) {
      expect(html).toContain(`id="${id}"`);
    }
    expect(html).toMatch(/id="clock-bpm"[^>]*min="20"[^>]*max="300"/);
  });

  it('has a monitor filter for Clock and Active Sensing, on by default', () => {
    expect(html).toMatch(/id="hide-rt"[^>]*checked/);
    expect(html).toContain('Hide Clock &amp; Active Sensing');
  });

  it('has no UART/USB selector (both transports share one input)', () => {
    expect(html).not.toContain('clock-target');
  });
});
