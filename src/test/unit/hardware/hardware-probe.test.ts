import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { REGISTRY, registryIds } from '../../../devices/registry';
import { join } from 'node:path';
import { PROBES, buildProbeSource } from '../../../hardware/hardware-probe';

const SKELETON_PATH = join(__dirname, '../../../../tests/hardware-probe/probe.cpp');

const skeleton = readFileSync(SKELETON_PATH, 'utf8');

describe('gen-hardware-probe (FR-HW-6)', () => {
  it('declares every registry device in at least one probe', () => {
    const covered = new Set(PROBES.flatMap((p) => [
      ...p.controls.map((c) => c.kind as string),
      ...p.peripherals.map((x) => x.id as string),
    ]));
    expect([...covered].sort()).toEqual(registryIds().sort());
  });

  it('covers every bus/mode choice of every multi-bus peripheral', () => {
    for (const id of registryIds()) {
      const choices = REGISTRY[id]!.busChoices;
      if (!choices) continue;
      const used = PROBES.flatMap((p) => p.peripherals.filter((x) => x.id === id).map((x) => x.bus));
      expect(used.sort(), id).toEqual([...choices].sort());
    }
  });

  it('gives each control the pin count its registry entry needs', () => {
    for (const c of PROBES.flatMap((p) => p.controls)) {
      const d = REGISTRY[c.kind]!;
      expect(c.pins.length, c.id).toBe(d.attachmentKind === 'pins' ? d.pinCount : 1);
    }
  });

  it('fills the skeleton blocks with the extension codegen', () => {
    const [first, second] = PROBES.map((p) => buildProbeSource(skeleton, p));
    expect(first).toContain('Switch probeButton; // ds-ide: id=probeButton, kind=button, pin=28');
    expect(first).toContain('  hardware.adc.Init(ds_ide_adc_cfg, 2);');
    expect(first).toContain('OledDisplay<SSD130xI2c128x64Driver> ds_ide_oled;');
    expect(first).toContain('MidiUsbTransport::Config::INTERNAL;');
    expect(second).toContain('OledDisplay<SSD130x4WireSpi128x64Driver> ds_ide_oled;');
    expect(second).toContain('MidiUsbTransport::Config::EXTERNAL;');
    // Init lines land inside main(), between the init markers.
    for (const src of [first!, second!]) {
      const init = src.slice(src.indexOf('int main(void)'));
      expect(init).toContain('ds_ide_oled.Init(');
    }
  });

  it('declares an RGB LED in each polarity (FR-DEV-48)', () => {
    const all = PROBES.map((p) => buildProbeSource(skeleton, p)).join('\n');
    expect(all).toMatch(/\.Init\(daisy::seed::D\d+, daisy::seed::D\d+, daisy::seed::D\d+, false\);/);
    expect(all).toMatch(/\.Init\(daisy::seed::D\d+, daisy::seed::D\d+, daisy::seed::D\d+, true\);/);
  });

  it('is deterministic', () => {
    for (const p of PROBES) expect(buildProbeSource(skeleton, p)).toBe(buildProbeSource(skeleton, p));
  });
});
