import { describe, it, expect } from 'vitest';
import { PIN_DEFS } from '../../../devices/pin-table.gen';
import { buildPinPopoverModel, pinAltCount } from '../../../wiring/pin-popover';

const byPin = (p: number) => PIN_DEFS.find(d => d.pin === p)!;
const byHeader = (n: number) => PIN_DEFS.find(d => d.headerPin === n)!;
const names = (m: ReturnType<typeof buildPinPopoverModel>, label: string) =>
  m.groups.find(g => g.label === label)?.functions.map(f => f.name);

describe('buildPinPopoverModel (FR-WE-15)', () => {
  it('free GPIO with alternates: header, STM32 pin and Primary / Alt 1 / Alt 2 groups', () => {
    const m = buildPinPopoverModel(byPin(1), null);
    expect(m.title).toBe('Pin 2 · D1');
    expect(m.stm32).toBe('PC11');
    expect(m.ownerLine).toBeNull();
    expect(m.note).toBeNull();
    expect(m.groups.map(g => g.label)).toEqual(['Primary', 'Alt 1', 'Alt 2']);
    expect(names(m, 'Primary')).toEqual(['GPIO']);
    expect(names(m, 'Alt 1')).toEqual(['SDMMC1_D3', 'USART3_RX', 'UART4_RX']);
    expect(names(m, 'Alt 2')).toEqual(['SPI3_MISO', 'I2S3_SDI', 'HRTIM_FLT2']);
    expect(m.groups.flatMap(g => g.functions).some(f => f.inUse)).toBe(false);
  });

  it('an ADC pin lists both of its names in the header (A0 / D15)', () => {
    expect(buildPinPopoverModel(byPin(15), null).title).toBe('Pin 22 · A0 / D15');
  });

  it('omits an empty Alt group', () => {
    const m = buildPinPopoverModel(byPin(15), null); // Alt 2 is empty in the CSV
    expect(m.groups.map(g => g.label)).toEqual(['Primary', 'Alt 1']);
  });

  it('a GPIO with no alternate functions says so instead of listing groups', () => {
    const bare = { ...byPin(1), functions: { primary: ['GPIO'], alt1: [], alt2: [] } };
    const m = buildPinPopoverModel(bare, null);
    expect(m.groups).toEqual([]);
    expect(m.note).toBe('GPIO only — no alternate functions');
  });

  it('owned pin: owner line "signal · owner" and the function in use is flagged', () => {
    const m = buildPinPopoverModel(byPin(1), { signal: 'SDMMC1_D3', owner: 'SD Card' });
    expect(m.ownerLine).toBe('SDMMC1_D3 · SD Card');
    const flagged = m.groups.flatMap(g => g.functions).filter(f => f.inUse).map(f => f.name);
    expect(flagged).toEqual(['SDMMC1_D3']);
  });

  it('every occurrence of the signal is flagged (D9 lists SPI1_MISO under Alt 1 and Alt 2)', () => {
    const m = buildPinPopoverModel(byPin(9), { signal: 'SPI1_MISO', owner: 'OLED' });
    expect(m.groups.flatMap(g => g.functions).filter(f => f.inUse)).toHaveLength(2);
  });

  it('an owner signal that is not a listed function flags the Primary (GPIO) chip', () => {
    const m = buildPinPopoverModel(byPin(9), { signal: 'OLED_DC', owner: 'OLED' });
    expect(m.ownerLine).toBe('OLED_DC · OLED');
    const flagged = m.groups.flatMap(g => g.functions).filter(f => f.inUse).map(f => f.name);
    expect(flagged).toEqual(['GPIO']);
  });

  it('an owner without a signal shows a dash', () => {
    expect(buildPinPopoverModel(byPin(5), { signal: null, owner: 'SD Card' }).ownerLine).toBe('— · SD Card');
  });

  it('fixed pins (power / GND / audio) have no groups and a "fixed" note', () => {
    const gnd = buildPinPopoverModel(byHeader(40), null);
    expect(gnd.title).toBe('Pin 40 · GND');
    expect(gnd.stm32).toBeNull();
    expect(gnd.groups).toEqual([]);
    expect(gnd.note).toBe('GND — fixed, not assignable');
    expect(buildPinPopoverModel(byHeader(16), null).title).toBe('Pin 16 · AUDIO IN L');
  });
});

describe('pinAltCount (the "+n" hint)', () => {
  it('counts Alt 1 + Alt 2 functions', () => {
    expect(pinAltCount(byPin(1))).toBe(6);
    expect(pinAltCount(byPin(15))).toBe(2);
  });
  it('is 0 for fixed pins', () => {
    expect(pinAltCount(byHeader(40))).toBe(0);
  });
});
