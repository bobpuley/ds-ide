import { describe, it, expect } from 'vitest';
import { computeBusBrackets, splitPinsBySide } from '../../../wiring/bus-bracket';
import { PIN_DEFS } from '../../../devices/pin-table.gen';
import type { PeripheralDisplayState } from '../../../wiring/peripheral-state';

const SDCARD_ENABLED: PeripheralDisplayState = {
  id: 'sdcard',
  label: 'SD Card',
  enabled: true,
  bus: 'SDMMC1',
  pins: [
    { pin: 1, signal: 'SDMMC1_D3' },
    { pin: 2, signal: 'SDMMC1_D2' },
    { pin: 3, signal: 'SDMMC1_D1' },
    { pin: 4, signal: 'SDMMC1_D0' },
    { pin: 5, signal: 'SDMMC1_CMD' },
    { pin: 6, signal: 'SDMMC1_CK' },
  ],
};

describe('computeBusBrackets (FR-DEV-12)', () => {
  it('produces one bracket per enabled peripheral', () => {
    const brackets = computeBusBrackets([SDCARD_ENABLED], PIN_DEFS);
    expect(brackets).toHaveLength(1);
    expect(brackets[0]!.id).toBe('sdcard');
    expect(brackets[0]!.label).toBe('SD Card');
  });

  it('spans from the topmost to bottommost row of its resolved pins', () => {
    const brackets = computeBusBrackets([SDCARD_ENABLED], PIN_DEFS);
    const rows = SDCARD_ENABLED.pins.map(rp => PIN_DEFS.find(d => d.pin === rp.pin)!.row);
    expect(brackets[0]!.minRow).toBe(Math.min(...rows));
    expect(brackets[0]!.maxRow).toBe(Math.max(...rows));
  });

  it('carries each pin with its signal name, for the tooltip', () => {
    const brackets = computeBusBrackets([SDCARD_ENABLED], PIN_DEFS);
    const pin5 = brackets[0]!.pins.find(p => p.pin === 5);
    expect(pin5?.signal).toBe('SDMMC1_CMD');
  });

  it('omits a disabled peripheral entirely', () => {
    const disabled = { ...SDCARD_ENABLED, enabled: false };
    expect(computeBusBrackets([disabled], PIN_DEFS)).toEqual([]);
  });

  it('omits a peripheral with no resolved pins (e.g. connector-attached)', () => {
    const connectorLike: PeripheralDisplayState = { id: 'midiusb', label: 'MIDI USB', enabled: true, bus: null, pins: [] };
    expect(computeBusBrackets([connectorLike], PIN_DEFS)).toEqual([]);
  });

  it('assigns the correct board side from the pin table', () => {
    const brackets = computeBusBrackets([SDCARD_ENABLED], PIN_DEFS);
    expect(brackets[0]!.side).toBe('R'); // D1–D6 are all right-side pins (FR-WE-14: board rotated 180°)
  });

  // FR-DEV-46: the SPI OLED spans both board sides (D7-D10 right, D30 left — FR-WE-14 orientation).
  it('splits a footprint that spans both board sides into one bracket per side', () => {
    const spiOled: PeripheralDisplayState = {
      id: 'oled', label: 'OLED', enabled: true, bus: 'SPI1',
      pins: [
        { pin: 7, signal: 'SPI1_NSS' }, { pin: 8, signal: 'SPI1_SCK' }, { pin: 9, signal: 'OLED_DC' },
        { pin: 10, signal: 'SPI1_MOSI' }, { pin: 30, signal: 'OLED_RESET' },
      ],
    };
    const brackets = computeBusBrackets([spiOled], PIN_DEFS);
    expect(brackets.map(b => [b.id, b.side, b.pins.map(p => p.pin)])).toEqual([
      ['oled', 'L', [30]],
      ['oled', 'R', [10, 9, 8, 7]],
    ]);
    const rowOf = (pin: number) => PIN_DEFS.find(d => d.pin === pin)!.row;
    expect([brackets[0]!.minRow, brackets[0]!.maxRow]).toEqual([rowOf(30), rowOf(30)]);
    expect([brackets[1]!.minRow, brackets[1]!.maxRow]).toEqual([rowOf(10), rowOf(7)]);
  });
});

describe('splitPinsBySide (FR-DEV-46)', () => {
  it('groups pins per board side, left first, with each side\'s row span', () => {
    const rowOf = (pin: number) => PIN_DEFS.find(d => d.pin === pin)!.row;
    expect(splitPinsBySide([30, 7, 8, 9, 10], PIN_DEFS)).toEqual([
      { side: 'L', pins: [30], minRow: rowOf(30), maxRow: rowOf(30) },
      { side: 'R', pins: [10, 9, 8, 7], minRow: rowOf(10), maxRow: rowOf(7) },
    ]);
  });

  it('returns a single segment for a one-sided footprint and none for no pins', () => {
    expect(splitPinsBySide([11, 12], PIN_DEFS).map(s => s.side)).toEqual(['R']);
    expect(splitPinsBySide([], PIN_DEFS)).toEqual([]);
  });
});
