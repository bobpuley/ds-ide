import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import { BOARD_VERSIONS, DEFAULT_BOARD_VERSION, normalizeBoardVersion } from '../../../emulator/board-version';

// FR-DEV-53: DaisySeed::BoardVersion values, in libDaisy v9 order.
const V9_ORDER = ['DAISY_SEED', 'DAISY_SEED_1_1', 'DAISY_SEED_2_DFM', 'DAISY_SEED_1_2', 'DAISY_SEED_3'];

describe('board version (FR-DEV-53)', () => {
  it('lists every v9 BoardVersion value in v9 order', () => {
    expect([...BOARD_VERSIONS]).toEqual(V9_ORDER);
  });

  it('defaults to DAISY_SEED_1_1', () => {
    expect(DEFAULT_BOARD_VERSION).toBe('DAISY_SEED_1_1');
  });

  it.each(V9_ORDER)('keeps the valid value %s', (v) => {
    expect(normalizeBoardVersion(v)).toBe(v);
  });

  it.each([undefined, null, '', 'daisy_seed_3', 'DAISY_PATCH', 3])('falls back to the default for %j', (v) => {
    expect(normalizeBoardVersion(v)).toBe('DAISY_SEED_1_1');
  });

  it('contributes a resource-scoped ds-ide.boardVersion setting with the v9 values and the default', () => {
    const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../../../package.json'), 'utf8'));
    const sections = Array.isArray(pkg.contributes.configuration) ? pkg.contributes.configuration : [pkg.contributes.configuration];
    const setting = sections.map((s: { properties: Record<string, unknown> }) => s.properties['ds-ide.boardVersion']).find(Boolean);
    expect(setting).toMatchObject({ type: 'string', scope: 'resource', default: 'DAISY_SEED_1_1', enum: V9_ORDER });
  });
});
