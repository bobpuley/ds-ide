import { describe, it, expect } from 'vitest';
import { rgbLedInvertOf, RGB_LED_DEFAULT_INVERT } from '../../../devices/codegen/rgbled';

describe('rgbLedInvertOf (FR-DEV-48)', () => {
  const D = 'daisy::seed::D';
  it('defaults to common cathode (invert = false)', () => {
    expect(RGB_LED_DEFAULT_INVERT).toBe(false);
  });

  it('reads the fourth Init argument', () => {
    expect(rgbLedInvertOf([`  rgb1.Init(${D}5, ${D}6, ${D}7, true);`], 'rgb1')).toBe(true);
    expect(rgbLedInvertOf([`  rgb1.Init(${D}5, ${D}6, ${D}7, false);`], 'rgb1')).toBe(false);
    expect(rgbLedInvertOf([`rgb1.Init( ${D}5,${D}6,${D}7 ,  true );`], 'rgb1')).toBe(true);
  });

  it('reads a legacy three-argument Init as common cathode', () => {
    expect(rgbLedInvertOf([`  rgb1.Init(${D}5, ${D}6, ${D}7);`], 'rgb1')).toBe(false);
  });

  it('defaults when the instance has no Init line', () => {
    expect(rgbLedInvertOf([`  other.Init(${D}5, ${D}6, ${D}7, true);`], 'rgb1')).toBe(false);
    expect(rgbLedInvertOf([], 'rgb1')).toBe(false);
  });

  it('matches the id exactly, not as a prefix', () => {
    expect(rgbLedInvertOf([`  rgb10.Init(${D}5, ${D}6, ${D}7, true);`], 'rgb1')).toBe(false);
  });
});
