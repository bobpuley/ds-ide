// Illustrated palette icons for the Wiring Editor (M66 palette restyle,
// docs/mockups/v22-unified-device-model_alt1.html). SVG bodies are copied
// from docs/mockups/v22-palette_alt2.html, all on a 0 0 48 48 viewBox.
// Keyed by registry id but kept out of the registry: they are presentation
// only. A device with no entry here gets an accent-coloured dot, so a new
// registry device still appears in the palette with no edit to this file.
import { escapeHtml } from '../webview/html-safe';

export const DEVICE_ICONS: Record<string, string> = {
  pot: '<circle cx="24" cy="26" r="16" fill="#2d2d3d" stroke="#4a4a5a" stroke-width="2"/> <g stroke="#6a6a7a" stroke-width="1.5" stroke-linecap="round"> <line x1="24" y1="8" x2="24" y2="12"/> <line x1="12" y1="12" x2="15" y2="15"/> <line x1="8" y1="24" x2="12" y2="24"/> <line x1="12" y1="38" x2="15" y2="35"/> <line x1="24" y1="42" x2="24" y2="38"/> <line x1="36" y1="38" x2="33" y2="35"/> <line x1="40" y1="24" x2="36" y2="24"/> <line x1="36" y1="12" x2="33" y2="15"/> </g> <circle cx="24" cy="26" r="11" fill="#3a3a4a" stroke="#5a5a6a" stroke-width="1.5"/> <circle cx="24" cy="26" r="8" fill="#4a4a5a"/> <line data-part="pointer" x1="24" y1="26" x2="24" y2="18" stroke="#e94560" stroke-width="2.5" stroke-linecap="round"/> <circle cx="24" cy="26" r="2" fill="#6a6a7a"/>',
  button: '<rect x="14" y="14" width="20" height="24" rx="4" fill="#2d2d3d" stroke="#4a4a5a" stroke-width="2"/> <rect data-part="cap" x="17" y="17" width="14" height="12" rx="3" fill="#3a3a4a" stroke="#5a5a6a" stroke-width="1"/> <rect data-part="cap" x="19" y="19" width="10" height="4" rx="2" fill="#5a5a6a" opacity="0.5"/> <circle cx="24" cy="33" r="2" fill="#e94560"/>',
  led: '<circle data-part="glow" cx="24" cy="22" r="14" fill="#ff6b6b" opacity="0.15"/> <circle cx="24" cy="22" r="10" fill="#2d2d3d" stroke="#4a4a5a" stroke-width="2"/> <circle data-part="lens" cx="24" cy="22" r="7" fill="#ff6b6b"/> <circle cx="21" cy="19" r="3" fill="#ffffff" opacity="0.4"/> <line x1="20" y1="32" x2="20" y2="40" stroke="#8a8a9a" stroke-width="2" stroke-linecap="round"/> <line x1="28" y1="32" x2="28" y2="40" stroke="#8a8a9a" stroke-width="2" stroke-linecap="round"/>',
  toggle: '<rect x="16" y="10" width="16" height="28" rx="8" fill="#2d2d3d" stroke="#4a4a5a" stroke-width="2"/> <rect x="19" y="13" width="10" height="22" rx="5" fill="#1a1a2e"/> <rect data-part="lever" x="19" y="13" width="10" height="12" rx="5" fill="#5a5a6a" stroke="#7a7a8a" stroke-width="1"/> <rect data-part="lever" x="21" y="15" width="6" height="4" rx="2" fill="#8a8a9a" opacity="0.5"/> <circle cx="24" cy="32" r="2" fill="#4ecca3"/>',
  rgbled: '<circle cx="24" cy="20" r="14" fill="#ff0000" opacity="0.1"/> <circle cx="20" cy="22" r="12" fill="#00ff00" opacity="0.08"/> <circle cx="28" cy="22" r="12" fill="#0000ff" opacity="0.08"/> <circle cx="24" cy="22" r="10" fill="#2d2d3d" stroke="#4a4a5a" stroke-width="2"/> <path d="M 24 14 A 8 8 0 0 1 31 18 L 24 22 Z" fill="#ff4444"/> <path d="M 31 18 A 8 8 0 0 1 24 30 L 24 22 Z" fill="#44ff44"/> <path d="M 24 30 A 8 8 0 0 1 17 18 L 24 22 Z" fill="#4444ff"/> <path d="M 17 18 A 8 8 0 0 1 24 14 L 24 22 Z" fill="#ff4444" opacity="0.7"/> <circle data-part="lens" cx="24" cy="22" r="7" fill="#000000" fill-opacity="0"/> <circle cx="24" cy="22" r="2" fill="#ffffff" opacity="0.6"/> <line x1="18" y1="32" x2="18" y2="40" stroke="#8a8a9a" stroke-width="1.5" stroke-linecap="round"/> <line x1="24" y1="32" x2="24" y2="40" stroke="#8a8a9a" stroke-width="1.5" stroke-linecap="round"/> <line x1="30" y1="32" x2="30" y2="40" stroke="#8a8a9a" stroke-width="1.5" stroke-linecap="round"/>',
  encoder: '<circle cx="24" cy="24" r="18" fill="#2d2d3d" stroke="#4a4a5a" stroke-width="2"/> <g stroke="#3a3a4a" stroke-width="1"> <line x1="24" y1="6" x2="24" y2="9"/> <line x1="30" y1="7" x2="29" y2="10"/> <line x1="36" y1="10" x2="34" y2="12"/> <line x1="40" y1="16" x2="37" y2="17"/> <line x1="42" y1="24" x2="39" y2="24"/> <line x1="40" y1="32" x2="37" y2="31"/> <line x1="36" y1="38" x2="34" y2="36"/> <line x1="30" y1="41" x2="29" y2="38"/> <line x1="24" y1="42" x2="24" y2="39"/> <line x1="18" y1="41" x2="19" y2="38"/> <line x1="12" y1="38" x2="14" y2="36"/> <line x1="8" y1="32" x2="11" y2="31"/> <line x1="6" y1="24" x2="9" y2="24"/> <line x1="8" y1="16" x2="11" y2="17"/> <line x1="12" y1="10" x2="14" y2="12"/> <line x1="18" y1="7" x2="19" y2="10"/> </g> <circle cx="24" cy="24" r="12" fill="#3a3a4a" stroke="#5a5a6a" stroke-width="1.5"/> <circle cx="24" cy="24" r="9" fill="#4a4a5a"/> <line data-part="pointer" x1="24" y1="24" x2="24" y2="16" stroke="#4ecca3" stroke-width="2.5" stroke-linecap="round"/> <circle cx="24" cy="24" r="2.5" fill="#6a6a7a"/> <circle cx="24" cy="24" r="4" fill="none" stroke="#5a5a6a" stroke-width="1"/>',
  sdcard: '<path d="M 14 10 L 28 10 L 32 14 L 32 38 L 14 38 Z" fill="#2d2d3d" stroke="#4a4a5a" stroke-width="2" stroke-linejoin="round"/> <path d="M 14 10 L 20 10 L 20 14 L 14 14 Z" fill="#1a1a2e"/> <g fill="#6a6a7a"> <rect x="17" y="32" width="2" height="4" rx="0.5"/> <rect x="21" y="32" width="2" height="4" rx="0.5"/> <rect x="25" y="32" width="2" height="4" rx="0.5"/> <rect x="29" y="32" width="2" height="4" rx="0.5"/> </g> <rect x="16" y="18" width="14" height="10" rx="1" fill="#3a3a4a" opacity="0.5"/> <text x="23" y="26" font-size="5" fill="#8a8a9a" text-anchor="middle" font-weight="bold">SD</text> <rect x="30" y="14" width="2" height="6" rx="0.5" fill="#1a1a2e"/>',
  oled: '<rect x="8" y="12" width="32" height="24" rx="2" fill="#2d2d3d" stroke="#4a4a5a" stroke-width="2"/> <rect x="11" y="15" width="26" height="18" rx="1" fill="#0a1628"/> <polyline points="13,26 16,22 19,28 22,20 25,26 28,24 31,22 34,26" fill="none" stroke="#4ecca3" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/> <rect x="11" y="15" width="26" height="18" rx="1" fill="#4ecca3" opacity="0.05"/> <rect x="11" y="15" width="26" height="6" rx="1" fill="#ffffff" opacity="0.03"/> <g fill="#6a6a7a"> <rect x="14" y="36" width="2" height="3" rx="0.5"/> <rect x="19" y="36" width="2" height="3" rx="0.5"/> <rect x="24" y="36" width="2" height="3" rx="0.5"/> <rect x="29" y="36" width="2" height="3" rx="0.5"/> <rect x="34" y="36" width="2" height="3" rx="0.5"/> </g>',
  midiTrs: '<circle cx="24" cy="24" r="18" fill="#2d2d3d" stroke="#4a4a5a" stroke-width="2"/> <circle cx="24" cy="24" r="14" fill="#1a1a2e" stroke="#3a3a4a" stroke-width="1.5"/> <circle cx="24" cy="16" r="3" fill="#3a3a4a" stroke="#5a5a6a" stroke-width="1"/> <circle cx="17" cy="28" r="3" fill="#3a3a4a" stroke="#5a5a6a" stroke-width="1"/> <circle cx="31" cy="28" r="3" fill="#3a3a4a" stroke="#5a5a6a" stroke-width="1"/> <circle cx="24" cy="16" r="1.5" fill="#1a1a2e"/> <circle cx="17" cy="28" r="1.5" fill="#1a1a2e"/> <circle cx="31" cy="28" r="1.5" fill="#1a1a2e"/> <path d="M 20 34 L 28 34 L 26 37 L 22 37 Z" fill="#3a3a4a"/> <text x="24" y="44" font-size="4" fill="#6a6a7a" text-anchor="middle" font-weight="bold">MIDI</text>',
  midiUsb: '<rect x="16" y="8" width="16" height="14" rx="2" fill="#2d2d3d" stroke="#4a4a5a" stroke-width="2"/> <rect x="18" y="10" width="12" height="10" rx="1" fill="#5a5a6a"/> <rect x="19" y="11" width="10" height="8" rx="0.5" fill="#3a3a4a"/> <g fill="#8a8a9a"> <rect x="20" y="12" width="2" height="5" rx="0.3"/> <rect x="23" y="12" width="2" height="5" rx="0.3"/> <rect x="26" y="12" width="2" height="5" rx="0.3"/> </g> <rect x="20" y="22" width="8" height="12" rx="1" fill="#2d2d3d" stroke="#4a4a5a" stroke-width="1.5"/> <rect x="18" y="34" width="12" height="6" rx="2" fill="#3a3a4a" stroke="#4a4a5a" stroke-width="1.5"/> <g stroke="#4ecca3" stroke-width="1.5" fill="none" stroke-linecap="round"> <line x1="24" y1="28" x2="24" y2="32"/> <circle cx="24" cy="27" r="1.5" fill="#4ecca3"/> <path d="M 21 30 L 24 28 L 27 30"/> </g> <text x="24" y="44" font-size="4" fill="#6a6a7a" text-anchor="middle" font-weight="bold">USB</text>',
  tca9534: '<g stroke="#8a8a9a" stroke-width="2" stroke-linecap="round"> <line x1="10" y1="15" x2="15" y2="15"/> <line x1="10" y1="21" x2="15" y2="21"/> <line x1="10" y1="27" x2="15" y2="27"/> <line x1="10" y1="33" x2="15" y2="33"/> <line x1="33" y1="15" x2="38" y2="15"/> <line x1="33" y1="21" x2="38" y2="21"/> <line x1="33" y1="27" x2="38" y2="27"/> <line x1="33" y1="33" x2="38" y2="33"/> </g> <rect x="15" y="9" width="18" height="30" rx="2" fill="#2d2d3d" stroke="#4a4a5a" stroke-width="2"/> <circle cx="19" cy="13" r="1.5" fill="#6a6a7a"/> <text x="24" y="27" font-size="6" fill="#d7ba7d" text-anchor="middle" font-weight="bold">I/O</text>',
};

