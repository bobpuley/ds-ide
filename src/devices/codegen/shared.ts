// Shared codegen strategy helper (FR-EXT-37) — sdcard.ts, midi-trs.ts,
// midi-usb.ts, and oled.ts previously each redeclared the same shape (a
// handle-name constant, a decl regex, an init-prefix constant, and the
// strategy object) with ~70% identical boilerplate. `makeSimplePeripheralCodegen`
// factors out the fully bus-invariant case (sdcard, midi-trs: one fixed decl
// line, one or more fixed init lines); midi-usb.ts and oled.ts
// call it for whichever half of their strategy (decl or init) is
// bus-invariant, then spread+override the bus-variant half.
import type { PeripheralCodegenStrategy } from './types';

// Builds a regex that recognizes `canonical` tolerantly of incidental
// whitespace differences (extra/collapsed spaces, leading/trailing
// whitespace) — mirrors the flexibility each hand-written DECL_RE already
// had, without hand-writing a new regex per peripheral.
function toFlexibleLineRegex(canonical: string): RegExp {
  const escaped = canonical
    .trim()
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\s+/g, '\\s+');
  return new RegExp(`^\\s*${escaped}\\s*$`);
}

export interface SimplePeripheralCodegenSpec {
  /** The single, bus-invariant declaration-block line. */
  declLine: string;
  /**
   * The init-block lines, emitted verbatim (FR-DEV-49: full libDaisy calls,
   * not `${prefix});`). Each is recognised by its prefix (initLinePrefix), so
   * an older line for the same call, e.g. an argument-less `Init();`, is
   * found and replaced when the peripheral is toggled.
   */
  initLines: string[];
}

/** The text up to and including the first `(`; the whole line when there is no call. */
export function initLinePrefix(line: string): string {
  const paren = line.indexOf('(');
  return paren === -1 ? line.trimEnd() : line.slice(0, paren + 1);
}

export function makeSimplePeripheralCodegen(spec: SimplePeripheralCodegenSpec): PeripheralCodegenStrategy {
  const declLineRe = toFlexibleLineRegex(spec.declLine);
  const prefixes = spec.initLines.map(initLinePrefix);
  return {
    declLine: () => spec.declLine,
    isDeclLine: (line) => declLineRe.test(line),
    initLines: () => [...spec.initLines],
    isInitLine: (line) => prefixes.some((prefix) => line.startsWith(prefix)),
  };
}
