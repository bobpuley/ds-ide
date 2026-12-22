import * as vscode from 'vscode';
import { randomBytes } from 'node:crypto';
import { EmulatorManager } from '../emulator/manager';
import { IpcMessage } from '../emulator/ipc-client';
import type { ExpanderState } from '../devices/codegen/tca9534';
import { startAudio, stopAudio } from '../commands/transport';
import { getBoolean, getNumber, narrowScopeCaptureRequest } from '../ipc/narrow';
import { formatEventDetail } from './scope/scope-events';
import { ScopeWebviewMessage } from './messages';
import { hasKnownCommand, assertNever } from './message-guard';
import { themeCss } from './theme/theme-css';
import { saveScopeFile } from './scope/scope-save';
import {
  GENERATORS, GENERATOR_DEFAULTS, clampParams, isGeneratorId, type GeneratorId, type GeneratorParams, type NoiseColor,
} from './scope/scope-generators';
import { CHIPS, chipLabel, defaultState, type ChipId } from './scope/scope-chips';
import { TIME_BASES_MS, DEFAULT_TIME_BASE_MS, TRACES } from './scope/scope-view';

// FR-EXT-33: see controls-editor-panel.ts's identical comment — the
// switch's `default: assertNever(...)` is the actual drift-detector; this
// Set only drives the runtime hasKnownCommand narrow.
const SCOPE_WEBVIEW_COMMANDS = new Set<ScopeWebviewMessage['command']>([
  'webviewReady', 'sine', 'generator', 'audioSource', 'pickWav', 'startAudio', 'stopAudio',
  'recordStart', 'recordStop', 'replayStart', 'outputVolume', 'saveSnapshot', 'exportCsv',
  'scopeCapture',
]);

export interface ControlsPlacement {
  id: string;
  pos: [number, number];
}

export interface ControlsConfig {
  controls: import('../controllers/controls-convention-parser').ConventionControl[];
  placements: ControlsPlacement[];
  missingBlock: boolean;
  /** FR-DEV-57: the placed TCA9534's card; absent when there is none. */
  expander?: ExpanderCardConfig;
}

export interface ExpanderCardConfig extends ExpanderState {
  /** Saved canvas position (controllers.yaml `expanders:`). */
  pos?: [number, number];
}

const PANEL_ID = 'daisy-scope';
const PANEL_TITLE = 'Daisy Scope';

export const SINE_DEFAULTS = { freq: 440, amplitude: 0.5 } as const;

export interface SineParams {
  freq: number;
  amplitude: number;
}

export type AudioInputSource = GeneratorId | 'live' | 'wav';

/** Remembered parameters of the generators other than Sine (Sine keeps its own state). */
export type GeneratorParamsMap = Partial<Record<Exclude<GeneratorId, 'sine'>, GeneratorParams>>;

export interface AudioSource {
  input: AudioInputSource;
  sampleRate: number;
  bufferSize: number;
  wavLoop: boolean;
  wavPath?: string;
}

export const AUDIO_SOURCE_DEFAULTS: AudioSource = {
  input: 'sine',
  sampleRate: 48000,
  bufferSize: 256,
  wavLoop: true,
  wavPath: '',
};

export type SineChangeHandler = (freq: number, amplitude: number) => void;
export type AudioSourceChangeHandler = (source: AudioSource) => void;
export type GeneratorChangeHandler = (kind: GeneratorId, params: GeneratorParams) => void;
export type PickWavHandler = () => void;
export type RecordStartHandler = () => void;
export type RecordStopHandler = () => void;
export type ReplayStartHandler = () => void;
export type OutputVolumeHandler = (volume: number) => void;
export type StopAudioHandler = () => void;

