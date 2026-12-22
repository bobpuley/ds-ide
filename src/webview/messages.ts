// Shared host <-> webview message protocol (FR-IPC-6). Type-only exports —
// safe to import from both the extension host (Node) and webview (browser)
// bundles since nothing here has a runtime footprint.
import type { ConventionControl } from '../controllers/controls-convention-parser';
import type { ControllerConfig } from '../controllers/controller-config';
import type { WiredPin, DeviceType } from '../wiring/wiring-panel';
import type { ControlsPlacement } from './scope-panel';
import type { PeripheralDisplayState } from '../wiring/peripheral-state';
import type { SdEntry } from './sd-viewer';
import type { ExpanderChange } from '../devices/codegen/tca9534';
import type { ExpanderCardConfig } from './scope-panel';
import type { GeneratorId, GeneratorParams } from './scope/scope-generators';

// ── Daisy Scope panel ────────────────────────────────────────────────────

export type ScopeHostMessage =
  | { command: 'scope'; in: number[]; out: number[]; out_r?: number[]; step?: number }
  | { command: 'scopeCapture'; in: number[]; out: number[]; out_r: number[]; rate: number; trigger: number }
  | { command: 'status'; running: boolean; sampleRate?: number; blockSize?: number }
  | { command: 'wavSelected'; name: string }
  | { command: 'event'; kind: string; detail?: string }
  | { command: 'xrun'; count: number }
  | { command: 'latency'; estimatedMs?: number }
  | { command: 'led'; gpioPin: number; lit: boolean }
  | { command: 'spectrum'; in_fft: number[]; out_fft: number[]; binHz: number }
  | { command: 'recordingState'; recording: boolean; replaying: boolean; fileName?: string | null }
  | { command: 'replayDone' };

export type ScopeWebviewMessage =
  | { command: 'webviewReady' }
  | { command: 'sine'; freq: number; amplitude: number }
  | { command: 'generator'; kind: GeneratorId; params: GeneratorParams }
  | { command: 'audioSource'; input: GeneratorId | 'live' | 'wav'; sampleRate: number; bufferSize: number; wavLoop: boolean }
  | { command: 'pickWav' }
  | { command: 'startAudio' }
  | { command: 'stopAudio' }
  | { command: 'recordStart' }
  | { command: 'recordStop' }
  | { command: 'replayStart' }
  | { command: 'outputVolume'; volume: number }
  // FR-SCI-12: snapshot (base64 PNG) and sample export (CSV text), saved by the extension host.
  | { command: 'saveSnapshot'; pngBase64: string }
  | { command: 'exportCsv'; csv: string }
  // FR-SCI-14c: arm / cancel one emulator-side full-rate capture.
  | { command: 'scopeCapture'; action?: string; source?: string; edge?: string; level?: number };

// ── OLED viewer panel (FR-DEV-15) ────────────────────────────────────────

export type OledHostMessage =
  | { command: 'oledFrame'; data: string }
  | { command: 'oledBus'; bus: string | null };

export type OledWebviewMessage =
  | { command: 'webviewReady' };

// ── MIDI panel (FR-DEV-18) ───────────────────────────────────────────────

// Relays the shim's parsed-event confirmation (emulator/runtime/ipc_server.cpp's
// `midiRx` message, and the shim's own SendMessage()-driven `midiTx` message —
// FR-MIDI-1) for the monitor — `midiType` is daisy::MidiMessageType's
// value in libDaisy v9 order (see midi-monitor.ts MIDI_MESSAGE_TYPE_NAMES).
export type MidiHostMessage =
  | { command: 'midiRx'; status: number; data1: number; data2: number; channel: number; midiType: number }
  | { command: 'midiTx'; status: number; data1: number; data2: number; channel: number; midiType: number }
  // M103 (FR-MIDI-2): the clock state the host last sent, for a (re)loaded webview.
  | { command: 'clockState'; running: boolean; bpm: number };

export type MidiWebviewMessage =
  | { command: 'webviewReady' }
  | { command: 'noteOn'; note: number; velocity: number }
  | { command: 'noteOff'; note: number; velocity: number }
  | { command: 'programChange'; program: number }
  | { command: 'controlChange'; controller: number; value: number }
  // M103 (FR-MIDI-2): clock source command, validated by narrowMidiClockRequest.
  | { command: 'midiClock'; action: string; bpm: number };

