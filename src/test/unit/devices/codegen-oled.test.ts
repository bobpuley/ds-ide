import { describe, it, expect } from 'vitest';
import { oledCodegen } from '../../../devices/codegen/oled';

describe('oledCodegen (FR-DEV-14)', () => {
  // FR-DEV-46: a new OLED defaults to I2C1 (most SSD1306 modules are 4-pin I2C).
  it('emits a declaration line templated on the I2C1 driver by default', () => {
    expect(oledCodegen.declLine()).toBe('  OledDisplay<SSD130xI2c128x64Driver> ds_ide_oled;');
  });

  it('uses libDaisy\'s exact driver type names for both buses', () => {
    expect(oledCodegen.declLine('SPI1')).toBe('  OledDisplay<SSD130x4WireSpi128x64Driver> ds_ide_oled;');
    expect(oledCodegen.declLine('I2C1')).toBe('  OledDisplay<SSD130xI2c128x64Driver> ds_ide_oled;');
  });

  it('emits a different declaration line per selected bus', () => {
    const spi = oledCodegen.declLine('SPI1');
    const i2c = oledCodegen.declLine('I2C1');
    expect(spi).not.toBe(i2c);
    expect(spi).toContain('Spi');
    expect(i2c).toContain('I2c');
  });

  it('isDeclLine recognizes every bus variant of its own declLine() output', () => {
    expect(oledCodegen.isDeclLine(oledCodegen.declLine('SPI1'))).toBe(true);
    expect(oledCodegen.isDeclLine(oledCodegen.declLine('I2C1'))).toBe(true);
    expect(oledCodegen.isDeclLine('Switch3 tgl1; // ds-ide: id=tgl1, kind=toggle, pin=5')).toBe(false);
  });

  it('busOfDeclLine reads back which bus a declaration line encodes', () => {
    expect(oledCodegen.busOfDeclLine!(oledCodegen.declLine('SPI1'))).toBe('SPI1');
    expect(oledCodegen.busOfDeclLine!(oledCodegen.declLine('I2C1'))).toBe('I2C1');
    expect(oledCodegen.busOfDeclLine!('int main() {}')).toBeNull();
  });

  it('emits init lines that call Init() on the declared instance', () => {
    const lines = oledCodegen.initLines();
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.some(l => l.includes('.Init('))).toBe(true);
  });

  it('isInitLine recognizes every line initLines() produces', () => {
    for (const line of oledCodegen.initLines()) {
      expect(oledCodegen.isInitLine(line)).toBe(true);
    }
    expect(oledCodegen.isInitLine('  led1.Init(daisy::seed::D5, false);')).toBe(false);
  });

  // FR-EXT-31: unrecognized bus is structurally-impossible input (only
  // registry.ts's own busChoices should ever reach here) — throws instead
  // of silently emitting a plausible-but-wrong declaration.
  it('declLine throws a descriptive error for an unrecognized bus', () => {
    expect(() => oledCodegen.declLine('SPI9')).toThrow(/SPI9/);
  });

  // FR-DEV-46: libDaisy's OledDisplay::Init(Config) has no default argument;
  // a default-constructed Config calls the transport's Defaults().
  it('emits an init line that compiles against real libDaisy', () => {
    expect(oledCodegen.initLines()).toEqual(['  ds_ide_oled.Init(decltype(ds_ide_oled)::Config());']);
  });

  it('isInitLine still recognises the legacy argument-less init line', () => {
    expect(oledCodegen.isInitLine('  ds_ide_oled.Init();')).toBe(true);
  });
});


describe('oledCodegen includes (FR-DEV-49)', () => {
  it('declares the SSD130x driver header libDaisy\'s daisy_seed.h does not include', () => {
    expect(oledCodegen.includes).toEqual(['"dev/oled_ssd130x.h"']);
  });
});
