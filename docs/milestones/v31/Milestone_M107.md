# M107 — E2E: Hardware Commands

**Version:** 0.29.4
**Status:** in progress
**Source:** feature intake 2026-12-21 — `docs/raw/e2e_improvements.md` sections 1–2 (turn manual tests into e2e tests)

## Goal

Cover the three hardware-command manual tests that the existing e2e harness can already drive (stubbed VS Code prompts plus the fixture's fake toolchain): the hardware-variant prompt, memory-budget alerting and DFU flash dispatch. After this milestone `npm run test:e2e` checks these flows on every local run, and only the real flash to a board stays manual.

## Sprint Tasks

### [x] test: Cover the hardware-variant prompt and its persistence end to end (FR-TEST-3)

The existing build spec presets `ds-ide.hardwareVariant` so the prompt never shows; nothing checks the prompt itself. This task also confirms that `vscode.window` can be stubbed in the e2e host (Bet B4).

**Affected files:** `src/test/e2e/hardware-variant.test.ts`, `src/test/e2e/helpers/stub-window.ts`, `src/test/e2e/build-commands.test.ts`

**DoD:**
- With the setting cleared at every scope, the first `ds-ide.buildHardware` calls the stubbed `showQuickPick` once and writes the picked value at WorkspaceFolder scope
- A second build does not call `showQuickPick` and uses the saved value
- With the prompt dismissed (`undefined`), the build runs with `base`, nothing is written, and the next build calls `showQuickPick` again
- Each spec restores the setting and the stubs, so the other specs' order doesn't matter
- If the `vscode` module object can't be patched, Bet B4 is updated in `02_assumptions-and-risks.md` and the fallback seam is used

---

### [x] test: Cover hardware memory-budget alerting end to end (FR-TEST-4)

**Affected files:** `src/test/e2e/memory-budget.test.ts`, `src/test/e2e/helpers/stub-window.ts`

**DoD:**
- The stubbed `make` prints a linker memory-region table on stdout before closing with exit 0
- A region at or above the near-limit threshold → one `showWarningMessage` naming that region
- SDRAM used with `hardwareVariant = base` → the SDRAM `showErrorMessage`; with `65mb-sdram` → no error
- A table with every region well below the limit → no warning and no error

---

### [x] test: Cover DFU flash dispatch end to end (FR-TEST-5)

**Affected files:** `src/test/e2e/dfu-flash.test.ts`, `src/test/e2e/fixtures/basic-effect-project/fake-toolchain/dfu-util`

**DoD:**
- A fake `dfu-util` is found by `detectDfuUtil()` the way the real one is (no change to detection code just for the test)
- With a `.bin` in the fixture's `build/` and the bootloader prompt answered "Flash", `ds-ide.flash` spawns `dfu-util` once with `0x08000000:leave` and that `.bin` in its arguments
- Answering "Cancel" spawns nothing
- The `.bin` the spec creates is removed afterwards; the real flash to a board stays in the manual checklist
