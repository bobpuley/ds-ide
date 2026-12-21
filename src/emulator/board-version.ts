// FR-DEV-53: libDaisy v9 DaisySeed::BoardVersion names, in v9 declaration
// order (the emulator maps each name to its enum index). The value of the
// resource-scoped ds-ide.boardVersion setting is passed to the emulator at
// launch and returned by DaisySeed::CheckBoardVersion().
export const BOARD_VERSIONS = [
  'DAISY_SEED',
  'DAISY_SEED_1_1',
  'DAISY_SEED_2_DFM',
  'DAISY_SEED_1_2',
  'DAISY_SEED_3',
] as const;

export type BoardVersion = (typeof BOARD_VERSIONS)[number];

export const DEFAULT_BOARD_VERSION: BoardVersion = 'DAISY_SEED_1_1';

// A hand-edited settings.json can hold anything: an unknown value falls back
// to the default instead of reaching the emulator's argv.
export function normalizeBoardVersion(value: unknown): BoardVersion {
  return (BOARD_VERSIONS as readonly unknown[]).includes(value) ? (value as BoardVersion) : DEFAULT_BOARD_VERSION;
}
