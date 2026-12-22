import { randomBytes } from 'node:crypto';
import { PIN_DEFS } from '../devices/pin-table.gen';
import type { PinDef } from '../devices/pin-table.gen';
import { REGISTRY, wiredControlIds, accentVar } from '../devices/registry';
import { resolveDeviceBusFootprint } from '../devices/attachment';
import { peripheralIds } from './peripheral-state';
import { candidateBusesFor } from './conflict-remedy';
import { escapeHtml } from '../webview/html-safe';
import { deviceIconSvg } from './device-icons';
import { BOARD_ART_CSS } from './board-art';
import { themeCss } from '../webview/theme/theme-css';
import type { DeviceType } from '../devices/registry';
import type { ExpanderChange } from '../devices/codegen/tca9534';
import type { PeripheralDisplayState } from './peripheral-state';
import { safeJson } from '../webview/html-safe';

export type { DeviceType };
export type { PeripheralDisplayState };

export interface WiredPin {
  pinNumber: number;
  deviceType: DeviceType;
  id: string;
  /** FR-DEV-48: an RGB LED's `invert` (common anode), read back from its Init line. */
  invert?: boolean;
}

export type WirePinHandler   = (pin: WiredPin, replace?: string[]) => Promise<void>;
export type UnwirePinHandler = (pinNumber: number, id: string) => Promise<void>;
export type SetPeripheralEnabledHandler = (
  peripheralId: string, enabled: boolean, bus?: string, replace?: string[], address?: number,
) => Promise<void>;
// FR-DEV-57: rewrites the placed TCA9534's address or one pin's direction in its init lines.
export type SetExpanderHandler = (change: ExpanderChange) => Promise<void>;
// FR-DEV-15: opens or reveals a peripheral's live view (today: only oled has one).
export type ViewPeripheralHandler = (peripheralId: string) => void;
// FR-UDM-9: re-places a wired control from `pinNumber`, keeping its id.
export type MoveControlHandler = (id: string, pinNumber: number, replace?: string[]) => Promise<void>;
// FR-UDM-4: reveals a placed device's generated declaration in the effect source.
export type RevealInCodeHandler = (id: string) => Promise<void>;
// FR-DEV-48: rewrites RGB LED `id`'s Init line with `invert` (true = common anode).
export type SetRgbLedPolarityHandler = (id: string, invert: boolean) => Promise<void>;

// FR-UDM-6: lives in wired-pin-state.ts (pure, browser-safe) so
// drop-targets.ts can share it; re-exported here for existing importers.
export { expandToWiredPins } from './wired-pin-state';

// Daisy Seed pin definitions for the schematic SVG — generated from
// resources/Daisy_Seed_Rev4_Pinout.csv, see src/devices/pin-table.gen.ts.
export { PIN_DEFS };
export type { PinDef };

// ── HTML builder ─────────────────────────────────────────────────────────────


// FR-DEV-2: one CSS rule per pin-attached registry entry, so adding a device
// changes what's generated here without editing this file again.
function pinDeviceCssRules(): string {
  return wiredControlIds()
    .map(id => {
      const d = REGISTRY[id]!;
      return `    .pin-${id}    circle { fill: ${d.pinFill}; stroke: ${accentVar(id)}; stroke-width: 2; }`;
    })
    .join('\n');
}

// FR-UDM-5: the attachment requirement shown under a palette chip, derived
// from the registry alone — e.g. "ADC pin", "3 pins (R·G·B)", "SPI1 / I2C1".
// A zero-pin bus (midiUsb's INTERNAL) is the micro-USB connector.
export function paletteRequirement(id: string): string {
  const d = REGISTRY[id];
  if (!d) return '';
  if (d.attachmentKind === 'pin') return d.pinRequires ? `${d.pinRequires.toUpperCase()} pin` : 'any GPIO pin';
  if (d.attachmentKind === 'pins') {
    const slots = d.pinSlots ? ` (${d.pinSlots.join('·')})` : '';
    return `${d.pinCount ?? 1} pins${slots}`;
  }
  return candidateBusesFor(id)
    .map(bus => (resolveDeviceBusFootprint(id, bus).length === 0 ? 'USB port' : bus))
    .join(' / ');
}

