// RGB LED polarity (FR-DEV-48). libDaisy's RgbLed::Init(r, g, b, invert) has
// no default for `invert`: common cathode (common leg to GND) is `false`,
// common anode (common leg to 3V3) is `true`. The polarity is not stored in
// the annotation; it is read back from the fourth Init argument — the same
// "source text is the source of truth" rule as the OLED bus.

/** Common cathode: what a newly placed RGB LED is written with. */
export const RGB_LED_DEFAULT_INVERT = false;

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Matches `<id>.Init(<args>);`, capturing leading whitespace and the argument list. */
export function rgbLedInitLineRe(id: string): RegExp {
  return new RegExp(`^(\\s*)${escapeRe(id)}\\.Init\\((.*)\\)\\s*;\\s*$`);
}

/** The instance's `invert` from the first matching Init line; legacy three-argument lines and absent lines read as the default. */
export function rgbLedInvertOf(initLines: string[], id: string): boolean {
  const re = rgbLedInitLineRe(id);
  for (const line of initLines) {
    const m = re.exec(line.replace(/\r$/, ''));
    if (!m) continue;
    const args = m[2]!.split(',').map(a => a.trim());
    return args.length >= 4 ? args[3] === 'true' : RGB_LED_DEFAULT_INVERT;
  }
  return RGB_LED_DEFAULT_INVERT;
}

/** Rewrites one Init line with `invert` as its fourth argument; null when `line` is not `id`'s Init line. */
export function rewriteRgbLedInitLine(line: string, id: string, invert: boolean): string | null {
  const m = rgbLedInitLineRe(id).exec(line);
  if (!m) return null;
  const pins = m[2]!.split(',').map(a => a.trim()).slice(0, 3);
  return `${m[1]}${id}.Init(${[...pins, String(invert)].join(', ')});`;
}
