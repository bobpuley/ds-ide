import { describe, it, expect } from 'vitest';
import { PIN_DEFS } from '../../../devices/pin-table.gen';
import { buildPinPopoverModel, functionFamily } from '../../../wiring/pin-popover';

const byPin = (p: number) => PIN_DEFS.find(d => d.pin === p)!;
const byHeader = (n: number) => PIN_DEFS.find(d => d.headerPin === n)!;
type Model = ReturnType<typeof buildPinPopoverModel>;
const group = (m: Model, label: string) => m.groups.find(g => g.label === label)?.functions.map(f => f.name);
const inUse = (m: Model) => m.groups.flatMap(g => g.functions).filter(f => f.inUse).map(f => f.name);

describe('buildPinPopoverModel (FR-WE-15, grouped by peripheral)', () => {
  it('free GPIO: header, STM32 pin, a GPIO row and one row per peripheral family', () => {
    const m = buildPinPopoverModel(byPin(1), null);
    expect(m.title).toBe('Pin 2 · D1');
    expect(m.stm32).toBe('PC11');
    expect(m.ownerLine).toBeNull();
    expect(m.note).toBeNull();
    expect(m.groups.map(g => g.label)).toEqual(['GPIO', 'SDMMC', 'UART', 'SPI / I2S', 'HRTIM']);
    expect(group(m, 'GPIO')).toEqual(['D1']);
    expect(group(m, 'SDMMC')).toEqual(['SDMMC1_D3']);
    expect(group(m, 'UART')).toEqual(['USART3_RX', 'UART4_RX']);
    expect(group(m, 'SPI / I2S')).toEqual(['SPI3_MISO', 'I2S3_SDI']);
    expect(group(m, 'HRTIM')).toEqual(['HRTIM_FLT2']);
    expect(inUse(m)).toEqual([]);
  });

  it('an ADC pin lists both of its names in the header and GPIO row (A0 / D15)', () => {
    const m = buildPinPopoverModel(byPin(15), null);
    expect(m.title).toBe('Pin 22 · A0 / D15');
    expect(group(m, 'GPIO')).toEqual(['A0 / D15']);
    expect(group(m, 'ADC')).toEqual(['ADC0']);
    expect(group(m, 'SAI')).toEqual(['SAI2_FS_B']);
  });

  it('merges Alt 1 and Alt 2 into one family row and lists a repeated function once', () => {
    const m = buildPinPopoverModel(byPin(9), null); // SPI1_MISO is in both Alt 1 and Alt 2
    const spi = group(m, 'SPI / I2S')!;
    expect(spi.filter(n => n === 'SPI1_MISO')).toHaveLength(1);
    expect(spi).toContain('SPI6_MISO');
    expect(group(m, 'UART')).toEqual(['UART7_TX']);
  });

  it('a GPIO with no alternate functions says so instead of listing families', () => {
    const bare = { ...byPin(1), functions: { primary: ['GPIO'], alt1: [], alt2: [] } };
    const m = buildPinPopoverModel(bare, null);
    expect(m.groups).toEqual([]);
    expect(m.note).toBe('GPIO only — no alternate functions');
  });

  it('owned pin: owner line "signal · owner" and the function in use is flagged', () => {
    const m = buildPinPopoverModel(byPin(1), { signal: 'SDMMC1_D3', owner: 'SD Card' });
    expect(m.ownerLine).toBe('SDMMC1_D3 · SD Card');
    expect(inUse(m)).toEqual(['SDMMC1_D3']);
  });

  it('an owner signal that is not a listed function flags the GPIO chip', () => {
    const m = buildPinPopoverModel(byPin(9), { signal: 'OLED_DC', owner: 'OLED' });
    expect(m.ownerLine).toBe('OLED_DC · OLED');
    expect(inUse(m)).toEqual(['D9']);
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

describe('buildPinPopoverModel owner line for hand-wired controls (FR-WE-17)', () => {
  const d15 = PIN_DEFS.find(d => d.pin === 15)!;
  it('highlights the ADC chip for a pot', () => {
    const m = buildPinPopoverModel(d15, { signal: 'ADC0', owner: 'Pot' });
    expect(m.ownerLine).toBe('ADC0 · Pot');
    const inUse = m.groups.flatMap(g => g.functions).filter(f => f.inUse).map(f => f.name);
    expect(inUse).toEqual(['ADC0']);
  });
  it('highlights the GPIO chip for a plain GPIO control', () => {
    const m = buildPinPopoverModel(d15, { signal: 'GPIO', owner: 'Button' });
    expect(m.ownerLine).toBe('GPIO · Button');
    const inUse = m.groups.flatMap(g => g.functions).filter(f => f.inUse).map(f => f.name);
    expect(inUse).toEqual([m.groups[0]!.functions[0]!.name]);
  });
});

describe('functionFamily', () => {
  it.each([
    ['USART3_RX', 'UART'], ['UART5_CTS', 'UART'], ['LPUART1_TX', 'UART'],
    ['SPI1_SCK', 'SPI / I2S'], ['I2S3_SDI', 'SPI / I2S'], ['I2S_CKIN', 'SPI / I2S'],
    ['I2C4_SMBA', 'I2C'], ['SDMMC1_CMD', 'SDMMC'], ['TIM2_CH4', 'TIM'], ['HRTIM_EEV1', 'HRTIM'],
    ['LPTIM2_IN2', 'LPTIM'], ['ADC3', 'ADC'], ['DAC1_OUT1', 'DAC'], ['SAI2_SD_B', 'SAI'],
    ['USB_HS_ID', 'USB'], ['D1PWREN', 'Power'], ['D2PWREN', 'Power'], ['MCO2', 'MCO'], ['WHATEVER', 'Other'],
  ])('%s → %s', (fn, fam) => {
    expect(functionFamily(fn)).toBe(fam);
  });
});
