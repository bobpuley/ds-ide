// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EventEmitter } from 'events';
import * as vscode from 'vscode';
import type { EmulatorManager } from '../../../emulator/manager';
import { ScopePanel } from '../../../webview/scope-panel';
import { GENERATORS } from '../../../webview/scope/scope-generators';

// FR-TEST-9: the real page script on the real page HTML, connected to the real
// ScopePanel. Stubbed: the VS Code API, the canvas context, and the canvas size and
// animation frames, which a simulated DOM does not have.

type Listener = (message: unknown) => void;

let emulator: EventEmitter;
let sourceChanged: ReturnType<typeof vi.fn>;
let drawnTexts: string[];
let pageListeners: AbortController;

const $ = <T extends HTMLElement = HTMLElement>(selector: string): T => {
  const found = document.querySelector<T>(selector);
  if (!found) throw new Error(`${selector} is not in the page`);
  return found;
};
const text = (selector: string): string => $(selector).textContent!.trim();

/** A canvas context that draws nothing and records the text of the latest scope redraw. */
function fakeContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const calls: Record<string, (...args: never[]) => unknown> = {
    clearRect: () => { if (canvas.id === 'scope') drawnTexts = []; },
    fillText: (label: string) => { if (canvas.id === 'scope') drawnTexts.push(label); },
    measureText: () => ({ width: 0 }),
  };
  return new Proxy({}, {
    get: (_target, name) => calls[String(name)] ?? (() => undefined),
    set: () => true,
  }) as CanvasRenderingContext2D;
}

/** Listeners the page puts on window and document go away with it, so each test has one page. */
function trackListeners(target: Window | Document): void {
  const add = target.addEventListener.bind(target) as (type: string, listener: unknown, options: object) => void;
  vi.spyOn(target, 'addEventListener').mockImplementation(((type: string, listener: unknown) =>
    add(type, listener, { signal: pageListeners.signal })) as never);
}

async function openPage(): Promise<void> {
  emulator = Object.assign(new EventEmitter(), {
    sendSine: vi.fn(), sendGenerator: vi.fn(), sendScopeCapture: vi.fn(), isConnected: true,
  });
  sourceChanged = vi.fn();
  const panel = new ScopePanel(
    { fsPath: '/ext' } as unknown as vscode.Uri, emulator as unknown as EmulatorManager,
    undefined, sourceChanged as never,
  );
  panel.show();
  const { webview } = vi.mocked(vscode.window.createWebviewPanel).mock.results.at(-1)!.value as {
    webview: { html: string; onDidReceiveMessage: ReturnType<typeof vi.fn>; postMessage: ReturnType<typeof vi.fn> };
  };
  const toExtension = webview.onDidReceiveMessage.mock.calls[0]![0] as Listener;
  webview.postMessage.mockImplementation((data: unknown) => window.dispatchEvent(new MessageEvent('message', { data })));

  const page = new DOMParser().parseFromString(webview.html, 'text/html');
  page.querySelectorAll('script').forEach((script) => script.remove()); // imported below instead
  document.body.innerHTML = page.body.innerHTML;
  // happy-dom selects the second option of every parsed list, whatever the HTML says.
  document.querySelectorAll('select').forEach((list) => {
    list.selectedIndex = Math.max(0, [...list.options].findIndex((option) => option.hasAttribute('selected')));
  });

  vi.stubGlobal('acquireVsCodeApi', () => ({ postMessage: toExtension, getState: vi.fn(), setState: vi.fn() }));
  vi.resetModules();
  await import('../../../webview/scope-webview');
  emulator.emit('message', { type: 'status', running: true, sampleRate: 48000, blockSize: 48 });
}

/** One scope message; each channel is silent except for one sample of the given level. */
function scope(levels: { in?: number; out?: number; out_r?: number } = {}): void {
  const channel = (level = 0): number[] => Object.assign(new Array<number>(256).fill(0), { 100: level });
  emulator.emit('message', {
    type: 'scope', in: channel(levels.in), out: channel(levels.out), out_r: channel(levels.out_r), step: 4,
  });
}

function select(selector: string, value: string): void {
  const field = $<HTMLSelectElement>(selector);
  field.value = value;
  expect(field.value).toBe(value); // the option exists
  field.dispatchEvent(new Event('change', { bubbles: true }));
}

