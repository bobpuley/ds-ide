// TCA9534 I/O expander codegen (FR-DEV-57). Its address and pin directions
// live in the generated init lines and are read back from them, like every
// other device setting. The calls are libDaisy v9's (dev/tca9534.h, which
// daisy_seed.h includes); older libDaisy versions have no Tca9534.
import type { PeripheralCodegenStrategy } from './types';
import { makeSimplePeripheralCodegen } from './shared';

const NAME = 'ds_ide_tca9534';
const CFG = `${NAME}_cfg`;
const DEFAULT_ADDRESS = 0x20;
const ALL_INPUTS = 0xff;

export interface ExpanderState {
  /** 7-bit I2C address. */
  address: number;
  /** The chip's CONFIG register: bit n = 1 when pin Pn is an input. */
  inputs: number;
}

export type ExpanderChange = { address: number } | { pin: number; input: boolean };

function hexByte(value: number): string {
  return `0x${value.toString(16).toUpperCase().padStart(2, '0')}`;
}

function initLines(_bus?: string, address: number = DEFAULT_ADDRESS): string[] {
  return [
    `  Tca9534::Config ${CFG};`,
    `  ${CFG}.Defaults();`,
    `  ${CFG}.i2c_address = ${hexByte(address)};`,
    `  ${NAME}.Init(${CFG});`,
    `  ${NAME}.SetConfig(${hexByte(ALL_INPUTS)}); // pin directions, P0 = bit 0: 1 = input, 0 = output`,
  ];
}

const NUMBER = '(0[xX][0-9a-fA-F]+|0[bB][01]+|\\d+)';
const ADDRESS_RE = new RegExp(`^(\\s*${CFG}\\.i2c_address\\s*=\\s*)${NUMBER}(\\s*;[^\\n]*)$`);
const DIRECTIONS_RE = new RegExp(`^(\\s*${NAME}\\.SetConfig\\(\\s*)${NUMBER}(\\s*\\)\\s*;[^\\n]*)$`);
// The generated lines only: two-space indent, literal arguments. The effect's
// own calls on the same object (WritePin, SetConfig(variable)...) don't match.
const INIT_RE = new RegExp(
  `^  (?:Tca9534::Config ${CFG};|${CFG}\\.(?:Defaults\\(|i2c_address\\s*=)|${NAME}\\.(?:Init\\(|SetConfig\\(\\s*${NUMBER}\\s*\\)))`,
);

function byteIn(source: string, re: RegExp, fallback: number): number {
  for (const line of source.split('\n')) {
    const m = re.exec(line);
    if (m) {
      const value = Number(m[2]);
      return value <= 0xff ? value : fallback;
    }
  }
  return fallback;
}

/** The expander's settings as written in `source`; the driver's defaults for a missing line. */
export function tca9534StateOf(source: string): ExpanderState {
  return {
    address: byteIn(source, ADDRESS_RE, DEFAULT_ADDRESS),
    inputs: byteIn(source, DIRECTIONS_RE, ALL_INPUTS),
  };
}

/** Pure: `source` with one setting rewritten in place; unchanged when its init line is missing. */
export function changeTca9534InSource(source: string, change: ExpanderChange): string {
  const { inputs } = tca9534StateOf(source);
  const [re, value] = 'address' in change
    ? [ADDRESS_RE, change.address]
    : [DIRECTIONS_RE, change.input ? inputs | (1 << change.pin) : inputs & ~(1 << change.pin)];
  const lines = source.split('\n');
  const at = lines.findIndex(l => re.test(l));
  if (at === -1) return source;
  lines[at] = lines[at]!.replace(re, (_m, before: string, _old: string, after: string) => before + hexByte(value) + after);
  return lines.join('\n');
}

export const tca9534Codegen: PeripheralCodegenStrategy = {
  ...makeSimplePeripheralCodegen({ declLine: `  Tca9534 ${NAME};`, initLines: initLines() }),
  initLines,
  isInitLine: line => INIT_RE.test(line),
  expanderOf: tca9534StateOf,
  // libDaisy's I2C OLED runs I2C1 at 1 MHz and every Init sets the bus speed
  // again; the TCA9534 is a 400 kHz part, so its Init must be the last one.
  initLast: true,
};