// An icon tile (docs/mockups/v22-unified-device-model_alt1.html): device
// icon, uppercase name, requirement, and the registry accent as underline /
// hover border. `data-tip` feeds the editor tooltip on the collapsed rail.
function paletteChipHtml(id: string): string {
  const d = REGISTRY[id]!;
  const label = escapeHtml(d.label);
  const req = escapeHtml(paletteRequirement(id));
  // Only a peripheral is ever "placed" as a whole (one instance per type);
  // wiring-webview.ts toggles `.placed` from the live peripheral state.
  const badge = d.attachmentKind === 'bus' || d.attachmentKind === 'connector'
    ? '<span class="badge">✓</span>'
    : '';
  return `        <div class="device-chip" data-device="${escapeHtml(id)}" style="--accent: ${escapeHtml(accentVar(id))}" data-tip="${label} — ${req}">`
    + `${deviceIconSvg(id, accentVar(id))}<div class="name">${label}</div><div class="meta">${req}</div>${badge}</div><!-- /chip -->`;
}

// FR-WLG-1: one entry per resting pin state the board draws. `classes` are the
// pin's own CSS classes, so a swatch can never drift from the real colours;
// `sample` is an optional text sample (the ADC pins' A-label) so the entry is
// recognisable without relying on colour.
export interface LegendEntry {
  classes: string[];
  label: string;
  sample?: string;
}

export function legendEntries(): LegendEntry[] {
  return [
    { classes: ['pin-unassigned'], label: 'Free pin' },
    { classes: ['pin-unassigned'], label: 'Free ADC input (pots)', sample: 'A0' },
    ...wiredControlIds().map(id => ({ classes: [`pin-${id}`], label: `${REGISTRY[id]!.label} wired` })),
    { classes: ['pin-bus'], label: 'Bus peripheral pin (SPI / I²C / UART)' },
    { classes: ['pin-power'], label: 'Power / not assignable' },
  ];
}

function legendHtml(): string {
  const items = legendEntries().map(e => {
    const sample = e.sample ? `<text x="9" y="13" class="a-label legend-sample">${e.sample}</text>` : '';
    const cx = e.sample ? 30 : 9;
    return `      <li><svg width="${e.sample ? 44 : 18}" height="18" aria-hidden="true">${sample}<g class="pin-dot ${e.classes.join(' ')}"><circle cx="${cx}" cy="9" r="5"/></g></svg><span>${e.label}</span></li>`;
  });
  return `  <details id="legend" open>
    <summary>Legend</summary>
    <ul>
${items.join('\n')}
    </ul>
  </details>`;
}

// FR-UDM-5: one palette for all devices, generated from REGISTRY and grouped
// Controls / Peripherals, so a new registry entry appears with no edit here.
function devicePaletteHtml(): string {
  return `  <div id="palette-col">
    <div id="palette-head"><span class="pal-title">Devices</span><button id="palette-toggle" type="button" title="Collapse palette">◀</button></div>
    <div id="palette">
      <div class="pal-grp">Controls</div>
      <div class="pal-grid">
${wiredControlIds().map(paletteChipHtml).join('\n')}
      </div>
      <div class="pal-sep"></div>
      <div class="pal-grp">Peripherals · one each</div>
      <div class="pal-grid">
${peripheralIds().map(paletteChipHtml).join('\n')}
      </div>
    </div>
  </div><!-- /palette -->`;
}

