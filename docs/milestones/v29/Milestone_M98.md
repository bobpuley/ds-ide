# M98 — Hardware Build Out of the Box

**Version:** 0.27.7
**Status:** in progress
**Source:** feature intake 2026-12-06 — M96 human testing: Build for Hardware stops with "No Makefile in this project" on the bundled examples

## Goal

Make every bundled example and every new project build for the real Daisy Seed straight from the IDE, with nothing to install beyond the ARM toolchain. Daisy IDE downloads a pinned libDaisy v8.1.0 + DaisySP bundle once, builds the libraries in its global storage, and links projects to it. Examples and wizard projects ship a standard libDaisy-style Makefile, and older projects get one with a single click. After this milestone, **Build for Hardware** works on any example right after opening it, the same folder builds outside the IDE against your own libDaisy, and CI builds the examples with the Makefiles users actually get.

## Sprint Tasks

### [ ] chore: Publish the pinned libDaisy + DaisySP source bundle (FR-HW-7)

libDaisy's GitHub tag archive lacks its five submodules, so the extension needs one prepared, checksummed archive.

**Affected files:** `scripts/make-daisy-libs-bundle.mjs`, `resources/daisy-libs.json`, `docs/toolchain-mirror.md`, `src/test/unit/hardware/daisy-libs-manifest.test.ts`

**DoD:**
- The script builds `daisy-libs-1.tar.gz` from libDaisy v8.1.0 (with submodules) and DaisySP at the `vendor/DaisySP` commit, keeping only the files their Makefiles use, and fails unless `libdaisy.a` and `libdaisysp.a` build from the pruned tree
- The archive is published as pre-release `daisy-libs-1` on the ds-ide Releases page; `resources/daisy-libs.json` pins its URL, SHA-256, sizes, archive root and required files in the `ToolchainManifest` shape
- `docs/toolchain-mirror.md` documents how to rebuild and republish the bundle
- Unit test: the manifest parses with the existing validator, uses HTTPS, and names `libDaisy/core/Makefile` and `DaisySP/Makefile` among its required files

---

### [ ] feat: Install and build the managed libDaisy in global storage (FR-HW-7)

**Affected files:** `src/hardware/managed-daisy-libs.ts`, `src/toolchain/managed-toolchain.ts`, `src/toolchain/managed-toolchain-ui.ts`, `src/test/unit/hardware/managed-daisy-libs.test.ts`

**DoD:**
- Download, SHA-256 check, extraction and required-file check reuse `managed-toolchain.ts`; `make` then builds `libDaisy/` and `DaisySP/` in the temp directory with the detected ARM toolchain on `PATH`
- The install is renamed to `<globalStorage>/daisy-libs/<n>/` and its marker written only after both `build/libdaisy.a` and `build/libdaisysp.a` exist; a directory without the marker is never used
- A present install is reused without any network access; a cancelled, failed or offline attempt leaves no partial directory and reports the cause and the next step (retry, or set `ds-ide.libDaisyPath`)
- A missing ARM toolchain or `make` is reported with the existing install hint before any download starts
- Unit tests (injected download/extract/spawn): first install, reuse, checksum mismatch, build failure, cancel, missing toolchain

---

### [ ] feat: Build projects against the managed libraries through a project link (FR-HW-7)

**Affected files:** `src/commands/hardware-build.ts`, `src/hardware/project-libs-link.ts`, `package.json`, `src/test/unit/commands/hardware-build.test.ts`, `src/test/unit/hardware/project-libs-link.test.ts`

**DoD:**
- Before `make`, `<project>/.ds-ide/libs` links to the install (symlink on macOS/Linux, junction on Windows), created or corrected if missing or pointing elsewhere; a filesystem that refuses links is reported with the `ds-ide.libDaisyPath` hint
- `make` runs with `LIBDAISY_DIR=.ds-ide/libs/libDaisy DAISYSP_DIR=.ds-ide/libs/DaisySP`; Build & Flash passes the same variables
- New setting `ds-ide.libDaisyPath` (default empty): when set, the link's `libDaisy` points there and nothing is fetched; a path without `core/Makefile` or `build/libdaisy.a` is reported
- A project whose path contains spaces builds (unit test on the generated arguments; manual check in the sprint-close test)
- Unit tests: link created, corrected, kept; variables passed for build and flash; `libDaisyPath` override and its validation

---

### [ ] feat: Generate the project Makefile in the wizard and for every example (FR-HW-8)

**Affected files:** `src/hardware/project-makefile.ts`, `src/commands/create-effect-project.ts`, `examples/*/Makefile`, `README.md`, `examples/README.md`, `src/test/unit/hardware/project-makefile.test.ts`, `src/test/unit/build/examples.test.ts`, `src/test/unit/commands/create-effect-project.test.ts`

**DoD:**
- `projectMakefile({ target, source })` returns the Makefile in `04_architecture.md` (overridable `LIBDAISY_DIR` / `DAISYSP_DIR`, `USE_FATFS = 1`, DaisySP include and link lines); `TARGET` is the folder name with characters outside `[A-Za-z0-9_-]` replaced by `_`
- **Create New Effect Project** writes the Makefile and a `.gitignore` with `.ds-ide/` and `build/`
- Every `examples/*` has a `Makefile` equal to the generator's output for its folder and effect source (unit test)
- Every bundled example builds with **Build for Hardware** from a fresh install, with no manual step (manual check in the sprint-close test, macOS)
- The README's *Limitations* no longer says examples and new projects set up the emulator build only; the hardware-build section describes the managed libDaisy and `ds-ide.libDaisyPath`

---

### [ ] feat: Offer "Add Makefile" when a project has none (FR-HW-9)

**Affected files:** `src/commands/hardware-build.ts`, `src/hardware/toolchain.ts`, `src/test/unit/commands/hardware-build.test.ts`

**DoD:**
- The missing-Makefile error offers **Add Makefile**; choosing it writes `projectMakefile()` for the effect source found by `find-effect-source.ts`, then runs the build
- An existing `Makefile` is never overwritten (exclusive create); no effect source found is reported instead of writing a Makefile
- Dismissing the error writes nothing
- Unit tests: add-and-build, existing file kept, no effect source, dismissed

---

### [ ] chore: Build the examples in CI with their own Makefiles (FR-HW-8)

M97's `hardware-build` job generates a Makefile per example; once examples ship their own, CI should build exactly what users get.

**Affected files:** `.github/workflows/test.yml`, `scripts/hardware-build-examples.sh`

**DoD:**
- `hardware-build` downloads the `daisy-libs` bundle pinned in `resources/daisy-libs.json`, checks its SHA-256 and builds the libraries (cached by bundle version)
- Each example is built with its own `Makefile` and `LIBDAISY_DIR` / `DAISYSP_DIR` pointing at the bundle; the script no longer writes Makefiles for examples (the device probe keeps its generated one)
- The check stays required and green on the M98 PR
