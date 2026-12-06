// Generates src/devices/pin-table.gen.ts from resources/Daisy_Seed_Rev4_Pinout.csv.
// Run via `npm run gen:pins`. See src/devices/pin-table.gen.ts for the generated output.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const CSV_PATH = join(__dirname, '..', 'resources', 'Daisy_Seed_Rev4_Pinout.csv');
const OFFICIAL_CSV_PATH = join(__dirname, '..', 'resources', 'Seed_pinout.csv');
const OUT_PATH = join(__dirname, '..', 'src', 'devices', 'pin-table.gen.ts');

interface CsvRow {
  rowNum: number;
  schName: string;
  arduinoD: string;
  arduinoA: string;
  i2c: string;
  uart: string;
  spi: string;
}

interface PinFunctions {
  primary: string[];
  alt1: string[];
  alt2: string[];
}

interface PinDefLiteral {
  headerPin: number;
  stm32: string | null;
  row: number;
  side: 'L' | 'R';
  pin: number | null;
  label: string;
  aLabel: string | null;
  adc: boolean;
  i2c: string[] | null;
  uart: string[] | null;
  spi: string[] | null;
  sdmmc: string | null;
  canonicalBusSignal: string | null;
  functions: PinFunctions;
}

// Non-GPIO rows (power/audio/ground) don't carry an Arduino D-number, so their
// display label can't be derived from the CSV's numbering columns — it's read
// from the schematic name instead. This is the only hand-maintained mapping;
// every electrical assignment (pin number, ADC capability, bus signals) is
// derived directly from the CSV.
const SPECIAL_LABELS: Record<string, string> = {
  'AUDIO IN L': 'AIN L',
  'AUDIO INR': 'AIN R',
  'AUDIO OUT L': 'AOUT L',
  'AUDIO OUT R': 'AOUT R',
  AGND: 'AGND',
  GND: 'GND',
  VIN: 'VIN',
  '3v3D': '3V3D',
  '3v3A': '+3V3A',
};

function parseCsv(text: string): CsvRow[] {
  const lines = text.split(/\r?\n/).filter(l => l.length > 0);
  const rows: CsvRow[] = [];
  for (const line of lines.slice(1)) {
    const cols = line.split(',');
    const rowNum = Number(cols[0]);
    if (!Number.isFinite(rowNum) || rowNum < 1 || rowNum > 40) continue;
    rows.push({
      rowNum,
      schName: (cols[1] ?? '').trim(),
      arduinoD: (cols[4] ?? '').trim(),
      arduinoA: (cols[5] ?? '').trim(),
      i2c: (cols[6] ?? '').trim(),
      uart: (cols[7] ?? '').trim(),
      spi: (cols[8] ?? '').trim(),
    });
  }
  return rows;
}

