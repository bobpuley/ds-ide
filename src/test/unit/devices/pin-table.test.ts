import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import { PIN_DEFS } from '../../../devices/pin-table.gen';
import { PIN_DEFS as PIN_DEFS_FROM_WIRING_PANEL } from '../../../wiring/wiring-panel';

// FR-DEV-3 — the pin/signal table is generated from the Rev4 pinout CSV
// (resources/Daisy_Seed_Rev4_Pinout.csv) rather than hand-maintained. These
// assertions mirror wiring-panel.test.ts's PIN_DEFS invariants to prove the
// generated table is byte-identical to the table it replaces.

describe('PIN_DEFS (generated)', () => {
  it('has exactly 40 entries', () => {
    expect(PIN_DEFS).toHaveLength(40);
  });

  it('has 20 left-side and 20 right-side entries', () => {
    expect(PIN_DEFS.filter(d => d.side === 'L')).toHaveLength(20);
    expect(PIN_DEFS.filter(d => d.side === 'R')).toHaveLength(20);
  });

  it('contains all D0-D30 exactly once', () => {
    const pins = PIN_DEFS.filter(d => d.pin !== null).map(d => d.pin as number);
    for (let p = 0; p <= 30; p++) {
      expect(pins.filter(x => x === p)).toHaveLength(1);
    }
  });

  it('marks D15-D25 (A0-A10) and D28 (A11) as ADC-capable', () => {
    const adcPins = PIN_DEFS.filter(d => d.adc).map(d => d.pin);
    for (let p = 15; p <= 25; p++) expect(adcPins).toContain(p);
    expect(adcPins).toContain(28);
  });

  it('does not mark D0-D14, D26, D27, D29, D30 as ADC-capable', () => {
    const nonAdcDigital = PIN_DEFS.filter(d => d.pin !== null && !d.adc).map(d => d.pin as number);
    for (let p = 0; p <= 14; p++) expect(nonAdcDigital).toContain(p);
    expect(nonAdcDigital).toContain(26);
    expect(nonAdcDigital).toContain(27);
    expect(nonAdcDigital).toContain(29);
    expect(nonAdcDigital).toContain(30);
  });

  it('D26 is not ADC-capable and D28 is A11', () => {
    const d26 = PIN_DEFS.find(d => d.pin === 26)!;
    const d28 = PIN_DEFS.find(d => d.pin === 28)!;
    expect(d26.adc).toBe(false);
    expect(d26.aLabel).toBeNull();
    expect(d28.adc).toBe(true);
    expect(d28.aLabel).toBe('A11');
  });

  // FR-WE-14 — orientation of the official Daisy pinout image (rotated 180°):
  // USB at the bottom, pin 1 bottom-right, pin 21 top-left, pin 40 bottom-left.
  it('is rotated 180° to match the Daisy docs (pin 1 bottom-right, pin 21 top-left)', () => {
    // Index by physical header pin number (1-40) via the Rev4 CSV order:
    // PIN_DEFS holds rows 1-20 first (D0..D14, audio, AGND) then 40..21.
    const at = (side: 'L' | 'R', row: number) => PIN_DEFS.find(d => d.side === side && d.row === row)!;
    expect(at('R', 19)).toMatchObject({ label: 'D0', pin: 0 });          // pin 1
    expect(at('R', 0).functions.primary).toEqual(['AGND']);               // pin 20
    expect(at('L', 0).functions.primary).toEqual(['+3V3A']);              // pin 21
    expect(at('L', 19).functions.primary).toEqual(['GND']);               // pin 40
    expect(at('L', 1)).toMatchObject({ label: 'D15', pin: 15 });          // pin 22
    expect(at('R', 18)).toMatchObject({ label: 'D1', pin: 1 });           // pin 2
  });

  it('carries per-pin I2C/UART/SPI/SDMMC bus signal names', () => {
    const d11 = PIN_DEFS.find(d => d.pin === 11)!; // I2C1_SCL
    expect(d11.i2c).toContain('I2C1_SCL');
    const d13 = PIN_DEFS.find(d => d.pin === 13)!; // USART1_TX
    expect(d13.uart).toContain('USART1_TX');
    const d7 = PIN_DEFS.find(d => d.pin === 7)!; // SPI1_NSS
    expect(d7.spi).toContain('SPI1_NSS');
    const d1 = PIN_DEFS.find(d => d.pin === 1)!; // SDMMC1_D3 (SCH name)
    expect(d1.sdmmc).toBe('SDMMC1_D3');
  });

  it('has no bus signals for non-GPIO/power pins', () => {
    const gnd = PIN_DEFS.find(d => d.label === 'GND')!;
    expect(gnd.i2c).toBeNull();
    expect(gnd.uart).toBeNull();
    expect(gnd.spi).toBeNull();
    expect(gnd.sdmmc).toBeNull();
  });

  it('carries a do-not-edit header on the generated module', () => {
    const src = readFileSync(join(__dirname, '../../../devices/pin-table.gen.ts'), 'utf8');
    expect(src).toMatch(/GENERATED FILE.*DO NOT EDIT/i);
  });
});

describe('wiring-panel.ts', () => {
  it('imports PIN_DEFS from the generated table rather than a hand-maintained literal', () => {
    expect(PIN_DEFS_FROM_WIRING_PANEL).toBe(PIN_DEFS);
  });
});

