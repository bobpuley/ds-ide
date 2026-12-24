import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

// The Test workflow (.github/workflows/test.yml) gates main on both platforms:
// unit tests on macOS and Windows (FR-WIN-BLD-1), the native emulator on both
// (FR-WIN-BLD-2..4 on Windows). Checked as text so the test needs no YAML dependency.
const WORKFLOWS = path.join(__dirname, '../../../../.github/workflows');
const WORKFLOW = path.join(WORKFLOWS, 'test.yml');

describe('Test workflow', () => {
  const yml = fs.existsSync(WORKFLOW) ? fs.readFileSync(WORKFLOW, 'utf8') : '';

  it('replaces the old per-OS ci.yml and windows-ci.yml', () => {
    expect(fs.existsSync(path.join(WORKFLOWS, 'ci.yml'))).toBe(false);
    expect(fs.existsSync(path.join(WORKFLOWS, 'windows-ci.yml'))).toBe(false);
  });

  it('is named Test', () => {
    expect(yml).toMatch(/^name: Test$/m);
  });

  it('runs lint and the unit suite on a macOS runner', () => {
    expect(yml).toMatch(/runs-on:\s*macos-latest/);
    expect(yml).toMatch(/run:\s*npm run lint\b/);
  });

  it('builds and tests the native emulator on macOS, with the vendored DaisySP', () => {
    expect(yml).toMatch(/name: emulator \(macos\)/);
    expect(yml).toContain('vendor/DaisySP/Source');
    expect(yml).toMatch(/for s in tests\/\*\/run_\*\.sh/);
    expect(yml).toMatch(/run: bash tests\/runtime\/build_and_test\.sh/);
  });
});

describe('documentation-only changes', () => {
  const yml = fs.readFileSync(WORKFLOW, 'utf8');
  const jobs = new Map(yml.slice(yml.indexOf('\njobs:')).split(/^ {2}(?=[\w-]+:\s*$)/m).slice(1)
    .map(j => [j.slice(0, j.indexOf(':')), j] as const));

  it.each(['unit-macos', 'unit-windows', 'emulator-macos', 'emulator-windows', 'hardware-build-macos'])(
    '%s is skipped by a job-level if, and still runs when the changes job fails', (id) => {
      expect(jobs.get(id)).toMatch(/^ {4}needs: changes$/m);
      expect(jobs.get(id)).toContain("if: ${{ !cancelled() && needs.changes.outputs.docs_only != 'true' }}");
    });

  it('never filters the workflow by path: its jobs are required checks and would stay pending', () => {
    expect(yml).not.toMatch(/^\s*paths(-ignore)?:/m);
  });

  it('counts only docs/ as documentation, and both sides of a rename', () => {
    expect(jobs.get('changes')).toContain("grep -qv '^docs/'");
    expect(jobs.get('changes')).toContain('--no-renames');
  });

  it('always runs the document consistency tests', () => {
    expect(jobs.get('docs')).toMatch(/run: npm run test:docs$/m);
    expect(jobs.get('docs')).not.toMatch(/^ {4}(if|needs):/m);
  });
});

describe('Windows unit tests (FR-WIN-BLD-1)', () => {
  const yml = fs.existsSync(WORKFLOW) ? fs.readFileSync(WORKFLOW, 'utf8') : '';

  it('exists', () => {
    expect(fs.existsSync(WORKFLOW)).toBe(true);
  });

  it('runs on pushes and pull requests to main', () => {
    expect(yml).toMatch(/^\s*push:\s*\n\s*branches:[^\n]*\n?[^\n]*main/m);
    expect(yml).toMatch(/^\s*pull_request:\s*\n\s*branches:[^\n]*\n?[^\n]*main/m);
  });

  it('runs on a Windows runner', () => {
    expect(yml).toMatch(/runs-on:\s*windows-latest/);
  });

  it('installs without lifecycle scripts, so the macOS-only midi rebuild is not attempted', () => {
    expect(yml).toMatch(/npm ci --ignore-scripts/);
  });

  it('runs the vitest unit suite and lets a failure fail the job', () => {
    expect(yml).toMatch(/run:\s*npm run test:unit\b/);
    expect(yml).not.toMatch(/continue-on-error:\s*true/);
  });
});

