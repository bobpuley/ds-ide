// FR-DEV-57: the TCA9534's generated code, and reading its settings back from source.
import { describe, it, expect } from 'vitest';
import { tca9534Codegen, tca9534StateOf, changeTca9534InSource } from '../../../devices/codegen/tca9534';
import { expanderPin, expanderSlot, NUM_DIGITAL_PINS } from '../../../devices/expander-pins';
import { peripheralEditText } from '../../../wiring/peripheral-config';
import { computePeripheralDisplayStates } from '../../../wiring/peripheral-state';
import { buildOccupants } from '../../../wiring/conflict-remedy';
import { computeDropTargets, occupancyFromSource } from '../../../wiring/drop-targets';
import { computeBusBrackets } from '../../../wiring/bus-bracket';
import { computePinOverlayStates } from '../../../wiring/pin-overlay-state';
import { PIN_DEFS } from '../../../devices/pin-table.gen';

const SRC = 'int main(void)\n{\n// ds-ide:peripherals:init:begin\n// ds-ide:peripherals:init:end\n}\n// ds-ide:peripherals:begin\n// ds-ide:peripherals:end\n';
const at = (address?: number): string => peripheralEditText(SRC, 'tca9534', true, 'I2C1', address);

describe('expander pin numbers (mirrors emulator_state.h)', () => {
  it('continue after the 64 board slots, eight per address', () => {
    expect(expanderPin(0x20, 0)).toBe(64);
    expect(expanderPin(0x21, 7)).toBe(79);
    expect(expanderPin(0x3f, 7)).toBe(NUM_DIGITAL_PINS - 1);
    expect(NUM_DIGITAL_PINS).toBe(192);
  });

  it('an address no TCA9534 can have has no slot', () => {
    expect(expanderSlot(0x28)).toBeNull();
    expect(expanderPin(0x3c + 4, 0)).toBeNull();
  });
});

describe('tca9534Codegen', () => {
  it('declares one instance and initialises it as eight inputs at 0x20', () => {
    expect(tca9534Codegen.declLine()).toBe('  Tca9534 ds_ide_tca9534;');
    expect(tca9534Codegen.initLines()).toEqual([
      '  Tca9534::Config ds_ide_tca9534_cfg;',
      '  ds_ide_tca9534_cfg.Defaults();',
      '  ds_ide_tca9534_cfg.i2c_address = 0x20;',
      '  ds_ide_tca9534.Init(ds_ide_tca9534_cfg);',
      '  ds_ide_tca9534.SetConfig(0xFF); // pin directions, P0 = bit 0: 1 = input, 0 = output',
    ]);
  });

  it('writes the chosen address and removes everything it wrote', () => {
    const on = at(0x23);
    expect(on).toContain('i2c_address = 0x23;');
    expect(peripheralEditText(on, 'tca9534', false)).toBe(SRC);
  });

  it('removal leaves the effect\'s own calls alone', () => {
    const own = '    ds_ide_tca9534.WritePin(4, true);\n  ds_ide_tca9534.SetConfig(directions);\n';
    const off = peripheralEditText(at() + own, 'tca9534', false);
    expect(off).toContain(own);
  });
});

describe('settings in source', () => {
  it('reads back address and directions, in any literal form', () => {
    expect(tca9534StateOf(at(0x25))).toEqual({ address: 0x25, inputs: 0xff });
    const edited = at().replace('= 0x20', '=  33').replace('SetConfig(0xFF)', 'SetConfig(0b00001111)');
    expect(tca9534StateOf(edited)).toEqual({ address: 33, inputs: 0x0f });
  });

  it('falls back to the chip defaults when a line is missing', () => {
    expect(tca9534StateOf('  Tca9534 ds_ide_tca9534;')).toEqual({ address: 0x20, inputs: 0xff });
  });

  it('changes one pin or the address in place', () => {
    const out = changeTca9534InSource(at(), { pin: 4, input: false });
    expect(out).toContain('SetConfig(0xEF); // pin directions');
    expect(changeTca9534InSource(out, { pin: 4, input: true })).toBe(at());
    expect(tca9534StateOf(changeTca9534InSource(out, { address: 0x27 }))).toEqual({ address: 0x27, inputs: 0xef });
  });

  it('keeps CRLF line endings, and returns the text unchanged when the line is gone', () => {
    const crlf = at().replace(/\n/g, '\r\n');
    expect(changeTca9534InSource(crlf, { address: 0x21 })).toBe(crlf.replace('0x20', '0x21'));
    expect(changeTca9534InSource(SRC, { address: 0x21 })).toBe(SRC);
  });
});

describe('next to an I2C OLED', () => {
  const both = peripheralEditText(at(0x22), 'oled', true, 'I2C1');

  it('is initialised last whichever was enabled first, so the bus ends at 400 kHz', () => {
    const other = peripheralEditText(peripheralEditText(SRC, 'oled', true, 'I2C1'), 'tca9534', true, 'I2C1');
    for (const s of [both, other]) {
      expect(s.indexOf('ds_ide_oled.Init(')).toBeGreaterThan(0);
      expect(s.indexOf('ds_ide_tca9534.Init(')).toBeGreaterThan(s.indexOf('ds_ide_oled.Init('));
      expect(s.indexOf('ds_ide_tca9534.SetConfig(')).toBeLessThan(s.indexOf('// ds-ide:peripherals:init:end'));
    }
    expect(tca9534StateOf(both).address).toBe(0x22);
  });

  it('is reported with its settings, and its address reaches the conflict check', () => {
    const state = computePeripheralDisplayStates(both).find(p => p.id === 'tca9534')!;
    expect(state).toMatchObject({ enabled: true, bus: 'I2C1', expander: { address: 0x22, inputs: 0xff } });
    expect(state.pins.map(p => p.pin).sort()).toEqual([11, 12]);
    expect(buildOccupants(both).find(o => o.id === 'tca9534')!.attachment).toMatchObject({ address: 0x22 });
    expect(computePeripheralDisplayStates(SRC).find(p => p.id === 'tca9534')!.expander).toBeUndefined();
  });

  it('the I2C1 lane accepts it without a conflict, but not over an LED', () => {
    const oledOnly = peripheralEditText(SRC, 'oled', true, 'I2C1');
    expect(computeDropTargets('tca9534', PIN_DEFS, occupancyFromSource(oledOnly))).toEqual([
      expect.objectContaining({ kind: 'lane', bus: 'I2C1', conflicts: [] }),
    ]);
    const occ = { ...occupancyFromSource(oledOnly), wiredPins: [{ pinNumber: 11, deviceType: 'led' as const, id: 'l1' }] };
    expect(computeDropTargets('tca9534', PIN_DEFS, occ)[0]!.conflicts.map(c => c.id)).toEqual(['l1']);
  });

  it('draws one bracket slot per device and names both on the shared pins', () => {
    const states = computePeripheralDisplayStates(both);
    expect(computeBusBrackets(states, PIN_DEFS).map(b => [b.id, b.slot, b.slots])).toEqual([['oled', 0, 2], ['tca9534', 1, 2]]);
    const pin = computePinOverlayStates(PIN_DEFS, [], states).find(s => s.pin === 11)!;
    expect(pin.owner).toEqual({ signal: 'I2C1_SCL', owner: 'OLED + TCA9534' });
  });
});
