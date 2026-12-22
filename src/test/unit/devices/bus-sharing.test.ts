// FR-DEV-56: several I2C devices share one bus at distinct addresses.
import { describe, it, expect } from 'vitest';
import { busAttachment, sharesBus, sameBusAddress, findConflicts, type Attachment } from '../../../devices/attachment';
import { REGISTRY } from '../../../devices/registry';
import { checkConflict, formatRejection, candidateBusesFor, type Occupant } from '../../../wiring/conflict-remedy';
import { PIN_DEFS } from '../../../devices/pin-table.gen';

const i2c = (address?: number, bus = 'I2C1'): Attachment => ({ kind: 'bus', bus, ...(address !== undefined ? { address } : {}) });
const oled: Occupant = { id: 'oled', label: 'OLED', kind: 'peripheral', attachment: busAttachment('oled', 'I2C1') };

describe('bus sharing rule', () => {
  it('two I2C devices at different addresses share the bus', () => {
    expect(sharesBus(i2c(0x20), i2c(0x3c))).toBe(true);
  });

  it('the same address, a missing address or another bus does not share', () => {
    expect(sharesBus(i2c(0x20), i2c(0x20))).toBe(false);
    expect(sharesBus(i2c(0x20), i2c())).toBe(false);
    expect(sharesBus(i2c(0x20), i2c(0x21, 'I2C4'))).toBe(false);
  });

  it('only I2C buses are shareable, whatever the addresses', () => {
    expect(sharesBus(i2c(1, 'SPI1'), i2c(2, 'SPI1'))).toBe(false);
  });

  it('sameBusAddress is true only for one address on one I2C bus', () => {
    expect(sameBusAddress(i2c(0x20), i2c(0x20))).toBe(true);
    expect(sameBusAddress(i2c(0x20), i2c(0x21))).toBe(false);
    expect(sameBusAddress(i2c(), i2c())).toBe(false);
  });
});

describe('busAttachment', () => {
  it('gives an OLED on I2C1 its 0x3C address, and none on SPI1', () => {
    expect(busAttachment('oled', 'I2C1')).toEqual({ kind: 'bus', bus: 'I2C1', device: 'oled', address: 0x3c });
    expect(busAttachment('oled', 'SPI1')).toEqual({ kind: 'bus', bus: 'SPI1', device: 'oled' });
  });

  it('an explicit address wins over the registry default', () => {
    expect(busAttachment('oled', 'I2C1', 0x3d)).toMatchObject({ address: 0x3d });
  });

  it('a device without an address declares none', () => {
    expect(busAttachment('sdcard', 'SDMMC1')).toEqual({ kind: 'bus', bus: 'SDMMC1', device: 'sdcard' });
  });

  it('every declared default is one of the choices', () => {
    for (const d of Object.values(REGISTRY)) if (d.address) expect(d.address.choices, d.id).toContain(d.address.default);
  });
});

describe('findConflicts on a shared bus', () => {
  const dev = (id: string, attachment: Attachment) => ({ id, owner: id, attachment });

  it('reports nothing for distinct addresses', () => {
    expect(findConflicts([dev('a', i2c(0x20)), dev('b', i2c(0x3c))]).pinConflicts).toEqual([]);
  });

  it('reports both pins for an address clash', () => {
    const { pinConflicts } = findConflicts([dev('a', i2c(0x20)), dev('b', i2c(0x20))]);
    expect(pinConflicts.map(c => c.pin).sort((x, y) => x - y)).toEqual([11, 12]);
    expect(pinConflicts[0]!.owners).toEqual(['a', 'b']);
  });

  it('a control on a shared bus conflicts with every device there', () => {
    const { pinConflicts } = findConflicts([dev('a', i2c(0x20)), dev('b', i2c(0x3c)), dev('led', { kind: 'pin', pin: 11 })]);
    expect(pinConflicts).toHaveLength(1);
    expect(pinConflicts[0]).toMatchObject({ pin: 11, owners: ['a', 'b', 'led'] });
  });
});

describe('checkConflict on a shared bus', () => {
  it('accepts a second I2C device at another address', () => {
    expect(checkConflict(i2c(0x20), [oled], PIN_DEFS, candidateBusesFor)).toBeNull();
  });

  it('rejects an address clash with one address blocker and suggests a free address', () => {
    const existing: Occupant[] = [{ id: 'exp', label: 'Expander', kind: 'peripheral', attachment: i2c(0x20) }];
    const rejection = checkConflict(i2c(0x20), existing, PIN_DEFS, () => ['I2C1'], [0x20, 0x21, 0x22])!;
    expect(rejection.blockers).toEqual([{ kind: 'address', bus: 'I2C1', address: 0x20, occupant: existing[0] }]);
    expect(rejection.remedies).toEqual([expect.objectContaining({ targetBus: 'I2C1', targetAddress: 0x21 })]);
    const text = formatRejection('TCA9534', rejection);
    expect(text).toContain('address 0x20 on I2C1 — in use by Expander');
    expect(text).toContain('Use address 0x21 instead');
  });

  it('skips addresses other devices on the bus already use', () => {
    const existing: Occupant[] = [
      { id: 'a', label: 'A', kind: 'peripheral', attachment: i2c(0x20) },
      { id: 'b', label: 'B', kind: 'peripheral', attachment: i2c(0x21) },
    ];
    expect(checkConflict(i2c(0x20), existing, PIN_DEFS, () => [], [0x20, 0x21, 0x22])!.remedies[0]!.targetAddress).toBe(0x22);
  });

  it('with no free address, falls back to moving the blocking device to another bus', () => {
    const rejection = checkConflict(busAttachment('oled', 'I2C1'), [oled], PIN_DEFS, candidateBusesFor, [0x3c])!;
    expect(rejection.remedies).toEqual([expect.objectContaining({ occupantId: 'oled', targetBus: 'SPI1' })]);
  });

  it('an occupant can move onto a bus the candidate shares with it', () => {
    // Candidate: I2C1 at 0x20 and nothing on SPI1; the SPI OLED is unaffected.
    const spiOled: Occupant = { ...oled, attachment: busAttachment('oled', 'SPI1') };
    expect(checkConflict(i2c(0x20), [spiOled], PIN_DEFS, candidateBusesFor)).toBeNull();
  });
});
