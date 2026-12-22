// FR-DEV-57: the TCA9534 in the Wiring Editor's placement and device popovers.
import { describe, it, expect } from 'vitest';
import { describePlacedDevice, describePlacement, placementMessage } from '../../../wiring/device-popover';
import type { DropTarget } from '../../../wiring/drop-targets';
import type { PeripheralDisplayState } from '../../../wiring/peripheral-state';

const pins = [{ pin: 11, signal: 'I2C1_SCL' }, { pin: 12, signal: 'I2C1_SDA' }];
const oled: PeripheralDisplayState = { id: 'oled', label: 'OLED', enabled: true, bus: 'I2C1', pins };
const chip: PeripheralDisplayState = { id: 'tca9534', label: 'TCA9534', enabled: true, bus: 'I2C1', pins, expander: { address: 0x21, inputs: 0x0f } };
const lane: DropTarget = { kind: 'lane', bus: 'I2C1', pins: [11, 12], conflicts: [] };

describe('placement', () => {
  it('offers 0x20-0x27, and names the device it shares the bus with', () => {
    const m = describePlacement('tca9534', lane, [], false, [oled]);
    expect(m.address).toEqual({ value: 0x20, choices: [0x20, 0x21, 0x22, 0x23, 0x24, 0x25, 0x26, 0x27] });
    expect(m.hint).toBe('Shares the bus with the OLED (0x3C).');
  });

  it('a device being replaced is not named, and a fixed-address device offers no choice', () => {
    const replacing = { ...lane, conflicts: [{ id: 'oled', label: 'OLED', kind: 'peripheral' as const }] };
    expect(describePlacement('tca9534', replacing, [], false, [oled]).hint).toBeNull();
    const m = describePlacement('oled', lane, [], false, [chip]);
    expect(m.address).toBeNull();
    expect(m.hint).toBe('Shares the bus with the TCA9534 (0x21).');
  });

  it('posts the chosen address', () => {
    expect(placementMessage('tca9534', lane, null, undefined, 0x24))
      .toEqual({ command: 'setPeripheralEnabled', peripheralId: 'tca9534', enabled: true, bus: 'I2C1', address: 0x24 });
  });
});

describe('placed device', () => {
  it('shows the address and each pin\'s direction', () => {
    const m = describePlacedDevice({ kind: 'peripheral', id: 'tca9534' }, [], [oled, chip])!;
    expect(m.expander!.address).toBe(0x21);
    expect(m.expander!.inputs).toEqual([true, true, true, true, false, false, false, false]);
    expect(m.hint).toBe('Shares the bus with the OLED (0x3C). Inputs need external pull-ups to 3V3; the chip has none.');
  });

  it('drops the pull-up hint when every pin is an output', () => {
    const outs = { ...chip, expander: { address: 0x20, inputs: 0 } };
    expect(describePlacedDevice({ kind: 'peripheral', id: 'tca9534' }, [], [outs])!.hint).toBeNull();
  });

  it('keeps an address outside the choices selectable (a TCA9534A set in code)', () => {
    const a = { ...chip, expander: { address: 0x38, inputs: 0xff } };
    expect(describePlacedDevice({ kind: 'peripheral', id: 'tca9534' }, [], [a])!.expander!.choices).toContain(0x38);
  });

  it('other devices have no expander section', () => {
    expect(describePlacedDevice({ kind: 'peripheral', id: 'oled' }, [], [oled])!.expander).toBeNull();
  });
});
