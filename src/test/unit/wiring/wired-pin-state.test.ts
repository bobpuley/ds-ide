import { describe, it, expect } from 'vitest';
import { computePinDisplayStates, expandToWiredPins } from '../../../wiring/wired-pin-state';
import { PinDef, WiredPin } from '../../../wiring/wiring-panel';

const PIN_DEFS: PinDef[] = [
  { headerPin: 1, stm32: null, row: 0, side: 'L', pin: 0, label: 'D0', aLabel: null, adc: false, i2c: null, uart: null, spi: null, sdmmc: null, canonicalBusSignal: null, functions: { primary: [], alt1: [], alt2: [] } },
  { headerPin: 1, stm32: null, row: 1, side: 'R', pin: 15, label: 'D15', aLabel: 'A0', adc: true, i2c: null, uart: null, spi: null, sdmmc: null, canonicalBusSignal: null, functions: { primary: [], alt1: [], alt2: [] } },
  { headerPin: 1, stm32: null, row: 2, side: 'R', pin: null, label: 'GND', aLabel: null, adc: false, i2c: null, uart: null, spi: null, sdmmc: null, canonicalBusSignal: null, functions: { primary: [], alt1: [], alt2: [] } },
];

describe('computePinDisplayStates (FR-IPC-6)', () => {
  it('excludes power/special pins with a null pin number', () => {
    const states = computePinDisplayStates(PIN_DEFS, []);
    expect(states.map((s) => s.pin)).not.toContain(null);
    expect(states).toHaveLength(2);
  });

  it('marks a non-ADC unwired pin as pin-unassigned', () => {
    const states = computePinDisplayStates(PIN_DEFS, []);
    const d0 = states.find((s) => s.pin === 0)!;
    expect(d0.className).toBe('pin-unassigned');
    expect(d0.assignedId).toBeNull();
  });

  it('a free ADC-capable pin is grey like every other free pin (FR-UDM-10)', () => {
    const states = computePinDisplayStates(PIN_DEFS, []);
    const d15 = states.find((s) => s.pin === 15)!;
    expect(d15.className).toBe('pin-unassigned');
    expect(d15.assignedId).toBeNull();
  });

  it('marks a wired pin with its device-type class and assigned id', () => {
    const wired: WiredPin[] = [{ pinNumber: 0, deviceType: 'pot', id: 'vol1' }];
    const states = computePinDisplayStates(PIN_DEFS, wired);
    const d0 = states.find((s) => s.pin === 0)!;
    expect(d0.className).toBe('pin-pot');
    expect(d0.assignedId).toBe('vol1');
  });

  it('an ADC pin that gets wired loses its pin-adc class in favor of the device class', () => {
    const wired: WiredPin[] = [{ pinNumber: 15, deviceType: 'button', id: 'btn1' }];
    const states = computePinDisplayStates(PIN_DEFS, wired);
    const d15 = states.find((s) => s.pin === 15)!;
    expect(d15.className).toBe('pin-button');
  });

  it('a pin that becomes unwired again reverts to its unassigned/adc default', () => {
    const states = computePinDisplayStates(PIN_DEFS, []);
    const d0 = states.find((s) => s.pin === 0)!;
    expect(d0.className).toBe('pin-unassigned');
  });

  it('marks a wired toggle with pin-toggle (FR-DEV-7)', () => {
    const wired: WiredPin[] = [{ pinNumber: 0, deviceType: 'toggle', id: 'sw1' }];
    const states = computePinDisplayStates(PIN_DEFS, wired);
    const d0 = states.find((s) => s.pin === 0)!;
    expect(d0.className).toBe('pin-toggle');
    expect(d0.assignedId).toBe('sw1');
  });
});

describe('expandToWiredPins — RGB LED polarity (FR-DEV-48)', () => {
  it('carries the polarity onto every pin of the instance', () => {
    const pins = expandToWiredPins([{ id: 'rgb1', kind: 'rgbled', pin: 5, pins: [5, 6, 7], invert: true }]);
    expect(pins.map(p => p.invert)).toEqual([true, true, true]);
  });

  it('adds no invert key for a device without one', () => {
    const [p] = expandToWiredPins([{ id: 'b1', kind: 'button', pin: 3 }]);
    expect(p).toEqual({ pinNumber: 3, deviceType: 'button', id: 'b1' });
  });
});
