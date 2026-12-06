#!/usr/bin/env node
'use strict';
// Weekly upstream watch (.github/workflows/daisy-libs-watch.yml): compares the
// libDaisy tag and DaisySP commit pinned in resources/daisy-libs.json (the
// bundle Build for Hardware downloads, FR-HW-7) with electro-smith's latest
// releases, and keeps one tracking issue up to date:
//
//   newer upstream, no open issue      → open one (label daisy-libs-update)
//   newer upstream than the open issue → rewrite its body and comment
//   pins caught up, issue still open   → comment and close it
//
// A bump is never automatic: it needs a rebuilt and republished bundle and a
// check that the emulator shim still matches libDaisy (docs/toolchain-mirror.md).
// DaisySP has few tags, so only a DaisySP release that contains commits the pin
// lacks counts; commits on its default branch are reported for information only.
//
//   node scripts/check-daisy-libs-updates.js [--dry-run]
//
// Needs network and the gh CLI (GH_TOKEN with issues: write unless --dry-run).
// Deliberately not part of `npm test`.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const LABEL = 'daisy-libs-update';
const TITLE = 'Upstream libDaisy / DaisySP update available';
const MARKER_RE = /<!-- daisy-libs-watch: (.*?) -->/;

/** Reads `libDaisy-v8.1.0+DaisySP-<sha>` from the daisy-libs component of the manifest. */
function readPins(manifest) {
  const comp = (manifest.components || []).find((c) => c.name === 'daisy-libs');
  const m = comp && /^libDaisy-(.+)\+DaisySP-([0-9a-f]{7,40})$/.exec(comp.version || '');
  if (!m) throw new Error('resources/daisy-libs.json: no daisy-libs component with a "libDaisy-<tag>+DaisySP-<sha>" version');
  return { libDaisyTag: m[1], daisySpCommit: m[2] };
}

function parseVersion(tag) {
  const m = /^v?(\d+)\.(\d+)\.(\d+)$/i.exec(tag);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/** True when `candidate` is a strictly higher vX.Y.Z than `current`; unparsable tags compare by inequality. */
function isNewerTag(candidate, current) {
  const a = parseVersion(candidate);
  const b = parseVersion(current);
  if (!a || !b) return candidate !== current;
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}

/**
 * upstream: { libDaisyLatest, libDaisyPublished, daisySpLatest, daisySpTagAhead, daisySpBranchAhead }
 * where *Ahead is how many commits the tag / default branch has that the pinned DaisySP commit lacks.
 */
function buildReport(pins, upstream) {
  const libDaisy = isNewerTag(upstream.libDaisyLatest, pins.libDaisyTag);
  const daisySp = upstream.daisySpTagAhead > 0;
  const key = `libDaisy=${libDaisy ? upstream.libDaisyLatest : pins.libDaisyTag} DaisySP=${daisySp ? upstream.daisySpLatest : pins.daisySpCommit}`;
  const lines = [
    `<!-- daisy-libs-watch: ${key} -->`,
    'The libraries pinned for **Build for Hardware** (`resources/daisy-libs.json`) are behind upstream.',
    '',
    '| Library | Pinned | Latest upstream | Update |',
    '|---|---|---|---|',
    `| libDaisy | \`${pins.libDaisyTag}\` | \`${upstream.libDaisyLatest}\`${upstream.libDaisyPublished ? ` (${upstream.libDaisyPublished.slice(0, 10)})` : ''} | ${libDaisy ? '**yes**' : 'no'} |`,
    `| DaisySP | \`${pins.daisySpCommit}\` | \`${upstream.daisySpLatest}\` (${upstream.daisySpTagAhead} commits ahead of the pin) | ${daisySp ? '**yes**' : 'no'} |`,
    '',
    `DaisySP's default branch is ${upstream.daisySpBranchAhead} commits ahead of the pin (information only).`,
    '',
    'Release notes: [libDaisy](https://github.com/electro-smith/libDaisy/releases) · [DaisySP](https://github.com/electro-smith/DaisySP/releases)',
    '',
    'Updating is a planned change, not a dependency bump: review the upstream changes against the emulator shim',
    '(`emulator/shim/`) and the code generators, then rebuild and republish the bundle under a new number',
    '(`docs/toolchain-mirror.md`, "Rebuilding and republishing"). Close this issue once the new bundle ships;',
    'the weekly watch also closes it when the pins catch up.',
    '',
    '_Opened by `.github/workflows/daisy-libs-watch.yml`._',
  ];
  return { outdated: libDaisy || daisySp, key, title: TITLE, body: lines.join('\n') };
}

/**
 * Decides what to do with the tracking issue. `open` is the open issue
 * ({ number, body }) or null. Returns { action: 'none' | 'create' | 'update' | 'close', number? }.
 */
function planIssueAction(report, open) {
  if (!report.outdated) return open ? { action: 'close', number: open.number } : { action: 'none' };
  if (!open) return { action: 'create' };
  const m = MARKER_RE.exec(open.body || '');
  return m && m[1] === report.key ? { action: 'none', number: open.number } : { action: 'update', number: open.number };
}

module.exports = { readPins, isNewerTag, buildReport, planIssueAction, LABEL, TITLE };

function gh(args, input) {
  return execFileSync('gh', args, { encoding: 'utf8', input, stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'inherit'] }).trim();
}