// The official Daisy Seed_pinout.csv quotes the 'A0, D15' name cells, so it
// needs a quote-aware split (the Rev4 CSV has no quoted cells).
function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (const ch of line) {
    if (ch === '"') quoted = !quoted;
    else if (ch === ',' && !quoted) {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

function splitFunctions(cell: string): string[] {
  return cell.split('/').map(s => s.trim()).filter(Boolean);
}

// FR-WE-15: curated Primary / Alt 1 / Alt 2 functions keyed by pin number
// (1-40). GPIO rows carry 'GPIO' as primary; non-GPIO rows (power, GND, audio)
// carry their fixed function in the primary column. The Daisy-name column is
// ignored on purpose (pin 40's cell reads 'PG3' but the pin is GND).
interface OfficialPin {
  stm32: string | null;
  functions: PinFunctions;
}

function parseOfficialFunctions(text: string): Map<number, OfficialPin> {
  const map = new Map<number, OfficialPin>();
  for (const line of text.split(/\r?\n/).slice(1)) {
    if (!line.trim()) continue;
    const cols = splitCsvLine(line);
    const n = Number(cols[0]);
    if (!Number.isInteger(n) || n < 1 || n > 40) continue;
    map.set(n, {
      stm32: (cols[2] ?? '').trim() || null,
      functions: {
        primary: splitFunctions(cols[3] ?? ''),
        alt1: splitFunctions(cols[4] ?? ''),
        alt2: splitFunctions(cols[5] ?? ''),
      },
    });
  }
  return map;
}

function splitSignals(cell: string): string[] | null {
  if (!cell) return null;
  const signals = cell.split('/').map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
  return signals.length > 0 ? signals : null;
}

function sdmmcSignal(schName: string): string | null {
  return /^SDMMC/.test(schName) ? schName : null;
}

// The pin's canonical, board-dedicated bus signal (FR-DEV-14) — the
// schematic name itself, when it identifies a bus signal, generalizing the
// SDMMC-only derivation above to SPI/I2C/UART/USART as well.
//
// Necessary because the CSV's SPI/I2C/UART *columns* enumerate every
// alternate-function the silicon supports for that physical pin — most of
// which the Daisy Seed board never actually wires. E.g. D9's SPI column
// lists SPI1/SPI2/SPI3/SPI6 options, but D9 is only ever the board's SPI1
// pin; D13/D14's I2C column lists I2C1_SCL/SDA as a mux alternative, but
// their canonical (schematic-name) assignment is USART1 — the MIDI TRS pins
// (M47). resolveBusFootprint (attachment.ts) must resolve a bus against this
// single canonical signal per pin, not the full mux-option list, or two
// physically distinct header pins that merely share a muxed AF option would
// collide in a bus's resolved footprint.
//
// USB_HS: D29/D30's schematic names are USB_HS_D_-/USB_HS_D_+ (they also list
// USART1_TX/RX as a mux option, same caveat as above) — MIDI USB's EXTERNAL
// mode (FR-DEV-17) resolves via resolveBusFootprint('USB_HS'), matching the
// 'USB_HS_' prefix these two schematic names already carry verbatim.
function canonicalBusSignal(schName: string): string | null {
  return /^(SPI|I2C|UART|USART|SDMMC|USB_HS)\d*_/.test(schName) ? schName : null;
}

function toPinDef(row: CsvRow, side: 'L' | 'R', outRow: number, official: OfficialPin): PinDefLiteral {
  const dMatch = /^D(\d+)$/.exec(row.arduinoD);
  const pin = dMatch ? Number(dMatch[1]) : null;
  const aMatch = /^A\d+$/.exec(row.arduinoA);
  const aLabel = aMatch ? row.arduinoA : null;
  const label = pin !== null ? `D${pin}` : (SPECIAL_LABELS[row.schName] ?? row.schName);
  return {
    headerPin: row.rowNum,
    stm32: official.stm32,
    row: outRow,
    side,
    pin,
    label,
    aLabel,
    adc: aLabel !== null,
    i2c: splitSignals(row.i2c),
    uart: splitSignals(row.uart),
    spi: splitSignals(row.spi),
    sdmmc: sdmmcSignal(row.schName),
    canonicalBusSignal: canonicalBusSignal(row.schName),
    functions: official.functions,
  };
}

function renderEntry(d: PinDefLiteral): string {
  const pin = d.pin === null ? 'null' : String(d.pin);
  const aLabel = d.aLabel === null ? 'null' : JSON.stringify(d.aLabel);
  const i2c = d.i2c === null ? 'null' : JSON.stringify(d.i2c);
  const uart = d.uart === null ? 'null' : JSON.stringify(d.uart);
  const spi = d.spi === null ? 'null' : JSON.stringify(d.spi);
  const sdmmc = d.sdmmc === null ? 'null' : JSON.stringify(d.sdmmc);
  const canonicalBusSignal = d.canonicalBusSignal === null ? 'null' : JSON.stringify(d.canonicalBusSignal);
  const stm32 = d.stm32 === null ? 'null' : JSON.stringify(d.stm32);
  return `  { headerPin: ${d.headerPin}, stm32: ${stm32}, row: ${d.row}, side: '${d.side}', pin: ${pin}, label: ${JSON.stringify(d.label)}, aLabel: ${aLabel}, adc: ${d.adc}, i2c: ${i2c}, uart: ${uart}, spi: ${spi}, sdmmc: ${sdmmc}, canonicalBusSignal: ${canonicalBusSignal}, functions: ${JSON.stringify(d.functions)} },`;
}

function renderModule(pinDefs: PinDefLiteral[]): string {
  const header = [
    '// GENERATED FILE — DO NOT EDIT BY HAND.',
    '// Produced by `npm run gen:pins` (scripts/gen-pin-table.ts) from',
    '// resources/Daisy_Seed_Rev4_Pinout.csv and resources/Seed_pinout.csv. Regenerate after the CSV changes;',
    '// hand edits will be overwritten on the next build.',
    '',
    '// headerPin: physical header pin number 1-40 (the Daisy pinout numbering).',
    '// stm32: the STM32 pin name from the official CSV (null for power/audio pins).',
    '// side: \'L\' = left header, \'R\' = right header.',
    '// pin: D-number for digital GPIO pins; null for power/special (not assignable).',
    '// adc: true when the CSV\'s Arduino A# column is populated for this pin.',
    '// i2c/uart/spi: EVERY alternate-function signal name the CSV\'s matching',
    '// column lists for this physical pin, split on \'/\' — most of these are',
    '// mux options the board never actually wires; do not use these to resolve',
    '// a bus\'s footprint (see canonicalBusSignal).',
    '// sdmmc: the SDMMC signal name when the CSV schematic name identifies one.',
    '// canonicalBusSignal: this pin\'s single board-dedicated bus signal (the',
    '// schematic name itself, e.g. \'SPI1_NSS\'), or null for a pin with no',
    '// canonical bus role. The authoritative source for bus-footprint',
    '// resolution (attachment.ts\'s resolveBusFootprint) — unlike i2c/uart/spi',
    '// above, exactly one canonical signal (or none) per pin, never several.',
    '// functions: the curated Primary / Alt 1 / Alt 2 functions from the official',
    '// Daisy resources/Seed_pinout.csv (FR-WE-15), for the pin-hover popover only.',
    '',
  ].join('\n');
  const iface = [
    'export interface PinDef {',
    '  headerPin: number;',
    '  stm32: string | null;',
    '  row: number;',
    "  side: 'L' | 'R';",
    '  pin: number | null;',
    '  label: string;',
    '  aLabel: string | null;',
    '  adc: boolean;',
    '  i2c: string[] | null;',
    '  uart: string[] | null;',
    '  spi: string[] | null;',
    '  sdmmc: string | null;',
    '  canonicalBusSignal: string | null;',
    '  functions: { primary: string[]; alt1: string[]; alt2: string[] };',
    '}',
    '',
    '',
  ].join('\n');
  const body = `export const PIN_DEFS: PinDef[] = [\n${pinDefs.map(renderEntry).join('\n')}\n];\n`;
  return header + iface + body;
}

function main(): void {
  const csvText = readFileSync(CSV_PATH, 'utf8');
  const rows = parseCsv(csvText);
  const byNum = new Map(rows.map(r => [r.rowNum, r]));
  const functions = parseOfficialFunctions(readFileSync(OFFICIAL_CSV_PATH, 'utf8'));
  const fnFor = (n: number): OfficialPin => {
    const f = functions.get(n);
    if (!f) throw new Error(`gen-pin-table: missing official CSV row ${n}`);
    return f;
  };

  const pinDefs: PinDefLiteral[] = [];
  // FR-WE-14: orientation of the official Daisy pinout image (USB at the bottom).
  // Right header: pins 20 down to 1, top to bottom (AGND ... D0 at the bottom).
  // The array order (pins 1-20 first, then 40-21) is kept from v29 so the
  // generated file only differs by side/row.
  for (let n = 1; n <= 20; n++) {
    const row = byNum.get(n);
    if (!row) throw new Error(`gen-pin-table: missing CSV row ${n}`);
    pinDefs.push(toPinDef(row, 'R', 20 - n, fnFor(n)));
  }
  // Left header: pins 21 to 40, top to bottom (+3V3A at the top ... GND at the bottom).
  for (let n = 40; n >= 21; n--) {
    const row = byNum.get(n);
    if (!row) throw new Error(`gen-pin-table: missing CSV row ${n}`);
    pinDefs.push(toPinDef(row, 'L', n - 21, fnFor(n)));
  }

  writeFileSync(OUT_PATH, renderModule(pinDefs), 'utf8');
  console.log(`gen-pin-table: wrote ${pinDefs.length} pin defs to ${OUT_PATH}`);
}

if (require.main === module) {
  main();
}
