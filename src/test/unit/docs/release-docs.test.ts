import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

// The changelog, README and CONTRIBUTING agree with package.json.

const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '../../../../package.json'), 'utf8'));
const changelog = fs.readFileSync(path.join(__dirname, '../../../../CHANGELOG.md'), 'utf8');

/**
 * FR-REL-1: the changelog is for end users — no requirement IDs, milestone IDs or
 * milestone names. Entries are rewritten in batches (M101); every section above the
 * `FIRST_UNREWRITTEN` heading is guarded. Set it to null once the whole file is
 * rewritten so the guard covers everything.
 */
const FIRST_UNREWRITTEN: string | null = null;

function internalIds(text: string): string[] {
  return [...text.matchAll(/\b(?:N?FR-[A-Z0-9-]+|M\d+)\b/g)].map(m => m[0]);
}

describe('CHANGELOG.md is written for end users (FR-REL-1)', () => {
  it('internalIds spots requirement and milestone IDs', () => {
    expect(internalIds('Board polish (M99) — FR-WE-14, NFR-QA-3 and M101.')).toEqual(['M99', 'FR-WE-14', 'NFR-QA-3', 'M101']);
    expect(internalIds('Pin D15 and MIDI 1.0 notes')).toEqual([]);
  });

  it('contains no requirement or milestone IDs in the rewritten entries', () => {
    const guarded = FIRST_UNREWRITTEN === null
      ? changelog
      : changelog.slice(0, changelog.indexOf(`## ${FIRST_UNREWRITTEN} `));
    expect(guarded.length).toBeGreaterThan(0);
    expect(internalIds(guarded)).toEqual([]);
  });
});

describe('documents agree with package.json', () => {
  it('version matches the latest CHANGELOG entry', () => {
    const latest = changelog.match(/^## (\S+)/m)?.[1];
    expect(latest).toBeDefined();
    expect(pkg.version).toBe(latest);
  });

  it('the README and CONTRIBUTING state the VS Code version package.json requires (FR-PRE-5)', () => {
    const [, major, minor] = pkg.engines.vscode.match(/^\^(\d+)\.(\d+)\./)!;
    const readme = fs.readFileSync(path.join(__dirname, '../../../../README.md'), 'utf8');
    expect(readme).toContain(`**VS Code** ${major}.${minor} or later`);
    const contributing = fs.readFileSync(path.join(__dirname, '../../../../CONTRIBUTING.md'), 'utf8');
    expect(contributing).toMatch(/engines/);
  });

  it('tells the user to trust the folder in the README quick start (FR-REL-1)', () => {
    const readme = fs.readFileSync(path.join(__dirname, '../../../../README.md'), 'utf8');
    const quickstart = readme.match(/^## Quickstart[\s\S]*?(?=^## )/m)?.[0] ?? '';
    expect(quickstart).toMatch(/trust/i);
  });
});