describe('Windows emulator compile check (FR-WIN-BLD-2..4)', () => {
  const yml = fs.existsSync(WORKFLOW) ? fs.readFileSync(WORKFLOW, 'utf8') : '';

  it('uses the clang/MinGW (MSYS2 CLANG64) toolchain', () => {
    expect(yml).toMatch(/msys2\/setup-msys2@v2/);
    expect(yml).toMatch(/msystem:\s*CLANG64/);
  });

  it.each([
    'emulator/runtime/wav_reader.cpp',
    'emulator/runtime/session_player.cpp',
    'emulator/runtime/session_recorder.cpp',
    'emulator/runtime/platform_file.cpp',
    'emulator/shim/src/fatfs_host.cpp',
  ])('compiles %s for Windows (FR-WIN-BLD-2)', (src) => {
    expect(yml).toContain(src);
  });

  it('compiles emulator/runtime/main.cpp for Windows (FR-WIN-BLD-3)', () => {
    expect(yml).toContain('emulator/runtime/main.cpp');
  });

  it('configures the emulator CMake project with Ninja and a tracked effect fixture (FR-WIN-BLD-4)', () => {
    expect(yml).toMatch(/mingw-w64-clang-x86_64-cmake/);
    expect(yml).toMatch(/mingw-w64-clang-x86_64-ninja/);
    expect(yml).toMatch(/cmake -S emulator -B [^\s]+ -G Ninja\b/);
    expect(yml).toMatch(/-DEFFECT_SRC="\$\(cygpath -m "\$PWD"\)\/tests\/runtime\/fixtures\/passthrough\.cpp"/);
  });

  it('builds and links the full effect_emu (FR-WIN-IPC-1)', () => {
    expect(yml).toMatch(/run: cmake --build build-win\s*$/m);
    expect(yml).not.toMatch(/--target runtime_shim_obj effect_obj/);
  });

  it('runs the TCP transport runtime test as the Windows smoke test (FR-WIN-IPC-1)', () => {
    expect(yml).toMatch(/mingw-w64-clang-x86_64-python/);
    expect(yml).toMatch(/CMAKE_GENERATOR:\s*Ninja/);
    expect(yml).toMatch(/python tests\/runtime\/test_tcp_transport\.py/);
  });

  it('asserts TSan configuration is rejected on Windows (FR-WIN-BLD-4)', () => {
    expect(yml).toMatch(/-DTSAN=ON/);
  });

  // FR-HW-6 / FR-HW-8: the hardware build uses the published daisy-libs bundle
  // and the examples' own Makefiles.
  describe('hardware-build (macos)', () => {
    const job = yml.slice(yml.indexOf('hardware-build-macos:'), yml.indexOf('emulator-windows:'));
    const script = fs.readFileSync(path.join(__dirname, '../../../../scripts/hardware-build-examples.sh'), 'utf8');

    it('is a job of its own', () => {
      expect(job).toContain('name: hardware-build (macos)');
    });

    it('downloads the bundle pinned in resources/daisy-libs.json and checks its SHA-256 before using it', () => {
      expect(job).toContain('resources/daisy-libs.json');
      expect(job).toMatch(/shasum -a 256 -c/);
      expect(job.indexOf('shasum -a 256 -c')).toBeLessThan(job.indexOf('tar -xzf'));
      expect(job).not.toMatch(/git clone[^\n]*libDaisy/);
    });

    it('caches the built bundle by its version and SHA-256', () => {
      expect(job).toMatch(/key: daisy-libs-.*steps\.bundle\.outputs\.version.*steps\.bundle\.outputs\.sha256/);
    });

    it('builds each example with the Makefile it ships, not a generated one', () => {
      expect(script).toMatch(/build_example "\$WORK\/examples\/\$name"/);
      expect(script).toMatch(/ships no Makefile/);
      expect(script).toMatch(/LIBDAISY_DIR="\$LIBDAISY_DIR" DAISYSP_DIR="\$DAISYSP_DIR"/);
    });
  });
});