export class ScopePanel {
  private panel: vscode.WebviewPanel | null = null;
  private sineParams: SineParams = { ...SINE_DEFAULTS };
  private audioSource: AudioSource = { ...AUDIO_SOURCE_DEFAULTS };
  private generatorParams: GeneratorParamsMap = {};
  private msgDisposable: vscode.Disposable | null = null;
  private lastStatusMsg: IpcMessage | null = null;

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly manager: EmulatorManager,
    private readonly onSineChange?: SineChangeHandler,
    private readonly onAudioSourceChange?: AudioSourceChangeHandler,
    private readonly onPickWav?: PickWavHandler,
    private readonly onRecordStart?: RecordStartHandler,
    private readonly onRecordStop?: RecordStopHandler,
    private readonly onReplayStart?: ReplayStartHandler,
    private readonly onOutputVolume?: OutputVolumeHandler,
    private readonly onStopAudio?: StopAudioHandler,
    private readonly onGeneratorChange?: GeneratorChangeHandler,
  ) {
    manager.on('message', this._onManagerMessage);
  }

  private readonly _onManagerMessage = (msg: IpcMessage): void => {
    if (msg['type'] === 'scope') this.postScope(msg);
    if (msg['type'] === 'scope_capture') this.postScopeCapture(msg);
    if (msg['type'] === 'status') { this.lastStatusMsg = msg; this.postStatus(msg); }
    if (msg['type'] === 'event') this.postEvent(msg);
    if (msg['type'] === 'xrun') this.postXrun(msg);
    if (msg['type'] === 'latency') this.postLatency(msg);
    if (msg['type'] === 'led') this.postLed(msg);
    if (msg['type'] === 'spectrum') this.postSpectrum(msg);
    if (msg['type'] === 'replayDone') this.postReplayDone();
  };

  show(
    sineParams: SineParams = { ...SINE_DEFAULTS },
    audioSource: AudioSource = { ...AUDIO_SOURCE_DEFAULTS },
    generatorParams: GeneratorParamsMap = {},
  ): void {
    this.sineParams = sineParams;
    this.audioSource = audioSource;
    this.generatorParams = generatorParams;

    if (this.panel) {
      // Reveal only — reassigning webview.html would reload the page and
      // discard the scope/spectrum trace history already drawn there
      // (FR-QA-EXT-7). Post current state instead, the same way a freshly
      // loaded webview catches up via the 'webviewReady' handshake below.
      this.panel.reveal(vscode.ViewColumn.Two);
      if (this.lastStatusMsg) this.postStatus(this.lastStatusMsg);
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
      if (!hasKnownCommand<ScopeWebviewMessage>(raw, SCOPE_WEBVIEW_COMMANDS)) return;
      const msg = raw;
      switch (msg.command) {
        case 'webviewReady': {
          if (this.lastStatusMsg) this.postStatus(this.lastStatusMsg);
          break;
        }
        case 'sine': {
          const { freq, amplitude } = msg;
          if (typeof freq === 'number' && typeof amplitude === 'number') {
            this.sineParams = { freq, amplitude };
            this.manager.sendSine(freq, amplitude);
            this.onSineChange?.(freq, amplitude);
          }
          break;
        }
        case 'generator': {
          const params = narrowGeneratorParams(msg.params);
          if (isGeneratorId(msg.kind) && msg.kind !== 'sine' && params) {
            const clamped = clampParams(params);
            this.generatorParams = { ...this.generatorParams, [msg.kind]: clamped };
            this.manager.sendGenerator(msg.kind, clamped);
            this.onGeneratorChange?.(msg.kind, clamped);
          }
          break;
        }
        case 'audioSource': {
          const inputRaw = msg.input;
          const input: AudioInputSource | undefined =
            isGeneratorId(inputRaw) || inputRaw === 'live' || inputRaw === 'wav' ? inputRaw : undefined;
          const sampleRate = typeof msg.sampleRate === 'number' ? msg.sampleRate : undefined;
          const bufferSize = typeof msg.bufferSize === 'number' ? msg.bufferSize : undefined;
          const validSampleRates = [8000, 22050, 44100, 48000];
          const validBufferSizes = [64, 128, 256, 512];
          if (
            input && sampleRate && bufferSize &&
            validSampleRates.includes(sampleRate) &&
            validBufferSizes.includes(bufferSize)
          ) {
            this.audioSource = {
              ...this.audioSource,
              input,
              sampleRate,
              bufferSize,
              wavLoop: msg.wavLoop === true,
            };
            this.onAudioSourceChange?.(this.audioSource);
          }
          break;
        }
        case 'pickWav': {
          this.onPickWav?.();
          break;
        }
        case 'startAudio': {
          startAudio(this.manager);
          break;
        }
        case 'stopAudio': {
          stopAudio(this.manager);
          this._synthesizeStopped();
          this.onStopAudio?.();
          break;
        }
        case 'recordStart': {
          this.onRecordStart?.();
          break;
        }
        case 'recordStop': {
          this.onRecordStop?.();
          break;
        }
        case 'replayStart': {
          this.onReplayStart?.();
          break;
        }
        case 'outputVolume': {
          const vol = typeof msg.volume === 'number' ? msg.volume : undefined;
          if (vol !== undefined && vol >= 0 && vol <= 1) {
            this.manager.sendOutputVolume(vol);
            this.onOutputVolume?.(vol);
          }
          break;
        }
        case 'saveSnapshot': {
          if (typeof msg.pngBase64 === 'string') void saveScopeFile('png', msg.pngBase64);
          break;
        }
        case 'exportCsv': {
          if (typeof msg.csv === 'string') void saveScopeFile('csv', msg.csv);
          break;
        }
        case 'scopeCapture': {
          const req = narrowScopeCaptureRequest(msg);
          if (req) this.manager.sendScopeCapture(req);
          break;
        }
        default:
          assertNever(msg, 'ScopePanel');
      }
    });

    this.panel.onDidDispose(() => {
      this.msgDisposable?.dispose();
      this.msgDisposable = null;
      this.panel = null;
    });
  }

  notifyWavSelected(fileName: string, wavPath: string): void {
    this.audioSource = { ...this.audioSource, input: 'wav', wavPath };
    this.panel?.webview.postMessage({ command: 'wavSelected', name: fileName });
  }

  dispose(): void {
    this.manager.off('message', this._onManagerMessage);
    this.msgDisposable?.dispose();
    this.msgDisposable = null;
    this.panel?.dispose();
    this.panel = null;
  }

  private postScope(msg: IpcMessage): void {
    // out_r / step were validated by the IPC narrower (FR-SCI-2); absent on older emulators.
    this.panel?.webview.postMessage({
      command: 'scope', in: msg['in'], out: msg['out'],
      ...(msg['out_r'] !== undefined && { out_r: msg['out_r'] }),
      ...(msg['step'] !== undefined && { step: msg['step'] }),
    });
  }

  // Fields were validated by the IPC narrower (FR-SCI-14c).
  private postScopeCapture(msg: IpcMessage): void {
    this.panel?.webview.postMessage({
      command: 'scopeCapture', in: msg['in'], out: msg['out'], out_r: msg['out_r'],
      rate: msg['rate'], trigger: msg['trigger'],
    });
  }

  // Only whitelisted, type-checked fields are forwarded — msg originates from
  // the emulator's IPC socket and must never be spread verbatim into a
  // webview postMessage (FR-IPC-2).
  private postStatus(msg: IpcMessage): void {
    this.panel?.webview.postMessage({
      command: 'status',
      running: getBoolean(msg, 'running') ?? false,
      sampleRate: getNumber(msg, 'sampleRate'),
      blockSize: getNumber(msg, 'blockSize'),
    });
  }

  private postEvent(msg: IpcMessage): void {
    const detail = formatEventDetail({
      requestedFrames: getNumber(msg, 'requestedFrames'),
      actualFrames: getNumber(msg, 'actualFrames'),
      engineSampleRate: getNumber(msg, 'engineSampleRate'),
      deviceSampleRate: getNumber(msg, 'deviceSampleRate'),
    });
    this.panel?.webview.postMessage(
      detail === undefined ? { command: 'event', kind: msg['kind'] } : { command: 'event', kind: msg['kind'], detail },
    );
  }

  private postXrun(msg: IpcMessage): void {
    this.panel?.webview.postMessage({ command: 'xrun', count: msg['count'] });
  }

  private postLatency(msg: IpcMessage): void {
    this.panel?.webview.postMessage({ command: 'latency', estimatedMs: msg['estimatedMs'] });
  }

  private postLed(msg: IpcMessage): void {
    this.panel?.webview.postMessage({ command: 'led', gpioPin: msg['gpioPin'], lit: msg['lit'] });
  }

  private postSpectrum(msg: IpcMessage): void {
    this.panel?.webview.postMessage({
      command: 'spectrum',
      in_fft: msg['in_fft'],
      out_fft: msg['out_fft'],
      binHz: msg['binHz'],
    });
  }

  private postReplayDone(): void {
    this.panel?.webview.postMessage({ command: 'replayDone' });
  }

  notifyStopped(): void {
    this._synthesizeStopped();
  }

  private _synthesizeStopped(): void {
    const stopped: IpcMessage = { ...(this.lastStatusMsg ?? {}), type: 'status', running: false };
    this.lastStatusMsg = stopped;
    this.postStatus(stopped);
  }

  notifyRecordingState(recording: boolean, replaying: boolean, fileName?: string): void {
    this.panel?.webview.postMessage({ command: 'recordingState', recording, replaying, fileName });
  }

  private html(): string {
    const nonce = randomBytes(16).toString('base64');
    const scriptUri = this.panel!.webview.asWebviewUri(
      vscode.Uri.joinPath(this.extensionUri, 'dist', 'webview', 'scope-webview.js'),
    ).toString();
    return buildHtml(nonce, scriptUri, this.sineParams, this.audioSource, this.generatorParams);
  }
}