function choose(chip: string, ...values: string[]): void {
  $(`#chip-${chip}`).click();
  for (const value of values) $(`#chip-popover .chip-item[data-value="${value}"]`).click();
}

beforeEach(async () => {
  vi.clearAllMocks();
  drawnTexts = [];
  pageListeners = new AbortController();
  trackListeners(window);
  trackListeners(document);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
    return fakeContext(this);
  } as never);
  vi.spyOn(HTMLCanvasElement.prototype, 'clientWidth', 'get').mockReturnValue(800);
  vi.spyOn(HTMLCanvasElement.prototype, 'clientHeight', 'get').mockReturnValue(300);
  vi.stubGlobal('requestAnimationFrame', (draw: () => void) => { draw(); return 1; });
  await openPage();
});

afterEach(() => {
  pageListeners.abort();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Scope page: clipping (FR-TEST-9)', () => {
  const lit = (): string[] =>
    [...document.querySelectorAll<HTMLElement>('.clip-chip.hit')].map((chip) => chip.dataset['clip']!);

  it('a full-scale sample in Out L lights the CLIP chip of Out L only, and it stays lit', () => {
    scope({ in: 0.5, out: 0.5, out_r: 0.5 });
    expect(lit()).toEqual([]);
    scope({ in: 0.5, out: 1, out_r: 0.5 });
    expect(lit()).toEqual(['l']);
    scope();
    expect(lit()).toEqual(['l']);
  });

  it('a click on a CLIP chip clears that chip', () => {
    scope({ out: 1.5, out_r: -1.5 });
    expect(lit()).toEqual(['l', 'r']);
    $('.clip-chip[data-clip="l"]').click();
    expect(lit()).toEqual(['r']);
    scope();
    expect(lit()).toEqual(['r']);
  });

  it('Reset peaks clears every CLIP chip', () => {
    scope({ in: 1, out: 1, out_r: 1 });
    expect(lit()).toEqual(['in', 'l', 'r']);
    $('#meters-reset').click();
    expect(lit()).toEqual([]);
  });

  it('a clip event shows in the events strip and in the history', () => {
    expect(text('#events')).toBe('');
    expect(text('#events-toggle')).toContain('history (0)');
    emulator.emit('message', { type: 'event', kind: 'clip' });
    expect(text('#events')).toBe('⚠ CLIP');
    expect(text('#events-toggle')).toContain('history (1)');
    $('#events-toggle').click();
    expect($('#event-log').style.display).toBe('block');
    expect([...document.querySelectorAll('#event-log .event-kind')].map((kind) => kind.textContent)).toEqual(['CLIP']);
  });
});

describe('Scope page: generators leave the Scope settings alone (FR-GEN-5, FR-TEST-9)', () => {
  /** What the toolbar shows, and what the plot is really drawn with. */
  const settings = (): Record<string, unknown> => {
    scope(); // silent, so the armed trigger draws "no trigger"
    return {
      time: $<HTMLSelectElement>('#timebase').value,
      gain: text('#chip-gain'), scale: text('#chip-scale'), trigger: text('#chip-trigger'),
      plot: [...drawnTexts],
    };
  };

  it.each(GENERATORS.map((g) => g.id))('selecting %s changes none of Time, Gain, Scale and Trigger', (id) => {
    if (id === 'sine') select('#audio-source-select', 'noise'); // Sine is the initial input
    const defaults = settings();
    expect(defaults).toMatchObject({ time: '2', gain: '×1', scale: 'Linear', trigger: 'Free' });
    select('#timebase', '5');
    choose('gain', '4');
    choose('scale', 'db');
    choose('trigger', 'rise', 'l');
    const chosen = settings();
    expect(chosen).toMatchObject({ time: '5', gain: '×4', scale: 'dBFS', trigger: '↗ L' });
    for (const key of Object.keys(defaults)) expect(chosen[key], key).not.toEqual(defaults[key]);
    expect(chosen['plot']).toEqual(expect.arrayContaining(['×4', 'no trigger — waiting…']));

    select('#audio-source-select', id);

    expect(sourceChanged).toHaveBeenLastCalledWith(expect.objectContaining({ input: id }));
    expect(settings()).toEqual(chosen);
  });
});