/**
 * The moving parts each control kind's art exposes as `data-part` hooks; the
 * Controls Editor drives them (FR-CWS-1), the palette ignores them. A hook may
 * sit on more than one element (button cap, toggle lever) so no wrapper group
 * is needed and the palette markup stays as it was.
 */
export const CONTROL_ART_HOOKS: Record<string, readonly string[]> = {
  pot: ['pointer'],
  encoder: ['pointer'],
  button: ['cap'],
  toggle: ['lever'],
  led: ['lens', 'glow'],
  rgbled: ['lens'],
};

export interface DeviceIconOptions {
  /** Marks the root for Controls Editor card sizing (`icon icon-live`). */
  live?: boolean;
}

/** The palette icon for `id`, or an accent-coloured dot when it has none. */
export function deviceIconSvg(id: string, accentColor: string, opts: DeviceIconOptions = {}): string {
  const body = DEVICE_ICONS[id]
    ?? `<circle cx="24" cy="24" r="12" style="fill:${escapeHtml(accentColor)}" stroke="#4a4a5a" stroke-width="2"/>`;
  // The art is drawn for a dark ground; a fixed plate keeps it identical on
  // light and high-contrast themes (FR-THM-4) — only the chip frame is themed.
  return `<svg class="${opts.live ? 'icon icon-live' : 'icon'}" viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><rect class="icon-plate" width="48" height="48" rx="8" fill="#1e1e2a"/>${body}</svg>`;
}