/** Webview-supplied generator parameters, or undefined unless every field has the right type. */
function narrowGeneratorParams(raw: unknown): GeneratorParams | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const r = raw as Record<string, unknown>;
  const nums = ['freq', 'amp', 'from', 'to', 'time', 'period'] as const;
  if (!nums.every(k => typeof r[k] === 'number' && Number.isFinite(r[k]))) return undefined;
  if (r['color'] !== 'white' && r['color'] !== 'pink') return undefined;
  return {
    freq: r['freq'] as number, amp: r['amp'] as number, color: r['color'] as NoiseColor,
    from: r['from'] as number, to: r['to'] as number, time: r['time'] as number, period: r['period'] as number,
  };
}

/** Parameter row of one generator other than Sine; shown only while it is selected (FR-GEN-2). */
function generatorGroupHtml(id: GeneratorId, selected: boolean, saved: GeneratorParams | undefined): string {
  const def = GENERATORS.find(g => g.id === id)!;
  const p = clampParams({ ...GENERATOR_DEFAULTS, ...saved });
  const fields = def.params.map(f => {
    const attrs = `data-gen="${id}" data-key="${f.key}"`;
    if (f.kind === 'choice') {
      const opts = f.options.map(o => `<option value="${o.value}" ${p.color === o.value ? 'selected' : ''}>${o.label}</option>`).join('');
      return `<label class="emu-field">${f.label} <select ${attrs}>${opts}</select></label>`;
    }
    if (f.key === 'amp') {
      return `<label class="emu-field">${f.label} <input type="range" ${attrs} min="${f.min}" max="${f.max}" step="${f.step}" value="${p.amp}"/> <span class="gen-val" data-val-for="${id}-amp">${p.amp.toFixed(2)}</span></label>`;
    }
    return `<label class="emu-field">${f.label} <input type="number" ${attrs} min="${f.min}" max="${f.max}" step="${f.step}" value="${p[f.key]}"/>${f.unit ? ` ${f.unit}` : ''}</label>`;
  }).join('\n      ');
  const hint = def.hint ? `<span class="gen-hint">${escHtml(def.hint)}</span>` : '';
  return `<span id="gen-${id}" class="emu-group ${selected ? '' : 'emu-hidden'}">
      ${fields}${fields && hint ? '\n      ' : ''}${hint}
    </span>`;
}

