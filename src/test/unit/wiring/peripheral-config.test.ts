import { describe, it, expect } from 'vitest';
import {
  insertPeripheralIntoSource,
  removePeripheralFromSource,
  insertPeripheralInitIntoSource,
  removePeripheralInitFromSource,
  peripheralEditText,
} from '../../../wiring/peripheral-config';
import { ensureIncludesInSource } from '../../../wiring/controls-writer';
import { isPeripheralEnabled, currentBusOf } from '../../../wiring/peripheral-state';

describe('insertPeripheralIntoSource (FR-DEV-11)', () => {
  it('appends a new peripherals block when none exists', () => {
    const result = insertPeripheralIntoSource('int main() {}\n', 'sdcard');
    expect(isPeripheralEnabled(result, 'sdcard')).toBe(true);
    expect(result).toContain('// ds-ide:peripherals:begin');
    expect(result).toContain('// ds-ide:peripherals:end');
  });

  it('is idempotent — enabling an already-enabled peripheral changes nothing', () => {
    const once = insertPeripheralIntoSource('int main() {}\n', 'sdcard');
    const twice = insertPeripheralIntoSource(once, 'sdcard');
    expect(twice).toBe(once);
  });

  it('does nothing for an id with no peripheralCodegen', () => {
    const source = 'int main() {}\n';
    expect(insertPeripheralIntoSource(source, 'pot')).toBe(source);
  });

  // FR-DEV-14: a multi-bus peripheral's declLine() varies by bus — enabling
  // it must be able to select which variant gets written, not always the
  // codegen's own default.
  it('passes an explicit bus through to a multi-bus peripheral\'s declLine()', () => {
    const result = insertPeripheralIntoSource('int main() {}\n', 'oled', 'I2C1');
    expect(result).toContain('SSD130xI2c128x64Driver');
    expect(result).not.toContain('SSD130x4WireSpi128x64Driver');
  });

  it('defaults a multi-bus peripheral to its codegen default bus when none is given', () => {
    const result = insertPeripheralIntoSource('int main() {}\n', 'oled');
    expect(result).toContain('OledDisplay<SSD130xI2c128x64Driver> ds_ide_oled;');
  });

  // FR-DEV-46: enabling an OLED with no existing declaration (the checkbox
  // path resolves the bus via currentBusOf) writes the I2C driver.
  it('enabling an undeclared OLED through the default bus writes the I2C driver', () => {
    const src = 'int main() {}\n';
    const result = peripheralEditText(src, 'oled', true, currentBusOf(src, 'oled') ?? undefined);
    expect(result).toContain('OledDisplay<SSD130xI2c128x64Driver> ds_ide_oled;');
  });
});

describe('removePeripheralFromSource (FR-DEV-11)', () => {
  it('removes the declaration line, disabling the peripheral', () => {
    const enabled = insertPeripheralIntoSource('int main() {}\n', 'sdcard');
    const disabled = removePeripheralFromSource(enabled, 'sdcard');
    expect(isPeripheralEnabled(disabled, 'sdcard')).toBe(false);
  });
});

describe('insertPeripheralInitIntoSource / removePeripheralInitFromSource (FR-DEV-11)', () => {
  it('appends an init block containing the mount call', () => {
    const withDecl = insertPeripheralIntoSource('int main() {}\n', 'sdcard');
    const withInit = insertPeripheralInitIntoSource(withDecl, 'sdcard');
    expect(withInit).toContain('// ds-ide:peripherals:init:begin');
    expect(withInit).toContain('ds_ide_sd.Init(');
    expect(withInit).toContain('ds_ide_fatfs.Init(');
  });

  it('is idempotent — a second insert does not duplicate init lines', () => {
    const withDecl = insertPeripheralIntoSource('int main() {}\n', 'sdcard');
    const once = insertPeripheralInitIntoSource(withDecl, 'sdcard');
    const twice = insertPeripheralInitIntoSource(once, 'sdcard');
    expect(twice).toBe(once);
  });

  it('removePeripheralInitFromSource strips the init lines cleanly', () => {
    const withDecl = insertPeripheralIntoSource('int main() {}\n', 'sdcard');
    const withInit = insertPeripheralInitIntoSource(withDecl, 'sdcard');
    const removed = removePeripheralInitFromSource(withInit, 'sdcard');
    expect(removed).not.toContain('ds_ide_sd.Init(');
    expect(removed).not.toContain('ds_ide_fatfs.Init(');
  });
});