// ── Controls Editor ──────────────────────────────────────────────────────

export type ControlsHostMessage =
  | { command: 'controlsConfig'; controls: ConventionControl[]; placements: ControlsPlacement[]; missingBlock: boolean; expander?: ExpanderCardConfig }
  | { command: 'status'; running: boolean; sampleRate?: number; blockSize?: number }
  | { command: 'editorLoad'; cfg: ControllerConfig }
  | { command: 'led'; gpioPin: number; lit: boolean }
  | { command: 'rgbLed'; gpioPin: number; r: number; g: number; b: number }
  // FR-SD-1: `enabled` gates the whole accordion section; `entries` is the
  // root-level listing, re-read from disk on webview focus/explicit refresh
  // (not cached the way editorLoad/controlsConfig are — see FR-CE-1's note
  // on why this path deliberately doesn't share that cache).
  | { command: 'sdCardEnabled'; enabled: boolean }
  | { command: 'sdContents'; entries: SdEntry[] }
  | { command: 'sdPreview'; name: string; content: string | null }
  // FR-CE-2: `oledEnabled` gates the docked strip's visibility and carries
  // the bus label for its footer (mirrors sdCardEnabled's gating role);
  // `oledFrame` carries the live framebuffer, same wire shape OledHostMessage
  // uses for the standalone panel.
  | { command: 'oledEnabled'; enabled: boolean; bus: string | null }
  | { command: 'oledFrame'; data: string };

export type ControlsWebviewMessage =
  | { command: 'webviewReady' }
  | { command: 'editorSave'; cfg: ControllerConfig }
  | { command: 'pot'; channel: number; value: number }
  | { command: 'button'; gpioPin: number; pressed: boolean }
  | { command: 'toggle'; gpioPin: number; position: number }
  | { command: 'encoder'; gpioPin: number; position: number }
  | { command: 'sdRefresh' }
  | { command: 'sdPreview'; name: string }
  // FR-CE-2: "show in separate view" — opens today's standalone OledPanel
  // unchanged, same target the Wiring Editor's View button opens.
  | { command: 'oledPopOut' }
  // FR-RCH-2: the empty-canvas "Open Wiring Editor" button.
  | { command: 'focusWiring' };

// ── Wiring Editor ────────────────────────────────────────────────────────

export type WiringHostMessage =
  | { command: 'wiredPins'; pins: WiredPin[] }
  | { command: 'peripherals'; peripherals: PeripheralDisplayState[] };

export type WiringWebviewMessage =
  // FR-UDM-8: `replace` names the occupants a conflict drop removes; the
  // host removes them and adds the new device in one WorkspaceEdit.
  | { command: 'wirePin'; pinNumber: number; deviceType: DeviceType; id: string; replace?: string[] }
  | { command: 'unwirePin'; pinNumber: number; id: string }
  // FR-UDM-9: re-place a wired control from `pinNumber`, keeping its id;
  // `replace` as for wirePin (FR-UDM-8).
  | { command: 'moveControl'; id: string; pinNumber: number; replace?: string[] }
  // FR-UDM-7: `bus` is the lane a drop landed on; omitted, the host uses
  // the peripheral's current/default bus. FR-DEV-57: `address` is the I2C
  // address chosen in the placement popover.
  | { command: 'setPeripheralEnabled'; peripheralId: string; enabled: boolean; bus?: string; address?: number; replace?: string[] }
  // FR-DEV-57: the placed TCA9534 popover — a new address, or one pin's direction.
  | { command: 'setExpander'; change: ExpanderChange }
  | { command: 'viewPeripheral'; peripheralId: string }
  // FR-UDM-4: the device popover's "Reveal in code" — `id` is a control's
  // instance id or a peripheral's registry id.
  | { command: 'revealInCode'; id: string }
  // FR-DEV-48: the placed RGB LED popover's polarity choice (true = common anode).
  | { command: 'setRgbLedPolarity'; id: string; invert: boolean };