function buildEmulatorBarHtml(source: AudioSource, sine: SineParams, generators: GeneratorParamsMap): string {
  const freq      = Number(sine.freq)        || SINE_DEFAULTS.freq;
  const amplitude = Number(sine.amplitude)   || SINE_DEFAULTS.amplitude;
  const bufferSize = Number(source.bufferSize) || AUDIO_SOURCE_DEFAULTS.bufferSize;
  const wavLoop   = !!source.wavLoop;

  const isSine = source.input === 'sine';
  const isLive = source.input === 'live';
  const isWav  = source.input === 'wav';
  const bufSizes = [64, 128, 256, 512];
  const bufOptions = bufSizes.map(s =>
    `<option value="${s}" ${s === bufferSize ? 'selected' : ''}>${s}</option>`
  ).join('');
  const wavName = source.wavPath ? baseName(source.wavPath) : '';
  const genOptions = GENERATORS.map(g =>
    `<option value="${g.id}" ${source.input === g.id ? 'selected' : ''}>${g.label}</option>`).join('');
  const srcOptions = [
    `<optgroup label="Generators">${genOptions}</optgroup>`,
    `<optgroup label="External"><option value="live" ${isLive ? 'selected' : ''}>Live (mic)</option><option value="wav" ${isWav ? 'selected' : ''}>WAV</option></optgroup>`,
  ].join('');
  const genGroups = GENERATORS.filter(g => g.id !== 'sine')
    .map(g => generatorGroupHtml(g.id, source.input === g.id, generators[g.id as Exclude<GeneratorId, 'sine'>]))
    .join('\n    ');
  return `<div id="emulator-bar">
    <span class="emu-label">Input:</span>
    <select id="audio-source-select">${srcOptions}</select>
    <span class="emu-sep">|</span>
    <span id="sine-group" class="emu-group ${isSine ? '' : 'emu-hidden'}">
      <label class="emu-field">Freq <input type="number" id="sine-freq" min="20" max="20000" step="1" value="${freq}"/> Hz</label>
      <label class="emu-field">Amp <input type="range" id="sine-amp" min="0" max="1" step="0.01" value="${amplitude}"/>
        <span id="sine-amp-val">${amplitude.toFixed(2)}</span></label>
    </span>
    ${genGroups}
    <span id="wav-group" class="emu-group ${isWav ? '' : 'emu-hidden'}">
      <button id="wav-choose" type="button" class="emu-btn">Choose WAV…</button>
      <span id="wav-name" class="wav-name">${wavName ? escHtml(wavName) : 'no file'}</span>
      <label class="emu-field"><input type="checkbox" id="wav-loop" ${wavLoop ? 'checked' : ''}/> Loop</label>
    </span>
    <span id="buffer-group" class="emu-group ${isLive || isWav ? '' : 'emu-hidden'}">
      <label class="emu-field">Buffer <select id="buffer-size">${bufOptions}</select> samples</label>
    </span>
    <span id="latency-group" class="emu-group ${isLive ? '' : 'emu-hidden'}">
      <span id="latency-display" class="latency-text">latency: —</span>
    </span>
    <span class="emu-rec-sep">|</span>
    <span class="rec-label">Session:</span>
    <button id="rec-start-btn" class="rec-btn" type="button">&#9679;</button>
    <button id="rec-stop-btn"  class="rec-btn" type="button" disabled>&#9632;</button>
    <button id="replay-start-btn" class="rec-btn" type="button">&#9654; Replay file&hellip;</button>
    <span id="rec-filename" class="rec-filename"></span>
  </div>`;
}

