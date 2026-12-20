# M102 — libDaisy 9 Hardware Build

**Version:** 0.28.4
**Status:** in progress
**Source:** feature intake 2026-12-19 — GitHub issue #35 (libDaisy v9.0.0 available) and owner decisions to bring the emulator shim to v9 parity (devkits deferred)

## Goal

Move the managed hardware-build bundle from libDaisy v8.1.0 to v9.0.0, so that hardware builds get the ADC full-scale fix and Daisy Seed 1.2 / Seed3 detection, and refresh the Daisy knowledge corpus to the same library. After this milestone every bundled example and device probe builds against v9 in CI, existing installs move to `daisy-libs-2` on their next hardware build, and no user-facing text still names v8.1.0.

## Sprint Tasks

### [x] chore: Pin libDaisy v9.0.0 and build the daisy-libs-2 bundle (FR-HW-10)

The bundle script pins `LIBDAISY_REF = 'v8.1.0'`; v9.0.0 has been out since 2026-09-29 (issue #35).

**Affected files:** `scripts/make-daisy-libs-bundle.mjs`, `resources/daisy-libs.json`, `scripts/check-daisy-libs-updates.js`

**DoD:**
- `LIBDAISY_REF` (and the header comment) name `v9.0.0`; DaisySP pin unchanged
- `node scripts/make-daisy-libs-bundle.mjs --version 2 --write-manifest` builds libDaisy, DaisySP, every bundled example and every device probe against v9 with no error (Bet B1)
- `resources/daisy-libs.json` has version `libDaisy-v9.0.0+DaisySP-a0494a3adb67`, archive root `daisy-libs-2`, and correct url/mirrorUrl, sha256, size and extractedSize
- Every `requiredFiles` path exists in the v9 tree (Bet B2)
- `check-daisy-libs-updates` reports libDaisy up to date

---

### [ ] chore: Publish the daisy-libs-2 release (owner step) (FR-HW-10)

The manifest points to a GitHub release that has to exist before the change ships (Risk R2). Publishing is outward-facing, so the owner does it.

**Affected files:** `docs/toolchain-mirror.md`

**DoD:**
- The owner has published the `daisy-libs-2` pre-release with the archive built by the previous task (`gh release create daisy-libs-2 --prerelease ...`, per "Rebuilding and republishing")
- The manifest URL downloads the archive and the SHA-256 matches
- Done before the release PR is merged

---

### [x] test: Update tests and fixtures that hardcode the bundle version (FR-HW-10)

**Affected files:** `src/test/unit/hardware/daisy-libs-manifest.test.ts`, `src/test/unit/hardware/managed-daisy-libs.test.ts`, `src/test/unit/scripts/check-daisy-libs-updates.test.ts`

**DoD:**
- No test or fixture still expects `libDaisy-v8.1.0` or `daisy-libs-1`, except where a test checks that an old install is replaced
- A test covers replacing an existing `daisy-libs-1` install with `daisy-libs-2` (existing FR-HW-7 flow)
- `npm test` passes; `hardware-build (macos)` CI is green against `daisy-libs-2`

---

### [x] docs: Replace v8.1.0 mentions after re-checking each claim against v9 (FR-HW-10)

Several user-facing texts, dev docs and code comments name v8.1.0 or describe a v8.1.0 signature.

**Affected files:** `README.md`, `package.json`, `CONTRIBUTING.md`, `docs/toolchain-mirror.md`, `.github/workflows/test.yml`, `src/hardware/managed-daisy-libs.ts`, `src/devices/codegen/oled.ts`, `src/devices/codegen/sdcard.ts`, `emulator/shim/include/daisy/fatfs_host.h`, `emulator/shim/include/daisy/midi_event.h`, `emulator/shim/include/daisy/switch3.h`, `emulator/shim/include/dev/oled_ssd130x.h`, `tests/fatfs-shim/test_fatfs.cpp`

**DoD:**
- `grep -rn "8\.1\.0"` over the repo (excluding archives, `docs/milestones/v29/` and CHANGELOG history) returns nothing
- Each changed comment's claim (e.g. `SdmmcHandler::Init` signature, `MidiEvent` accessor const-ness, OLED transport names, `Switch3::Init`) was checked against the v9 headers, and wrong claims fixed
- The CHANGELOG entry (user-facing, no internal IDs) says hardware builds use libDaisy 9, pots reach full scale on the real board, Seed 1.2 / Seed3 are detected, and effects tuned to the old reduced range may behave slightly differently
- Manual check on a real Seed: a pot at full rotation reads ~1.0

---

### [x] chore: Refresh the Daisy knowledge corpus to libDaisy v9 (FR-HW-11)

`daisy-seed-knowledge/` and its graphify graph describe the older libDaisy (Risk R5).

**Affected files:** `daisy-seed-knowledge/`, `graphify-out/`

**DoD:**
- `daisy-seed-knowledge/` holds the libDaisy v9.0.0 docs and the matching DaisyExamples
- `graphify ./daisy-seed-knowledge/ --update` has been run
- `graphify query` about `StartReceiveRt`, `BoardVersion::DAISY_SEED_3` and `Tca9534` returns v9 content
- The local hardware-build-probe reference memory points to a built libDaisy v9