function fetchUpstream(pins) {
  const api = (p, jq) => gh(['api', p, '--jq', jq]);
  const libDaisy = JSON.parse(api('repos/electro-smith/libDaisy/releases/latest', '{tag: .tag_name, published: .published_at}'));
  const daisySpLatest = api('repos/electro-smith/DaisySP/releases/latest', '.tag_name');
  const daisySpBranch = api('repos/electro-smith/DaisySP', '.default_branch');
  const ahead = (head) => Number(api(`repos/electro-smith/DaisySP/compare/${pins.daisySpCommit}...${encodeURIComponent(head)}`, '.ahead_by'));
  return {
    libDaisyLatest: libDaisy.tag,
    libDaisyPublished: libDaisy.published,
    daisySpLatest,
    daisySpTagAhead: ahead(daisySpLatest),
    daisySpBranchAhead: ahead(daisySpBranch),
  };
}

if (require.main === module) {
  const dryRun = process.argv.includes('--dry-run');
  const root = path.join(__dirname, '..');
  const pins = readPins(JSON.parse(fs.readFileSync(path.join(root, 'resources', 'daisy-libs.json'), 'utf8')));
  const report = buildReport(pins, fetchUpstream(pins));
  console.log(report.body);
  console.log(`\nOutdated: ${report.outdated} (${report.key})`);

  const openIssues = dryRun ? [] : JSON.parse(gh(['issue', 'list', '--label', LABEL, '--state', 'open', '--json', 'number,body', '--limit', '1']));
  const plan = planIssueAction(report, openIssues[0] || null);
  console.log(`Issue action: ${plan.action}${plan.number ? ` #${plan.number}` : ''}${dryRun ? ' (dry run, nothing changed)' : ''}`);
  if (dryRun) process.exit(0);

  if (plan.action === 'create') {
    gh(['label', 'create', LABEL, '--color', 'FBCA04', '--description', 'Newer libDaisy / DaisySP upstream than the pinned bundle', '--force']);
    gh(['issue', 'create', '--title', TITLE, '--label', LABEL, '--body-file', '-'], report.body);
  } else if (plan.action === 'update') {
    gh(['issue', 'edit', String(plan.number), '--body-file', '-'], report.body);
    gh(['issue', 'comment', String(plan.number), '--body', `Upstream moved again: ${report.key}. The description is updated.`]);
  } else if (plan.action === 'close') {
    gh(['issue', 'close', String(plan.number), '--comment', `The pinned bundle now matches upstream (libDaisy ${pins.libDaisyTag}, DaisySP ${pins.daisySpCommit}).`]);
  }
}