/** One toolbar chip showing its default value; the webview script keeps it current (FR-SCI-15). */
function chipButton(id: ChipId): string {
  const chip = CHIPS.find(c => c.id === id)!;
  const label = chipLabel(chip, defaultState());
  return `<button type="button" class="chip" id="chip-${id}" data-chip="${id}" aria-haspopup="menu" aria-expanded="false" aria-label="${chip.name}: ${label}"><span class="chip-value">${label}</span></button>`;
}

function chipField(id: ChipId): string {
  const chip = CHIPS.find(c => c.id === id)!;
  return `<span class="emu-field">${chip.name} ${chipButton(id)}</span>`;
}

function baseName(p: string): string {
  const parts = p.split(/[\\/]/);
  return parts[parts.length - 1] || p;
}

function escHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function buildHtml(nonce: string, scriptUri: string, sine: SineParams, source: AudioSource, generators: GeneratorParamsMap): string {
  const audioSourceHtml = buildEmulatorBarHtml(source, sine, generators);
  const legendItems = TRACES.map(t =>
    `<button type="button" class="legend-item" data-trace="${t.id}" aria-pressed="true" title="Show / hide ${t.label}">` +
    `<svg width="26" height="8" aria-hidden="true"><line x1="0" y1="4" x2="26" y2="4" stroke="var(${t.cssVar})" stroke-width="2"` +
    `${t.dash.length ? ` stroke-dasharray="${t.dash.join(' ')}"` : ''}/></svg>${t.label}</button>`,
  ).join('');
  const meterRows = TRACES.map(t => `
      <div class="meter" data-meter="${t.id}">
        <div class="meter-name"><svg width="14" height="8" aria-hidden="true"><line x1="0" y1="4" x2="14" y2="4" stroke="var(${t.cssVar})" stroke-width="2"${t.dash.length ? ` stroke-dasharray="${t.dash.join(' ')}"` : ''}/></svg>${t.label}
          <button type="button" class="clip-chip" data-clip="${t.id}" title="Latched clip — click to clear">CLIP</button></div>
        <div class="meter-bar"><div class="meter-rms"></div><div class="meter-peak"></div><div class="meter-hold"></div></div>
        <div class="meter-scale"><span>−60</span><span>−20</span><span>0</span></div>
        <div class="meter-nums">pk <span class="meter-pk">−∞</span> dB<br>rms <span class="meter-rms-val">−∞</span> dB</div>
      </div>`).join('');
  const timeBaseOptions = TIME_BASES_MS.map(ms =>
    `<option value="${ms}"${ms === DEFAULT_TIME_BASE_MS ? ' selected' : ''}>${ms} ms/div</option>`,
  ).join('');
  return /* html */`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"/>
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline';"/>
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <title>Daisy Scope</title>
  <style>
${themeCss({ surface: 'editor' })}
    * { box-sizing: border-box; margin: 0; padding: 0; }
    /* Resting button border: --ds-border is too faint next to the selected state's focus-coloured
       border, which made unselected buttons look smaller than identical selected ones. */
    body { --ctl-line: 14px; --ds-control-border: color-mix(in srgb, var(--ds-text) 45%, transparent); background: var(--ds-surface); color: var(--ds-text); font-family: monospace; font-size: 12px; display: flex; flex-direction: column; height: 100vh; border: 1px solid var(--ds-border); }
    header { padding: 6px 12px; background: var(--ds-surface-raised); display: flex; align-items: center; gap: 16px; border-bottom: 1px solid var(--ds-border); flex-wrap: wrap; flex-shrink: 0; }
    #fidelity-caveat { font-size: 10px; color: var(--ds-text-muted); cursor: default; margin-left: auto; }
    #status-text { flex: 1; }
    .legend { display: flex; gap: 12px; }
    .legend-item { display: flex; align-items: center; gap: 5px; background: none; border: none; color: var(--ds-text); font-family: monospace; font-size: 12px; cursor: pointer; padding: 1px 2px; }
    .legend-item[aria-pressed="false"] { opacity: 0.4; text-decoration: line-through; }
    .legend-item:focus-visible { outline: 1px solid var(--ds-focus); }
    #vol-group { display: flex; align-items: center; gap: 6px; }
    #vol-label { color: var(--ds-text-muted); font-size: 11px; }
    #output-vol { width: 80px; cursor: pointer; accent-color: var(--ds-trace-in); }
    #vol-val { min-width: 30px; color: var(--ds-text); font-size: 11px; }
    #events-bar { display: flex; align-items: center; gap: 12px; padding: 3px 12px; min-height: 22px; background: var(--ds-surface-raised); border-bottom: 1px solid var(--ds-border); font-size: 11px; flex-shrink: 0; }
    #events { flex: 1; color: var(--ds-error); }
    #events-toggle { background: none; border: none; color: var(--ds-text-muted); font-family: monospace; font-size: 11px; cursor: pointer; }
    #events-toggle:hover { color: var(--ds-text); }
    #event-log { max-height: 120px; overflow-y: auto; background: var(--ds-surface); border-bottom: 1px solid var(--ds-border); font-size: 11px; flex-shrink: 0; }
    .event-row { display: flex; gap: 12px; padding: 2px 12px; }
    .event-time { color: var(--ds-text-muted); width: 64px; flex-shrink: 0; }
    .event-kind { color: var(--ds-error); min-width: 80px; }
    #scope-controls { display: flex; align-items: center; gap: 12px; padding: 4px 12px; background: var(--ds-surface-raised); border-bottom: 1px solid var(--ds-border); flex-shrink: 0; }
    .ctl-btn { display: inline-flex; align-items: center; background: var(--ds-input-bg); color: var(--ds-input-fg); border: 1px solid var(--ds-control-border); padding: 2px 8px; font-family: monospace; font-size: 11px; line-height: var(--ctl-line); white-space: nowrap; cursor: pointer; border-radius: 2px; }
    .ctl-btn:disabled { opacity: 0.4; cursor: default; }
    .btn-group { display: inline-flex; }
    .btn-group .ctl-btn:not(:first-child) { margin-left: -1px; border-top-left-radius: 0; border-bottom-left-radius: 0; }
    .btn-group .ctl-btn:not(:last-child) { border-top-right-radius: 0; border-bottom-right-radius: 0; }
    .ctl-btn:hover { background: var(--ds-hover-bg); }
    .ctl-btn[aria-pressed="true"] { background: var(--ds-button-bg); color: var(--ds-button-fg); border-color: var(--ds-focus); }
    .ctl-icon { padding: 2px 5px; }
    .ctl-icon svg { width: var(--ctl-line); height: var(--ctl-line); display: block; }
    /* Overlaid on the plot, not in the toolbar: its text changes on every mouse move, and
       in the toolbar it wrapped the other controls onto a second row on hover. */
    #cursor-readout { position: absolute; top: 4px; right: 8px; z-index: 1; padding: 2px 6px; border-radius: 2px; pointer-events: none;
                      font-size: 11px; color: var(--ds-text); white-space: pre; background: var(--ds-surface-raised); opacity: 0.92; }
    #cursor-readout:empty { display: none; }
    #scope { cursor: crosshair; }
    .chip { display: inline-flex; align-items: center; gap: 4px; background: var(--ds-input-bg); color: var(--ds-input-fg); border: 1px solid var(--ds-control-border); padding: 2px 8px; font-family: monospace; font-size: 11px; line-height: var(--ctl-line); white-space: nowrap; cursor: pointer; border-radius: 2px; }
    .chip::after { content: "▾"; font-size: 9px; }
    .chip:hover { background: var(--ds-hover-bg); }
    .chip.changed { color: var(--ds-warning-fg); }
    .chip.changed .chip-value::before { content: "● "; }
    .chip[aria-expanded="true"] { border-color: var(--ds-focus); }
    #chip-popover { position: fixed; z-index: 10; min-width: 120px; padding: 3px 0; background: var(--ds-dropdown-bg); color: var(--ds-dropdown-fg); border: 1px solid var(--ds-control-border); border-radius: 2px; box-shadow: 0 2px 8px var(--ds-shadow); font-family: monospace; font-size: 11px; }
    #chip-popover[hidden] { display: none; }
    .chip-group-title { padding: 3px 10px 1px; font-size: 10px; text-transform: uppercase; opacity: 0.7; }
    .chip-item { display: flex; align-items: center; gap: 6px; width: 100%; background: none; color: inherit; border: none; padding: 3px 10px; font-family: inherit; font-size: inherit; line-height: var(--ctl-line); text-align: left; white-space: nowrap; cursor: pointer; }
    .chip-item::before { content: ""; display: inline-block; width: 1em; }
    .chip-item[aria-checked="true"]::before { content: "✓"; }
    .chip-item:hover, .chip-item:focus-visible { background: var(--ds-hover-bg); outline: none; }
    .chip-item:disabled { opacity: 0.4; cursor: default; }
    #spectrum-controls { display: flex; align-items: center; gap: 8px; padding: 3px 12px; background: var(--ds-surface-raised); border-top: 1px solid var(--ds-border); flex-shrink: 0; }
    #rate-note { font-size: 11px; color: var(--ds-text-muted); white-space: nowrap; }
    #rate-note.low-res { color: var(--ds-warning-fg); }
    #scope-main { flex: 1; min-height: 0; }
    #plots { position: relative; flex: 1; min-width: 0; display: flex; flex-direction: column; }
    #meters { width: 132px; flex-shrink: 0; padding: 8px 10px; background: var(--ds-surface-raised); border-left: 1px solid var(--ds-border); overflow-y: auto; }
    #meters h3 { font-size: 10px; font-weight: normal; text-transform: uppercase; color: var(--ds-text-muted); margin-bottom: 8px; }
    .meter { margin-bottom: 12px; }
    .meter-name { display: flex; align-items: center; gap: 5px; margin-bottom: 3px; }
    .clip-chip { margin-left: auto; font-family: monospace; font-size: 9px; height: 15px; padding: 0 4px; background: none; color: var(--ds-text-muted); border: 1px solid var(--ds-border); border-radius: 2px; cursor: pointer; }
    .clip-chip.hit { background: var(--ds-error); color: var(--ds-surface); border-color: var(--ds-error); font-weight: bold; }
    .meter-bar { position: relative; height: 9px; background: var(--ds-grid); border: 1px solid var(--ds-border); }
    .meter-rms { position: absolute; left: 0; top: 0; bottom: 0; width: 0; background: var(--ds-ok); opacity: 0.75; }
    .meter-peak, .meter-hold { position: absolute; top: -1px; bottom: -1px; width: 2px; left: 0; }
    .meter-peak { background: var(--ds-text); }
    .meter-hold { background: var(--ds-warning-fg); }
    .meter-scale { display: flex; justify-content: space-between; font-size: 8px; color: var(--ds-text-muted); margin-top: 1px; }
    .meter-nums { font-size: 10px; color: var(--ds-text-muted); margin-top: 2px; line-height: 1.35; }
    .meter-nums span { color: var(--ds-text); }
    #meters-reset { margin-top: 8px; width: 100%; }
    canvas { display: block; width: 100%; }
    #scope { flex: 1; min-height: 0; }
    #spectrum { height: 140px; border-top: 1px solid var(--ds-border); background: var(--ds-surface); flex-shrink: 0; }
    #emulator-section { background: var(--ds-surface-raised); border-top: 1px solid var(--ds-border); flex-shrink: 0; }
    #emulator-bar { padding: 6px 12px; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .emu-label { color: var(--ds-text-muted); }
    #audio-source-select { background: var(--ds-input-bg); color: var(--ds-input-fg); border: 1px solid var(--ds-border); padding: 2px 6px; font-family: monospace; cursor: pointer; border-radius: 2px; }
    .emu-sep { color: var(--ds-border); user-select: none; }
    .emu-rec-sep { color: var(--ds-border); user-select: none; border-left: 1px solid var(--ds-border); height: 14px; margin: 0 4px; }
    .emu-group { display: inline-flex; align-items: center; gap: 6px; }
    .emu-hidden { display: none !important; }
    .emu-field { display: inline-flex; align-items: center; gap: 4px; }
    .emu-field input[type="number"] { width: 64px; background: var(--ds-input-bg); color: var(--ds-input-fg); border: 1px solid var(--ds-border); padding: 2px 4px; font-family: monospace; }
    .emu-field input[type="range"] { width: 90px; cursor: pointer; }
    .emu-field select { background: var(--ds-input-bg); color: var(--ds-input-fg); border: 1px solid var(--ds-border); padding: 2px 4px; font-family: monospace; cursor: pointer; }
    .gen-hint { color: var(--ds-text-muted); font-size: 11px; font-style: italic; }
    .emu-btn { background: var(--ds-button-bg); color: var(--ds-button-fg); border: 1px solid transparent; padding: 3px 8px; font-family: monospace; cursor: pointer; border-radius: 2px; }
    .emu-btn:hover { background: var(--ds-button-hover-bg); }
    .latency-text { color: var(--ds-text); }
    .wav-name { color: var(--ds-text); font-style: italic; max-width: 140px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .rec-label { color: var(--ds-text-muted); }
    .rec-btn { background: var(--ds-input-bg); color: var(--ds-input-fg); border: 1px solid var(--ds-border); padding: 3px 10px; font-family: monospace; font-size: 12px; cursor: pointer; border-radius: 2px; }
    .rec-btn:hover { background: var(--ds-hover-bg); }
    .rec-btn:disabled { opacity: 0.4; cursor: default; }
    #rec-start-btn { border-color: var(--ds-error); color: var(--ds-error); }
    #rec-start-btn:hover:not(:disabled) { background: var(--ds-hover-bg); }
    #rec-start-btn.recording { background: var(--ds-error); color: var(--ds-surface); border-color: var(--ds-error); animation: blink 1s step-end infinite; }
    @keyframes blink { 50% { opacity: 0.5; } }
    #replay-start-btn { border-color: var(--ds-ok); color: var(--ds-ok); }
    #replay-start-btn:hover:not(:disabled) { background: var(--ds-hover-bg); }
    #replay-start-btn.replaying { background: var(--ds-ok); color: var(--ds-surface); }
    .rec-filename { color: var(--ds-text); font-style: italic; font-size: 11px; max-width: 160px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .audio-btn { background: var(--ds-input-bg); color: var(--ds-input-fg); border: 1px solid var(--ds-border); padding: 3px 8px; font-family: monospace; font-size: 13px; cursor: pointer; border-radius: 2px; }
    .audio-btn:disabled { opacity: 0.35; cursor: default; }
    #btn-audio-start { border-color: var(--ds-ok); color: var(--ds-ok); }
    #btn-audio-start:not(:disabled):hover { background: var(--ds-hover-bg); }
    #btn-audio-stop  { border-color: var(--ds-error); color: var(--ds-error); }
    #btn-audio-stop:not(:disabled):hover  { background: var(--ds-hover-bg); }
    #getting-started { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; color: var(--ds-text-muted); padding: 32px; text-align: center; }
    #getting-started ol { text-align: left; padding-left: 20px; line-height: 2; }
    #getting-started code { background: var(--ds-input-bg); padding: 1px 4px; border-radius: 2px; color: var(--ds-text); }
  </style>
</head>
<body>
  <header>
    <span id="status-text">Deploy to start…</span>
    <span class="legend">${legendItems}</span>
    <span id="vol-group">
      <label id="vol-label" for="output-vol">Vol</label>
      <input type="range" id="output-vol" min="0" max="1" step="0.01" value="1"/>
      <span id="vol-val">1.00</span>
    </span>
    <button class="audio-btn" id="btn-audio-start" title="Start Audio" disabled>&#9654;</button>
    <button class="audio-btn" id="btn-audio-stop"  title="Stop Audio"  disabled>&#9632;</button>
    <span id="fidelity-caveat" title="Emulator approximates the Seed — not bit-exact, does not validate hardware CPU/RAM budget">&#x2139; Approx. Seed</span>
  </header>
  <div id="events-bar">
    <span id="events"></span>
    <button type="button" id="events-toggle" title="Show the event history">▸ history (0)</button>
  </div>
  <div id="event-log" style="display:none"></div>
  <div id="scope-controls" style="display:none">
    <label class="emu-field">Time <select id="timebase">${timeBaseOptions}</select></label>
    <button type="button" id="freeze-btn" class="ctl-btn" title="Freeze the display (Space)" aria-pressed="false" disabled>Freeze</button>
    <button type="button" id="single-btn" class="ctl-btn" title="Arm a single capture: freezes on the next trigger. With a Rising / Falling trigger the emulator captures the window at full rate, so short transients are caught; in Free-run it is best effort." aria-pressed="false" disabled>1× Single</button>
    ${chipField('gain')}
    ${chipField('scale')}
    ${chipField('trigger')}
    <span class="btn-group">
    <button type="button" id="snapshot-btn" class="ctl-btn ctl-icon" title="Save a PNG of the scope and spectrum" aria-label="Save snapshot (PNG)"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" aria-hidden="true"><rect x="1.5" y="4.5" width="13" height="9" rx="1.5"/><circle cx="8" cy="9" r="2.5"/><path d="M5.5 4.5l1-2h3l1 2"/></svg></button>
    <button type="button" id="export-btn" class="ctl-btn ctl-icon" title="Save the visible samples as CSV" aria-label="Export visible samples (CSV)"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2v8M4.5 7L8 10.5 11.5 7M2.5 13.5h11"/></svg></button>
    </span>
    <span id="rate-note"></span>
  </div>
  <div id="scope-main" style="display:none">
    <div id="plots">
      <span id="cursor-readout"></span>
      <canvas id="scope" style="display:none"></canvas>
      <div id="spectrum-controls">
        <span class="emu-label">Spectrum</span>
        ${chipButton('faxis')}
        ${chipButton('lmode')}
      </div>
      <canvas id="spectrum" style="display:none"></canvas>
    </div>
    <div id="meters">
      <h3>Levels</h3>${meterRows}
      <div class="meter-nums">headroom<br><span id="meter-headroom">—</span> dB</div>
      <button type="button" id="meters-reset" class="ctl-btn">Reset peaks</button>
    </div>
  </div>
  <div id="getting-started">
    <div>Open a libDaisy project, then:</div>
    <ol>
      <li><code>Daisy IDE: Build for Emulator</code></li>
      <li><code>Daisy IDE: Deploy to Emulator</code></li>
      <li><code>Daisy IDE: Start Audio</code></li>
    </ol>
    <div style="margin-top:8px;font-size:11px">Use <code>Deploy and Debug</code> to attach breakpoints.</div>
  </div>
  <div id="emulator-section">
    ${audioSourceHtml}
  </div>
  <div id="chip-popover" role="menu" hidden></div>
  <script nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`;
}
