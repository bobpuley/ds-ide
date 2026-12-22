// Hardware-build probe specs (FR-HW-6). Each probe is the
// tests/hardware-probe/probe.cpp skeleton with its ds-ide blocks filled by the
// extension's own codegen (controls-writer.ts and peripheral-config.ts), so CI
// compiles what the extension writes, not a hand copy of it. Pure; the file
// I/O lives in scripts/gen-hardware-probe.ts.
import { REGISTRY, type DeviceType } from '../devices/registry';
import { insertIntoSource, insertInitIntoSource, setRgbLedInvertInSource } from '../wiring/controls-writer';
import { peripheralEditText } from '../wiring/peripheral-config';

export interface ProbeControl {
  id: string;
  kind: DeviceType;
  /** One pin for a 'pin' device; `pinCount` pins for a 'pins' device. */
  pins: number[];
  /** FR-DEV-48: an RGB LED's polarity (true = common anode); default common cathode. */
  invert?: boolean;
}

export interface ProbePeripheral {
  id: DeviceType;
  /** A busChoices value for a multi-bus/multi-mode peripheral; omitted otherwise. */
  bus?: string;
}

export interface ProbeSpec {
  name: string;
  controls: ProbeControl[];
  peripherals: ProbePeripheral[];
}

// Two probes, because a source holds at most one OLED and one MIDI USB
// handler: the first carries every control plus the default variants, the
// second the alternative OLED bus and MIDI USB mode, and a common-anode RGB
// LED. Pin overlaps between
// probes do not matter: each probe is only compiled and linked.
export const PROBES: ProbeSpec[] = [
  {
    name: 'probe_i2c_usb_internal',
    controls: [
      { id: 'probePotA', kind: 'pot', pins: [15] },
      { id: 'probePotB', kind: 'pot', pins: [16] },
      { id: 'probeButton', kind: 'button', pins: [28] },
      { id: 'probeLed', kind: 'led', pins: [23] },
      { id: 'probeToggle', kind: 'toggle', pins: [21, 22] },
      { id: 'probeRgb', kind: 'rgbled', pins: [18, 19, 20] },
      { id: 'probeEncoder', kind: 'encoder', pins: [24, 25, 26] },
    ],
    peripherals: [
      { id: 'sdcard' },
      { id: 'midiTrs' },
      { id: 'tca9534' },
      { id: 'oled', bus: 'I2C1' },
      { id: 'midiUsb', bus: 'INTERNAL' },
    ],
  },
  {
    name: 'probe_spi_usb_external',
    controls: [
      { id: 'probeRgbAnode', kind: 'rgbled', pins: [18, 19, 20], invert: true },
    ],
    peripherals: [
      { id: 'oled', bus: 'SPI1' },
      { id: 'midiUsb', bus: 'USB_HS_D' },
    ],
  },
];

function addControl(source: string, control: ProbeControl, potsSoFar: Array<{ id: string; pin: number }>): string {
  const { id, kind, pins } = control;
  const pin = pins[0];
  if (pin === undefined) throw new Error(`probe control '${id}' has no pins`);
  const multi = REGISTRY[kind]!.attachmentKind === 'pins' ? pins : undefined;
  if (kind === 'pot') potsSoFar.push({ id, pin });
  const withDecl = insertIntoSource(source, id, kind, pin, multi);
  const withInit = insertInitIntoSource(withDecl, id, kind, pin, potsSoFar, multi);
  return control.invert === undefined ? withInit : setRgbLedInvertInSource(withInit, id, control.invert);
}

/** Pure: the probe source for `spec`, built from `skeleton`. */
export function buildProbeSource(skeleton: string, spec: ProbeSpec): string {
  let source = skeleton;
  const pots: Array<{ id: string; pin: number }> = [];
  for (const control of spec.controls) source = addControl(source, control, pots);
  for (const p of spec.peripherals) source = peripheralEditText(source, p.id, true, p.bus);
  return source;
}