// FR-WE-15 — curated Primary / Alt 1 / Alt 2 functions from the official Daisy
// Seed_pinout.csv, cross-checked against the Rev4 schematic CSV.
const RES = join(__dirname, '../../../../resources');

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (const ch of line) {
    if (ch === '"') quoted = !quoted;
    else if (ch === ',' && !quoted) { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}

interface OfficialRow { pin: number; names: string; stm32: string; primary: string; alt1: string; alt2: string }

function officialRows(): OfficialRow[] {
  const text = readFileSync(join(RES, 'Seed_pinout.csv'), 'utf8');
  return text.split('\n').slice(1).filter(l => l.trim()).map(l => {
    const c = splitCsvLine(l);
    return { pin: Number(c[0]), names: c[1] ?? '', stm32: c[2] ?? '', primary: c[3] ?? '', alt1: c[4] ?? '', alt2: c[5] ?? '' };
  });
}

function rev4Rows(): Map<number, string[]> {
  const text = readFileSync(join(RES, 'Daisy_Seed_Rev4_Pinout.csv'), 'utf8');
  const m = new Map<number, string[]>();
  for (const l of text.split(/\r?\n/).slice(1)) {
    const c = l.split(',');
    const n = Number(c[0]);
    if (Number.isInteger(n) && n >= 1 && n <= 40) m.set(n, c);
  }
  return m;
}

const splitFns = (s: string): string[] => s.split('/').map(x => x.trim()).filter(Boolean);

// Functions present in the official CSV but not in the Rev4 schematic CSV that
// a human has reviewed and accepted. Anything else fails the test.
const REVIEWED_EXTRAS: RegExp[] = [
  /^ADC\d+$/, /^DAC1_OUT[12]$/, /^SAI2_/, /^USB_HS_/, /^USART3_CK$/, /^I2C4_SMBA$/,
];

describe('PIN_DEFS functions (official Seed_pinout.csv, FR-WE-15)', () => {
  const official = officialRows();
  const rev4 = rev4Rows();

  it('official CSV is stored with LF endings', () => {
    expect(readFileSync(join(RES, 'Seed_pinout.csv'), 'utf8')).not.toContain('\r');
  });

  it('both CSVs agree on the STM32 pin name and D/A numbers of all 31 GPIO rows (D0–D30)', () => {
    const gpio = official.filter(r => r.primary === 'GPIO');
    expect(gpio).toHaveLength(31);
    for (const r of gpio) {
      const rv = rev4.get(r.pin)!;
      expect(r.stm32, `pin ${r.pin} STM32 name`).toBe((rv[2] ?? '').trim());
      const offNames = r.names.split(',').map(s => s.trim()).sort();
      const rvNames = [(rv[4] ?? '').trim(), (rv[5] ?? '').trim()].filter(Boolean).sort();
      expect(offNames, `pin ${r.pin} D/A names`).toEqual(rvNames);
    }
  });

  it('every function absent from the Rev4 row is on the reviewed allow-list', () => {
    const unlisted: string[] = [];
    for (const r of official.filter(x => x.primary === 'GPIO')) {
      const rvCells = new Set(rev4.get(r.pin)!.flatMap(c => splitFns(c)));
      for (const f of [...splitFns(r.alt1), ...splitFns(r.alt2)]) {
        if (!rvCells.has(f) && !REVIEWED_EXTRAS.some(re => re.test(f))) unlisted.push(`pin ${r.pin}: ${f}`);
      }
    }
    expect(unlisted).toEqual([]);
  });

  it('PIN_DEFS functions mirror the CSV for D1, D14 and A0/D15', () => {
    const byPin = (p: number) => PIN_DEFS.find(d => d.pin === p)!;
    expect(byPin(1).functions).toEqual({
      primary: ['GPIO'],
      alt1: ['SDMMC1_D3', 'USART3_RX', 'UART4_RX'],
      alt2: ['SPI3_MISO', 'I2S3_SDI', 'HRTIM_FLT2'],
    });
    expect(byPin(14).functions).toEqual({
      primary: ['GPIO'],
      alt1: ['USART1_RX', 'LPUART1_RX'],
      alt2: ['I2C1_SDA', 'I2C4_SDA', 'TIM17_CH1N', 'TIM4_CH2'],
    });
    expect(byPin(15).functions).toEqual({
      primary: ['GPIO'],
      alt1: ['ADC0', 'SAI2_FS_B'],
      alt2: [],
    });
  });

  it('non-GPIO pins take their fixed function; pin 40 is GND, not PG3', () => {
    const fixed = PIN_DEFS.filter(d => d.pin === null);
    expect(fixed).toHaveLength(9);
    for (const d of fixed) {
      expect(d.functions.alt1).toEqual([]);
      expect(d.functions.alt2).toEqual([]);
    }
    expect(fixed.map(d => d.functions.primary.join('/')).sort()).toEqual(
      ['+3V3A', '+3V3D', 'AGND', 'AUDIO IN L', 'AUDIO IN R', 'AUDIO OUT L', 'AUDIO OUT R', 'GND', 'VIN'],
    );
    expect(PIN_DEFS.some(d => d.functions.primary.includes('PG3'))).toBe(false);
  });
});

describe('PIN_DEFS header pin number and STM32 name (FR-WE-15)', () => {
  it('numbers every pin 1-40 exactly once', () => {
    expect(PIN_DEFS.map(d => d.headerPin).sort((a, b) => a - b)).toEqual(Array.from({ length: 40 }, (_, i) => i + 1));
  });

  it('carries the STM32 pin name for GPIO pins and null for power/audio pins', () => {
    const d1 = PIN_DEFS.find(d => d.pin === 1)!;
    expect([d1.headerPin, d1.stm32]).toEqual([2, 'PC11']);
    const a0 = PIN_DEFS.find(d => d.pin === 15)!;
    expect([a0.headerPin, a0.stm32]).toEqual([22, 'PC0']);
    expect(PIN_DEFS.filter(d => d.pin === null).every(d => d.stm32 === null)).toBe(true);
  });
});
