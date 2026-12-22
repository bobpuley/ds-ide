// Pure source-text mutation for bus-attached peripherals (FR-DEV-11) —
// parallel to controls-writer.ts, but simplified for a singleton device with
// no id/pin: at most one declaration, at most one init block, enabled or
// not. Lives in its own marker block ("ds-ide:peripherals:*") entirely
// separate from controls-writer.ts's "ds-ide:controls:*" block, so
// controls-convention-parser.ts (which only scans between its own markers)
// never sees these lines.
import { REGISTRY } from '../devices/registry';
import { isPeripheralEnabled, currentBusOf } from './peripheral-state';
import { ensureIncludesInSource } from './controls-writer';

const BEGIN = '// ds-ide:peripherals:begin';
const END = '// ds-ide:peripherals:end';
const INIT_BEGIN = '// ds-ide:peripherals:init:begin';
const INIT_END = '// ds-ide:peripherals:init:end';

function stripCr(line: string): string {
  return line.replace(/\r$/, '');
}

// Pure: inserts `id`'s declaration line into source text. No-op if the
// peripheral is already enabled (idempotent) or `id` has no peripheralCodegen.
// `bus` selects which declLine() variant to write for a multi-bus peripheral
// (FR-DEV-14, e.g. oled) — ignored by a single-bus peripheral's codegen.
export function insertPeripheralIntoSource(source: string, id: string, bus?: string): string {
  const codegen = REGISTRY[id]?.peripheralCodegen;
  if (!codegen || isPeripheralEnabled(source, id)) return source;

  const lines = source.split('\n');
  const begIdx = lines.findIndex(l => stripCr(l) === BEGIN);
  const endIdx = lines.findIndex(l => stripCr(l) === END);

  if (begIdx === -1 || endIdx === -1 || endIdx <= begIdx) {
    const trimmed = source.replace(/\n+$/, '');
    return `${trimmed}\n${BEGIN}\n${codegen.declLine(bus)}\n${END}\n`;
  }

  const result = [...lines];
  result.splice(endIdx, 0, codegen.declLine(bus));
  return result.join('\n');
}

// Pure: removes `id`'s declaration line(s). No-op if `id` has no peripheralCodegen.
export function removePeripheralFromSource(source: string, id: string): string {
  const codegen = REGISTRY[id]?.peripheralCodegen;
  if (!codegen) return source;
  return source.split('\n').filter(l => !codegen.isDeclLine(stripCr(l))).join('\n');
}

// Pure: inserts `id`'s init lines. No-op if already present (idempotent) or
// `id` has no peripheralCodegen. `bus` selects the emitted Init() content for
// a peripheral whose mode selection lives in its init line(s) rather than its
// declared type (FR-DEV-17, e.g. MIDI USB) — ignored by a bus/mode-invariant
// peripheral's codegen (sdcard, oled).
export function insertPeripheralInitIntoSource(source: string, id: string, bus?: string, address?: number): string {
  const codegen = REGISTRY[id]?.peripheralCodegen;
  if (!codegen) return source;

  const lines = source.split('\n');
  if (lines.some(l => codegen.isInitLine(stripCr(l)))) return source;

  const body = codegen.initLines(bus, address);
  const initBegIdx = lines.findIndex(l => stripCr(l) === INIT_BEGIN);
  const initEndIdx = lines.findIndex(l => stripCr(l) === INIT_END);

  if (initBegIdx === -1 || initEndIdx === -1 || initEndIdx <= initBegIdx) {
    const endIdx = lines.findIndex(l => stripCr(l) === END);
    const blockLines = [INIT_BEGIN, ...body, INIT_END];
    const result = [...lines];
    if (endIdx !== -1) result.splice(endIdx + 1, 0, ...blockLines);
    else result.push(...blockLines);
    return result.join('\n');
  }

  const result = [...lines];
  result.splice(initEndIdx, 0, ...body);
  return result.join('\n');
}

// Pure: removes `id`'s init line(s). No-op if `id` has no peripheralCodegen.
export function removePeripheralInitFromSource(source: string, id: string): string {
  const codegen = REGISTRY[id]?.peripheralCodegen;
  if (!codegen) return source;
  return source.split('\n').filter(l => !codegen.isInitLine(stripCr(l))).join('\n');
}

// FR-DEV-57: moves the init lines of every `initLast` peripheral to the end of
// the init block, as they are (they may hold edited settings).
function keepInitLast(source: string): string {
  const lines = source.split('\n');
  const begin = lines.findIndex(l => stripCr(l) === INIT_BEGIN);
  const end = lines.findIndex(l => stripCr(l) === INIT_END);
  if (begin === -1 || end <= begin) return source;
  const last = Object.values(REGISTRY).flatMap(d => (d.peripheralCodegen?.initLast ? [d.peripheralCodegen] : []));
  const isLast = (l: string): boolean => last.some(c => c.isInitLine(stripCr(l)));
  const block = lines.slice(begin + 1, end);
  return [
    ...lines.slice(0, begin + 1), ...block.filter(l => !isLast(l)), ...block.filter(isLast), ...lines.slice(end),
  ].join('\n');
}

// FR-UDM-7: the full source-text change for enabling or disabling a
// peripheral — declaration plus init. `bus` is the lane a drop landed on;
// omitted, the peripheral's current (or default) bus is used, which is
// exactly what the Peripherals checkbox path always wrote.
// FR-DEV-49: enabling also adds the peripheral's headers (OLED); disabling
// leaves them, since other code may use them.
// FR-DEV-57: `address` is the chosen I2C address, for a device that has a choice.
export function peripheralEditText(
  source: string, id: string, enabled: boolean, bus?: string, address?: number,
): string {
  if (!enabled) return removePeripheralInitFromSource(removePeripheralFromSource(source, id), id);
  const target = bus ?? currentBusOf(source, id) ?? undefined;
  const includes = REGISTRY[id]?.peripheralCodegen?.includes ?? [];
  const withIncludes = includes.length ? ensureIncludesInSource(source, includes) : source;
  return keepInitLast(
    insertPeripheralInitIntoSource(insertPeripheralIntoSource(withIncludes, id, target), id, target, address),
  );
}
