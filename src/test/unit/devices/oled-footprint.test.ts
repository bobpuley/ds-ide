// FR-DEV-46: the OLED's per-bus pin footprint equals libDaisy's SSD130x
// transport defaults — I2C1 on D11/D12, 4-wire SPI1 on D7 CS, D8 SCK, D9 DC,
// D10 MOSI, D30 RESET (no MISO).
import { describe, it, expect } from 'vitest';
import {
  resolveBusFootprint,
  resolveDeviceBusFootprint,
  resolveFootprint,
  findConflicts,
} from '../../../devices/attachment';
import { PIN_DEFS } from '../../../devices/pin-table.gen';
import { REGISTRY } from '../../../devices/registry';
import { computeDropTargets, type Occupancy } from '../../../wiring/drop-targets';
import { computePeripheralDisplayStates } from '../../../wiring/peripheral-state';
import { buildOccupants, checkConflict, candidateBusesFor } from '../../../wiring/conflict-remedy';
import { peripheralEditText } from '../../../wiring/peripheral-config';

const OLED_SPI1 = [
  { pin: 7, signal: 'SPI1_NSS' },
  { pin: 8, signal: 'SPI1_SCK' },
  { pin: 9, signal: 'OLED_DC' },
  { pin: 10, signal: 'SPI1_MOSI' },
  { pin: 30, signal: 'OLED_RESET' },
];
const OLED_I2C1 = [
  { pin: 11, signal: 'I2C1_SCL' },
  { pin: 12, signal: 'I2C1_SDA' },
];

const byPin = <T extends { pin: number }>(xs: T[]): T[] => [...xs].sort((a, b) => a.pin - b.pin);

describe('resolveDeviceBusFootprint (FR-DEV-46)', () => {
  it('OLED on SPI1 occupies exactly the 4-wire SPI pins plus RESET, with libDaisy signal names', () => {
    expect(byPin(resolveDeviceBusFootprint('oled', 'SPI1'))).toEqual(OLED_SPI1);
  });

  it('OLED on I2C1 occupies exactly D11 SCL and D12 SDA', () => {
    expect(byPin(resolveDeviceBusFootprint('oled', 'I2C1'))).toEqual(OLED_I2C1);
  });

  it('a device with no override for the bus falls back to the generic bus footprint', () => {
    for (const [id, bus] of [['sdcard', 'SDMMC1'], ['midiTrs', 'USART1'], ['midiUsb', 'USB_HS_D'], ['midiUsb', 'INTERNAL']] as const) {
      expect(resolveDeviceBusFootprint(id, bus)).toEqual(resolveBusFootprint(bus));
    }
    expect(resolveDeviceBusFootprint('nope', 'SPI1')).toEqual(resolveBusFootprint('SPI1'));
  });

  it('only the OLED declares a bus footprint override, and only for SPI1', () => {
    const withOverride = Object.values(REGISTRY).filter(d => d.busFootprints);
    expect(withOverride.map(d => d.id)).toEqual(['oled']);
    expect(Object.keys(REGISTRY['oled']!.busFootprints!)).toEqual(['SPI1']);
  });

  it('resolveFootprint uses the device override for a device-tagged bus attachment', () => {
    expect(byPin(resolveFootprint({ kind: 'bus', bus: 'SPI1', device: 'oled' }))).toEqual(OLED_SPI1);
    expect(resolveFootprint({ kind: 'bus', bus: 'SPI1' })).toEqual(resolveBusFootprint('SPI1'));
  });
});

describe('OLED footprint at the wiring call sites (FR-DEV-46)', () => {
  const SPI_SRC = peripheralEditText('#include "daisy_seed.h"\nint main() {\n}\n', 'oled', true, 'SPI1');

  it('peripheral display state reports the SPI1 override pins', () => {
    const oled = computePeripheralDisplayStates(SPI_SRC).find(s => s.id === 'oled')!;
    expect(oled.bus).toBe('SPI1');
    expect(byPin(oled.pins)).toEqual(OLED_SPI1);
  });

  it('a control wired on D30 blocks the SPI1 drop target but not I2C1', () => {
    const occ: Occupancy = { wiredPins: [{ pinNumber: 30, deviceType: 'button', id: 'b30' }], peripherals: [] };
    const targets = computeDropTargets('oled', PIN_DEFS, occ);
    const spi = targets.find(t => t.bus === 'SPI1')!;
    const i2c = targets.find(t => t.bus === 'I2C1')!;
    expect(spi.pins.sort((a, b) => a - b)).toEqual([7, 8, 9, 10, 30]);
    expect(spi.conflicts).toEqual([{ id: 'b30', label: 'b30 (Button)', kind: 'control' }]);
    expect(i2c.conflicts).toEqual([]);
  });

  it('an SPI OLED and MIDI USB on USB_HS_D are reported as conflicting', () => {
    const report = findConflicts([
      { id: 'oled', owner: 'OLED', attachment: { kind: 'bus', bus: 'SPI1', device: 'oled' } },
      { id: 'midiUsb', owner: 'MIDI USB', attachment: { kind: 'bus', bus: 'USB_HS_D', device: 'midiUsb' } },
    ]);
    expect(report.pinConflicts).toEqual([{ pin: 30, signal: 'OLED_RESET', owners: ['OLED', 'MIDI USB'] }]);
  });

  it('enabling MIDI USB on USB_HS_D next to an SPI OLED is rejected on D30', () => {
    const occupants = buildOccupants(SPI_SRC, 'midiUsb');
    const rejection = checkConflict({ kind: 'bus', bus: 'USB_HS_D', device: 'midiUsb' }, occupants, PIN_DEFS, candidateBusesFor);
    expect(rejection).not.toBeNull();
    expect(rejection!.blockers).toMatchObject([{ kind: 'pin', pin: 30, occupant: { id: 'oled' } }]);
    expect(rejection!.remedies).toMatchObject([{ occupantId: 'oled', targetBus: 'I2C1' }]);
  });

  it('an SPI OLED drop is blocked by MIDI USB already on USB_HS_D', () => {
    const occ: Occupancy = {
      wiredPins: [],
      peripherals: [{ id: 'midiUsb', label: 'MIDI USB', enabled: true, bus: 'USB_HS_D', pins: resolveBusFootprint('USB_HS_D') }],
    };
    const spi = computeDropTargets('oled', PIN_DEFS, occ).find(t => t.bus === 'SPI1')!;
    expect(spi.conflicts).toEqual([{ id: 'midiUsb', label: 'MIDI USB', kind: 'peripheral' }]);
  });
});