export function buildHtml(
  wiredPins: WiredPin[],
  peripherals: PeripheralDisplayState[],
  nonce: string,
  scriptUri: string,
): string {
  return /* html */`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"/>
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline';"/>
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <title>Daisy Seed Wiring</title>
  <style>
${themeCss({ surface: 'sidebar' })}
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { background: var(--ds-surface); color: var(--ds-text); font-family: monospace; font-size: 12px;
           display: flex; flex-direction: column; height: 100vh; }
    h1 { padding: 8px 14px; font-size: 13px; color: var(--ds-text); background: var(--ds-surface-raised);
         border-bottom: 1px solid var(--ds-border); flex-shrink: 0; }
    #hint { padding: 4px 14px 6px; font-size: 11px; color: var(--ds-text-muted); background: var(--ds-surface-raised);
            border-bottom: 1px solid var(--ds-border); flex-shrink: 0; }
    #legend { padding: 4px 14px 6px; font-size: 10px; color: var(--ds-text-muted); background: var(--ds-surface-raised);
              border-bottom: 1px solid var(--ds-border); flex-shrink: 0; }
    #legend summary { cursor: pointer; }
    #legend ul { list-style: none; display: flex; flex-wrap: wrap; gap: 2px 14px; padding-top: 4px; }
    #legend li { display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; }
    #legend .legend-sample { font-size: 9px; }
    #main { flex: 1; display: flex; min-height: 0; }
    #svg-wrap { flex: 1; overflow: auto; padding: 16px; display: flex; justify-content: center; align-items: flex-start; }
    /* FR-THM-4: the board drawing keeps its colours; its frame follows the theme. */
    #board-frame { max-width: 592px; width: 100%; padding: 12px; background: transparent; border: none; }
    /* Device palette (FR-UDM-5) — icon tiles per docs/mockups/v22-unified-device-model_alt1.html;
       collapsible to a rail of small, still-draggable icons */
    #palette-col { width: 176px; flex-shrink: 0; overflow: auto; padding: 8px; border-right: 1px solid var(--ds-border); background: var(--ds-surface); }
    #palette-head { display: flex; align-items: center; gap: 6px; margin-bottom: 4px; }
    .pal-title { font-size: 11px; color: var(--ds-text-muted); }
    #palette-toggle { margin-left: auto; background: var(--ds-input-bg); border: 1px solid var(--ds-border); color: var(--ds-input-fg); width: 20px; height: 20px;
                      border-radius: 2px; cursor: pointer; font-family: monospace; font-size: 10px; line-height: 1; }
    #palette-toggle:hover { background: var(--ds-hover-bg); }
    .pal-grp { font-size: 9px; color: var(--ds-text-muted); margin: 10px 0 6px; letter-spacing: 1px; text-transform: uppercase; }
    .pal-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
    .pal-sep { display: none; border-top: 1px solid var(--ds-border); margin: 8px 2px; }
    .device-chip { position: relative; display: flex; flex-direction: column; align-items: center; gap: 4px;
                   padding: 8px 4px 7px; border-radius: 8px; border: 1px solid var(--ds-border); background: var(--ds-surface-raised);
                   cursor: grab; user-select: none; touch-action: none;
                   transition: background .15s, border-color .15s, transform .15s, box-shadow .15s; }
    .device-chip::after { content: ''; position: absolute; left: 22%; right: 22%; bottom: 2px; height: 2px; border-radius: 2px;
                          background: var(--accent); opacity: .75; }
    .hatch-a { fill: var(--ds-warning-bg); }
    .hatch-b { fill: var(--ds-warning-fg); fill-opacity: .45; }
    .device-chip:hover { background: var(--ds-hover-bg); border-color: var(--accent); transform: translateY(-2px); box-shadow: 0 4px 12px var(--ds-shadow); }
    .device-chip:active { transform: translateY(0); }
    .device-chip.dragging { opacity: .35; }
    .device-chip svg.icon { width: 40px; height: 40px; filter: drop-shadow(0 2px 4px var(--ds-shadow)); pointer-events: none; }
    .device-chip .name { font-size: 9px; color: var(--ds-text-muted); letter-spacing: 1px; text-transform: uppercase; white-space: nowrap; }
    .device-chip:hover .name { color: var(--ds-text); }
    .device-chip .meta { font-size: 8px; color: var(--ds-text-muted); text-align: center; line-height: 1.2; }
    .device-chip .badge { display: none; position: absolute; top: 3px; right: 5px; font-size: 10px; color: var(--ds-ok); }
    .device-chip.placed { opacity: .5; }
    .device-chip.placed .badge { display: block; }
    #palette-col.collapsed { width: 44px; padding: 8px 4px; }
    #palette-col.collapsed .pal-title,
    #palette-col.collapsed .pal-grp,
    #palette-col.collapsed .device-chip .name,
    #palette-col.collapsed .device-chip .meta { display: none; }
    #palette-col.collapsed #palette-toggle { margin: 0 auto; }
    #palette-col.collapsed .pal-grid { grid-template-columns: 1fr; gap: 4px; }
    #palette-col.collapsed .pal-sep { display: block; }
    #palette-col.collapsed .device-chip { padding: 5px 0 6px; }
    #palette-col.collapsed .device-chip svg.icon { width: 28px; height: 28px; }
    #palette-col.collapsed .device-chip .badge { top: 0; right: 1px; font-size: 9px; }
    #ghost .lbl { display: flex; align-items: center; gap: 6px; }
    #ghost .lbl svg { width: 20px; height: 20px; }
    svg { max-width: 560px; width: 100%; }
    /* Pin dots — free pins are grey and inert (FR-UDM-10); only a placed
       device's pins react to the pointer (click: popover, drag: move). */
    .pin-dot:not(.pin-unassigned) { cursor: pointer; }
    .pin-dot:not(.pin-unassigned):hover circle { stroke: var(--ds-focus); stroke-width: 2; }
    .pin-unassigned circle { fill: var(--ds-input-bg); stroke: var(--ds-border); stroke-width: 1; }
${pinDeviceCssRules()}
    .pin-power  circle { fill: var(--ds-surface); stroke: var(--ds-border); stroke-width: 1; }
    .conn { stroke: var(--ds-border); stroke-width: 1; }
    .conn-fixed { stroke-opacity: .5; }
    /* A bus peripheral's occupied pins (FR-DEV-11/12). */
    .pin-bus circle { fill: var(--ds-warning-bg); stroke: var(--ds-warning-fg); stroke-width: 2; }
    /* Bus bracket and tooltip (FR-DEV-12) */
    .bus-grp { cursor: pointer; }
    .bus-bracket { stroke: var(--ds-warning-fg); stroke-width: 1.5; fill: none; }
    .bus-grp:hover .bus-bracket { stroke-width: 2.5; }
    .bus-bracket-label { font-size: 9px; fill: var(--ds-warning-fg); font-family: monospace; }
    .bracket-hit { fill: transparent; }
    #tooltip { position: fixed; display: none; background: var(--ds-surface-raised); border: 1px solid var(--ds-border);
               border-radius: 3px; padding: 4px 8px; font-size: 11px; color: var(--ds-text);
               pointer-events: none; z-index: 400; white-space: nowrap; font-family: monospace; }
    /* Pin-hover popover (FR-WE-15): primary + alternate functions. Never
       interactive, so it can't swallow the pointer from the pin or a drag. */
    #pin-popover { position: fixed; display: none; z-index: 350; max-width: 340px; padding: 8px 10px;
                   background: var(--ds-surface-raised); color: var(--ds-text); border: 1px solid var(--ds-border);
                   border-radius: 3px; box-shadow: 0 4px 14px var(--ds-shadow); font-size: 11px; font-family: monospace;
                   pointer-events: none; }
    #pin-popover .pp-title { display: flex; gap: 8px; align-items: baseline; font-size: 12px; margin-bottom: 4px; }
    #pin-popover .pp-stm { color: var(--ds-text-muted); font-size: 10px; }
    #pin-popover .pp-owner { margin: 0 0 6px; padding: 3px 6px; border-left: 3px solid var(--ds-warning-fg); background: var(--ds-warning-bg); }
    #pin-popover .pp-note { color: var(--ds-text-muted); }
    #pin-popover .pp-grp { margin-top: 4px; }
    #pin-popover .pp-lbl { display: inline-block; width: 64px; color: var(--ds-text-muted); font-size: 9px; text-transform: uppercase; }
    #pin-popover .pp-chip { display: inline-block; margin: 1px 3px 1px 0; padding: 0 6px; border: 1px solid var(--ds-border); border-radius: 9px; }
    #pin-popover .pp-chip.in-use { border-color: var(--ds-warning-fg); background: var(--ds-warning-bg); color: var(--ds-warning-fg); }
    /* One popover for every placed device (FR-UDM-3) */
    #device-popover { position: fixed; display: none; width: 260px; background: var(--ds-surface-raised); border: 1px solid var(--ds-border);
                      border-radius: 4px; z-index: 300; box-shadow: 0 4px 16px var(--ds-shadow); font-family: monospace; }
    #device-popover .dp-hdr { display: flex; align-items: center; gap: 8px; padding: 9px 12px; border-bottom: 1px solid var(--ds-border); }
    #device-popover .dp-dot { width: 10px; height: 10px; border-radius: 50%; flex-shrink: 0; }
    #device-popover .dp-title { font-size: 12px; color: var(--ds-text); }
    #device-popover .dp-sub { font-size: 9px; color: var(--ds-text-muted); margin-left: auto; }
    #device-popover .dp-body { padding: 8px 12px; font-size: 10px; line-height: 2; }
    #device-popover .dp-row { display: flex; justify-content: space-between; gap: 8px; }
    #device-popover .dp-key { color: var(--ds-text-muted); }
    #device-popover .dp-actions { display: flex; flex-wrap: wrap; gap: 6px; padding: 8px 12px 10px; border-top: 1px solid var(--ds-border); }
    #device-popover button { background: var(--ds-input-bg); border: 1px solid var(--ds-border); color: var(--ds-input-fg); padding: 5px 9px; border-radius: 2px;
                             cursor: pointer; font-family: monospace; font-size: 11px; }
    #device-popover button:hover { background: var(--ds-hover-bg); }
    #device-popover button.dp-primary { background: var(--ds-button-bg); border-color: var(--ds-button-bg); color: var(--ds-button-fg); flex-basis: 100%; }
    #device-popover button:disabled { opacity: .4; cursor: default; }
    /* Placement popover: Add / Replace / Move beside Cancel, equal width (FR-UDM-7). */
    #device-popover .dp-pair button { flex: 1 1 0; }
    #device-popover input[type=text] { background: var(--ds-input-bg); border: 1px solid var(--ds-border); color: var(--ds-input-fg); font-family: monospace;
                                       font-size: 11px; padding: 3px 6px; border-radius: 2px; width: 150px; }
    #device-popover .dp-conflict { background: var(--ds-warning-bg); border: 1px solid var(--ds-warning-border); color: var(--ds-warning-fg); padding: 6px 8px;
                                   border-radius: 3px; margin: 6px 0; font-size: 9.5px; line-height: 1.5; }
    #device-popover .dp-error { font-size: 10px; color: var(--ds-error); min-height: 14px; line-height: 1.4; }
    #device-popover button.dp-danger { background: var(--ds-input-bg); border-color: var(--ds-error); color: var(--ds-error); }
    /* RGB LED polarity (FR-DEV-48): two-choice segmented control + common-leg hint. */
    #device-popover .dp-seg { display: flex; margin: 2px 0 4px; }
    #device-popover .dp-seg button { flex: 1 1 0; border-radius: 0; font-size: 10px; padding: 4px 6px; }
    #device-popover .dp-seg button:first-child { border-radius: 2px 0 0 2px; }
    #device-popover .dp-seg button:last-child { border-radius: 0 2px 2px 0; border-left: none; }
    #device-popover .dp-seg button[aria-pressed="true"] { background: var(--ds-button-bg); border-color: var(--ds-button-bg); color: var(--ds-button-fg); }
    #device-popover .dp-seg button:focus-visible { outline: 1px solid var(--ds-focus); outline-offset: 1px; }
    #device-popover .dp-hint { color: var(--ds-text-muted); font-size: 9.5px; line-height: 1.5; }
    /* Labels */
    /* TCA9534 (FR-DEV-57): address select and the P0-P7 direction buttons. */
    #device-popover select { background: var(--ds-input-bg); border: 1px solid var(--ds-border); color: var(--ds-input-fg);
                             font-family: monospace; font-size: 11px; padding: 2px 4px; border-radius: 2px; }
    #device-popover select:focus-visible, #device-popover .dp-pins button:focus-visible { outline: 1px solid var(--ds-focus); outline-offset: 1px; }
    #device-popover .dp-pins { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; margin-bottom: 4px; }
    #device-popover .dp-pins button { display: flex; flex-direction: column; align-items: center; padding: 3px; font-size: 10px; line-height: 1.4; border-color: var(--ds-accent-led); }
    #device-popover .dp-pins button.in { border-color: var(--ds-accent-button); }
    #device-popover .dp-pins small { color: var(--ds-text-muted); font-size: 9px; }
    .pin-label { font-size: 10px; fill: var(--ds-text); font-family: monospace; }
    .a-label   { font-size: 8px;  fill: var(--ds-accent-pot); font-family: monospace; }
    .pin-power-label { fill: var(--ds-text-muted); }
    .assigned-id { font-size: 9px; fill: var(--ds-text); font-family: monospace; }
    /* Board body */
${BOARD_ART_CSS}
    /* USB port indicator */
    /* FR-DEV-17: highlighted when a connector-attached peripheral (midiUsb's
       INTERNAL mode) is enabled — the zero-pin equivalent of a bus
       peripheral's pin highlight, since there's no pin to mark instead. */
    #usb-port-group.active .usb-port { stroke: var(--ds-accent-midiUsb); stroke-width: 2; }
    /* FR-UDM-3: clicking it opens that peripheral's device popover. */
    #usb-port-group.active { cursor: pointer; }
    /* Drag-time board states (FR-UDM-6): free targets pulse in the dragged
       device's accent (--accent on #pinout), occupied ones are amber-hatched,
       everything else dims. */
    svg * { transition: opacity .12s; }
    svg.dragging .bus-grp { display: none; }
    svg.dragging .ctx-ineligible { opacity: .18; }
    .ctx-free circle { stroke: var(--accent) !important; stroke-width: 2.5 !important; animation: dragPulse 1.3s ease-in-out infinite; }
    .ctx-occ circle { fill: url(#hatch) !important; stroke: var(--ds-warning-fg) !important; stroke-width: 2 !important; }
    .warn-mark { display: none; font-size: 9px; fill: var(--ds-warning-fg); pointer-events: none; }
    .ctx-occ .warn-mark { display: block; }
    .ctx-preview circle { stroke: var(--accent) !important; stroke-width: 3.5 !important; filter: drop-shadow(0 0 5px var(--accent)); animation: none; }
    .slot-no { display: none; font-size: 8px; fill: white; font-weight: bold; pointer-events: none; }
    .ctx-preview .slot-no { display: block; }
    .drop-lane { fill: var(--accent); fill-opacity: .06; stroke: var(--accent); stroke-width: 1.2; stroke-dasharray: 4 3; }
    .drop-lane.occ { stroke: var(--ds-warning-fg); fill: var(--ds-warning-fg); }
    .drop-lane.hot { fill-opacity: .18; stroke-width: 2; stroke-dasharray: none; }
    .drop-lane-lbl { font-size: 9px; fill: var(--accent); font-family: monospace; }
    .drop-lane-lbl.occ { fill: var(--ds-warning-fg); }
    #usb-port-group.ctx-free .usb-port { stroke: var(--accent); stroke-width: 2.5; animation: dragPulse 1.3s infinite; }
    #usb-port-group.ctx-occ .usb-port { stroke: var(--ds-warning-fg); stroke-width: 2.5; }
    #usb-port-group.ctx-preview .usb-port { stroke: var(--accent); stroke-width: 3.5; filter: drop-shadow(0 0 5px var(--accent)); }
    @keyframes dragPulse { 0%,100% { stroke-opacity: 1; } 50% { stroke-opacity: .35; } }
    body.drag-active, body.drag-active * { cursor: grabbing !important; }
    #ghost { position: fixed; pointer-events: none; z-index: 500; display: none; background: var(--ds-surface-raised);
             border: 1px solid var(--accent); border-left: 4px solid var(--accent); border-radius: 3px;
             padding: 5px 8px; font-size: 11px; box-shadow: 0 6px 18px var(--ds-shadow); white-space: nowrap; }
    #ghost .tgt { font-size: 9px; color: var(--ds-text-muted); margin-top: 2px; }
    #ghost.ok .tgt { color: var(--ds-ok); }
    #ghost.warn .tgt { color: var(--ds-warning-fg); }
    #ghost.no .tgt { color: var(--ds-error); }
  </style>
</head>
<body>
  <h1>Daisy Seed Wiring Editor</h1>
  <div id="hint">Drag a device from the palette onto the board · Click a placed device to inspect it · Drag it to move it</div>
${legendHtml()}
  <div id="main">
${devicePaletteHtml()}
  <div id="svg-wrap">
    <div id="board-frame" class="ds-hc">
    <svg id="pinout" viewBox="0 0 560 600" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <pattern id="hatch" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect class="hatch-a" width="4" height="4"/><rect class="hatch-b" width="2" height="4"/>
        </pattern>
      </defs>
      <!-- Board body -->
      <rect class="board-body" x="190" y="20" width="180" height="560" rx="6"/>
      <text class="board-label" x="280" y="300">DAISY</text>
      <text class="board-label" x="280" y="316">SEED</text>
      <!-- Micro USB port at the board bottom (FR-WE-14: Daisy-docs orientation). Grouped with an id (FR-DEV-17) so a
           connector-attached peripheral in its zero-pin mode (midiUsb's
           INTERNAL) can highlight it the same way a bus peripheral highlights
           its resolved pins — a zero-pin footprint has nothing else on the
           board to draw a marker on. -->
      <g id="usb-port-group">
        <polygon class="usb-port" points="262,594 298,594 302,580 258,580"/>
        <polygon class="usb-inner" points="265,592 295,592 299,582 261,582"/>
      </g>
      <!-- Drag-time bus drop lanes (FR-UDM-6), drawn under the pins -->
      <g id="lanes"></g>
      <!-- Pins generated by JS -->
    </svg>
    </div>
  </div>
  </div>

  <!-- Label that follows the cursor while dragging (FR-UDM-6) -->
  <div id="ghost"><div class="lbl"></div><div class="tgt"></div></div>
  <!-- Bus bracket tooltip (FR-DEV-12) -->
  <div id="tooltip"></div>
  <!-- One popover for every placed device (FR-UDM-3) — filled by JS -->
  <div id="device-popover" class="ds-hc"></div>
  <!-- Pin-hover popover (FR-WE-15) — filled by JS -->
  <div id="pin-popover" class="ds-hc"></div>

  <script id="pin-defs" type="application/json" nonce="${nonce}">${safeJson(PIN_DEFS)}</script>
  <script id="init-data" type="application/json" nonce="${nonce}">${safeJson(wiredPins)}</script>
  <script id="peripherals-data" type="application/json" nonce="${nonce}">${safeJson(peripherals)}</script>
  <script nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`;
}