describe('peripheralEditText (FR-UDM-7)', () => {
  // FR-DEV-49: enabling the OLED also adds its header, so these start from a
  // source that already has it — the comparison is about decl + init.
  const src = '#include "dev/oled_ssd130x.h"\nint main() {}\n';

  it('without a bus, writes exactly what the checkbox path wrote (current/default bus)', () => {
    for (const id of ['sdcard', 'oled', 'midiTrs', 'midiUsb']) {
      const bus = currentBusOf(src, id) ?? undefined;
      const expected = insertPeripheralInitIntoSource(insertPeripheralIntoSource(src, id, bus), id, bus);
      expect(peripheralEditText(src, id, true)).toBe(expected);
    }
  });

  it('with a dropped lane, writes that bus\'s variant', () => {
    const expected = insertPeripheralInitIntoSource(insertPeripheralIntoSource(src, 'oled', 'I2C1'), 'oled', 'I2C1');
    expect(peripheralEditText(src, 'oled', true, 'I2C1')).toBe(expected);
    expect(peripheralEditText(src, 'oled', true, 'I2C1')).toContain('SSD130xI2c128x64Driver');
    expect(peripheralEditText(src, 'midiUsb', true, 'USB_HS_D'))
      .toBe(insertPeripheralInitIntoSource(insertPeripheralIntoSource(src, 'midiUsb', 'USB_HS_D'), 'midiUsb', 'USB_HS_D'));
  });

  it('disabling removes declaration and init regardless of bus', () => {
    const on = peripheralEditText(src, 'oled', true, 'I2C1');
    expect(peripheralEditText(on, 'oled', false))
      .toBe(removePeripheralInitFromSource(removePeripheralFromSource(on, 'oled'), 'oled'));
  });
});

// FR-DEV-46: an OLED written by an earlier version has `ds_ide_oled.Init();`.
describe('legacy OLED init line (FR-DEV-46)', () => {
  const LEGACY = [
    '// ds-ide:peripherals:begin',
    '  OledDisplay<SSD130x4WireSpi128x64Driver> ds_ide_oled;',
    '// ds-ide:peripherals:end',
    'int main() {',
    '// ds-ide:peripherals:init:begin',
    '  ds_ide_oled.Init();',
    '// ds-ide:peripherals:init:end',
    '}',
    '',
  ].join('\n');

  it('switching the bus replaces it with the libDaisy-compatible init', () => {
    const off = peripheralEditText(LEGACY, 'oled', false);
    const on = peripheralEditText(off, 'oled', true, 'I2C1');
    expect(on).not.toContain('ds_ide_oled.Init();');
    expect(on).toContain('  ds_ide_oled.Init(decltype(ds_ide_oled)::Config());');
    expect(on).toContain('  OledDisplay<SSD130xI2c128x64Driver> ds_ide_oled;');
  });

  it('disabling removes it', () => {
    const off = peripheralEditText(LEGACY, 'oled', false);
    expect(off).not.toContain('ds_ide_oled');
  });
});


