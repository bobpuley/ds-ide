import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

interface Pins { libDaisyTag: string; daisySpCommit: string }
interface Upstream {
  libDaisyLatest: string; libDaisyPublished?: string; daisySpLatest: string;
  daisySpTagAhead: number; daisySpBranchAhead: number;
}
interface Report { outdated: boolean; key: string; title: string; body: string }
// eslint-disable-next-line @typescript-eslint/no-require-imports
const mod = require('../../../../scripts/check-daisy-libs-updates.js') as {
  readPins: (manifest: unknown) => Pins;
  isNewerTag: (candidate: string, current: string) => boolean;
  buildReport: (pins: Pins, upstream: Upstream) => Report;
  planIssueAction: (report: Report, open: { number: number; body: string } | null) => { action: string; number?: number };
  LABEL: string;
};

const ROOT = path.join(__dirname, '../../../..');
const pins: Pins = { libDaisyTag: 'v8.1.0', daisySpCommit: 'a0494a3adb67' };
const current: Upstream = { libDaisyLatest: 'v8.1.0', daisySpLatest: 'V1.0.0', daisySpTagAhead: 0, daisySpBranchAhead: 12 };

describe('readPins', () => {
  it('reads the libDaisy tag and DaisySP commit from the shipped manifest', () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'resources', 'daisy-libs.json'), 'utf8')) as unknown;
    const p = mod.readPins(manifest);
    expect(p.libDaisyTag).toMatch(/^v\d+\.\d+\.\d+$/);
    expect(p.daisySpCommit).toMatch(/^[0-9a-f]{7,40}$/);
  });

  it('rejects a manifest without a daisy-libs component', () => {
    expect(() => mod.readPins({ components: [{ name: 'other', version: 'x' }] })).toThrow(/daisy-libs/);
  });
});

describe('isNewerTag', () => {
  it('compares vX.Y.Z numerically, ignoring the v case', () => {
    expect(mod.isNewerTag('v9.0.0', 'v8.1.0')).toBe(true);
    expect(mod.isNewerTag('v8.10.0', 'v8.9.0')).toBe(true);
    expect(mod.isNewerTag('V1.0.0', 'v1.0.0')).toBe(false);
    expect(mod.isNewerTag('v8.0.0', 'v8.1.0')).toBe(false);
  });
});

describe('buildReport', () => {
  it('is not outdated when upstream matches, even with unreleased DaisySP commits', () => {
    expect(mod.buildReport(pins, current).outdated).toBe(false);
  });

  it('flags a newer libDaisy release and names it in the key and body', () => {
    const r = mod.buildReport(pins, { ...current, libDaisyLatest: 'v9.0.0', libDaisyPublished: '2026-09-29T17:11:03Z' });
    expect(r.outdated).toBe(true);
    expect(r.key).toBe('libDaisy=v9.0.0 DaisySP=a0494a3adb67');
    expect(r.body).toContain('<!-- daisy-libs-watch: libDaisy=v9.0.0 DaisySP=a0494a3adb67 -->');
    expect(r.body).toContain('2026-09-29');
  });

  it('flags a DaisySP release that has commits the pin lacks', () => {
    const r = mod.buildReport(pins, { ...current, daisySpLatest: 'v1.1.0', daisySpTagAhead: 3 });
    expect(r.outdated).toBe(true);
    expect(r.key).toBe('libDaisy=v8.1.0 DaisySP=v1.1.0');
  });
});

describe('planIssueAction', () => {
  const outdated = mod.buildReport(pins, { ...current, libDaisyLatest: 'v9.0.0' });
  const upToDate = mod.buildReport(pins, current);

  it('creates an issue when outdated and none is open', () => {
    expect(mod.planIssueAction(outdated, null)).toEqual({ action: 'create' });
  });

  it('leaves an open issue alone when it already reports the same versions', () => {
    expect(mod.planIssueAction(outdated, { number: 7, body: outdated.body }).action).toBe('none');
  });

  it('updates an open issue when upstream moved again', () => {
    const older = mod.buildReport(pins, { ...current, libDaisyLatest: 'v8.2.0' });
    expect(mod.planIssueAction(outdated, { number: 7, body: older.body })).toEqual({ action: 'update', number: 7 });
  });

  it('closes an open issue once the pins catch up, and does nothing otherwise', () => {
    expect(mod.planIssueAction(upToDate, { number: 7, body: outdated.body })).toEqual({ action: 'close', number: 7 });
    expect(mod.planIssueAction(upToDate, null)).toEqual({ action: 'none' });
  });
});

describe('Daisy libs watch workflow', () => {
  const yml = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'daisy-libs-watch.yml'), 'utf8');

  it('runs weekly and on demand, never on pull requests', () => {
    expect(yml).toMatch(/schedule:\s*\n\s*- cron:/);
    expect(yml).toContain('workflow_dispatch:');
    expect(yml).not.toMatch(/pull_request/);
  });

  it('may write issues only, and runs the check script with the job token', () => {
    expect(yml).toMatch(/permissions:\s*\n\s*contents: read\s*\n\s*issues: write/);
    expect(yml).toContain('node scripts/check-daisy-libs-updates.js');
    expect(yml).toContain('GH_TOKEN: ${{ github.token }}');
  });
});