// FR-DEV-49: SD card and MIDI TRS written by an earlier version have
// argument-less Init calls that libDaisy rejects.
describe('legacy SD card and MIDI TRS init lines (FR-DEV-49)', () => {
  const LEGACY = [
    '// ds-ide:peripherals:begin',
    '  SdmmcHandler ds_ide_sd; FatFSInterface ds_ide_fatfs;',
    '  MidiUartHandler ds_ide_midi_trs;',
    '// ds-ide:peripherals:end',
    'int main() {',
    '// ds-ide:peripherals:init:begin',
    '  ds_ide_sd.Init();',
    '  ds_ide_fatfs.Init();',
    '  ds_ide_midi_trs.Init();',
    '// ds-ide:peripherals:init:end',
    '}',
    '',
  ].join('\n');

  it('a toggle of the SD card replaces its legacy lines with the libDaisy setup', () => {
    const on = peripheralEditText(peripheralEditText(LEGACY, 'sdcard', false), 'sdcard', true);
    expect(on).not.toContain('ds_ide_sd.Init();');
    expect(on).not.toContain('ds_ide_fatfs.Init();');
    expect(on).toContain('  ds_ide_sd.Init(ds_ide_sd_cfg);');
    expect(on).toContain('  ds_ide_fatfs.Init(FatFSInterface::Config::MEDIA_SD);');
    expect(on).toContain('  ds_ide_midi_trs.Init();'); // untouched
  });

  it('a toggle of MIDI TRS replaces its legacy line', () => {
    const on = peripheralEditText(peripheralEditText(LEGACY, 'midiTrs', false), 'midiTrs', true);
    expect(on).not.toContain('ds_ide_midi_trs.Init();');
    expect(on).toContain('  ds_ide_midi_trs.Init(MidiUartHandler::Config());');
  });

  it('disabling the SD card removes every line it wrote, config included', () => {
    const on = peripheralEditText('int main() {}\n', 'sdcard', true);
    const off = peripheralEditText(on, 'sdcard', false);
    expect(off).not.toContain('ds_ide_sd');
    expect(off).not.toContain('ds_ide_fatfs');
  });
});

// FR-DEV-49: libDaisy's daisy_seed.h does not include the OLED driver header.
describe('OLED include (FR-DEV-49)', () => {
  const SRC = [
    '#include "daisy_seed.h"',
    '#include <cmath>',
    '',
    'using namespace daisy;',
    'int main() {}',
    '',
  ].join('\n');
  const INCLUDE = '#include "dev/oled_ssd130x.h"';

  it('enabling the OLED inserts the include after the last #include', () => {
    const on = peripheralEditText(SRC, 'oled', true, 'I2C1');
    const lines = on.split('\n');
    expect(lines.slice(0, 3)).toEqual(['#include "daisy_seed.h"', '#include <cmath>', INCLUDE]);
  });

  it('never duplicates it, whichever spelling is already there', () => {
    const on = peripheralEditText(SRC, 'oled', true, 'I2C1');
    const again = peripheralEditText(peripheralEditText(on, 'oled', false), 'oled', true, 'SPI1');
    expect(again.split(INCLUDE).length - 1).toBe(1);
    const spaced = SRC.replace('#include <cmath>', '#  include <dev/oled_ssd130x.h>');
    expect(peripheralEditText(spaced, 'oled', true)).not.toContain(INCLUDE);
  });

  it('leaves the include in place when the OLED is disabled', () => {
    const on = peripheralEditText(SRC, 'oled', true, 'I2C1');
    const off = peripheralEditText(on, 'oled', false);
    expect(off).toContain(INCLUDE);
    expect(off).not.toContain('ds_ide_oled');
  });

  it('adds no include for a peripheral without one', () => {
    expect(peripheralEditText(SRC, 'sdcard', true)).not.toContain(INCLUDE);
  });

  it('puts the include on the first line of a source with no #include', () => {
    expect(ensureIncludesInSource('int main() {}\n', ['"dev/oled_ssd130x.h"'])).toBe(`${INCLUDE}\nint main() {}\n`);
  });

  it('keeps CRLF line endings', () => {
    const crlf = SRC.replace(/\n/g, '\r\n');
    const out = ensureIncludesInSource(crlf, ['"dev/oled_ssd130x.h"']);
    expect(out).toBe(crlf.replace('#include <cmath>\r\n', `#include <cmath>\r\n${INCLUDE}\r\n`));
  });
});
