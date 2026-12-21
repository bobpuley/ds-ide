# M105 — Board Version, Logger & DigitalControl

**Version:** 0.29.2
**Status:** in progress
**Source:** feature intake 2026-12-19 — GitHub issue #35 (libDaisy v9.0.0 available) and owner decisions to bring the emulator shim to v9 parity (devkits deferred)

## Goal

Add the remaining small v9 APIs to the shim: `BoardVersion`/`CheckBoardVersion()` driven by a setting, the `Logger` template with every destination including UART, and the `DigitalControl` debouncer. After this milestone v9 code that branches on the board version, logs through `Logger<LOGGER_UART>` or debounces non-GPIO inputs builds and runs in the emulator.

## Sprint Tasks

### [x] feat: Add BoardVersion, CheckBoardVersion and the ds-ide.boardVersion setting (FR-DEV-53)

**Affected files:** `emulator/shim/include/daisy/daisy_seed_class.h`, `emulator/shim/src/daisy_seed.cpp`, `emulator/runtime/main.cpp`, `package.json`, `src/emulator/manager.ts`

**DoD:**
- `DaisySeed::BoardVersion` matches v9 (`DAISY_SEED`, `DAISY_SEED_1_1`, `DAISY_SEED_2_DFM`, `DAISY_SEED_1_2`, `DAISY_SEED_3`)
- Resource-scoped `ds-ide.boardVersion`, default `DAISY_SEED_1_1`, is passed at launch and returned by `CheckBoardVersion()`
- Unit and shim tests cover every value; hardware-build probe compiles against v9

---

### [ ] feat: Add Logger with every destination, including UART Configure (FR-DEV-54)

**Affected files:** `emulator/shim/include/daisy/logger.h`, `emulator/shim/src/daisy_seed.cpp`, `tests/print-line/`

**DoD:**
- `Logger<LOGGER_NONE|INTERNAL|EXTERNAL|SEMIHOST|UART>` has v9's static API; `Configure()` exists only for `LOGGER_UART`
- Every destination except `LOGGER_NONE` prints to the `PrintLine` output; `LOGGER_NONE` prints nothing
- Hardware-build probe compiles against v9

---

### [ ] feat: Add the DigitalControl debouncer (FR-DEV-55)

**Affected files:** `emulator/shim/include/hid/digital_control.h`, `tests/switch-shim/`

**DoD:**
- `DigitalControl` has v9's API and the same debounce behaviour (test with the same input sequence as v9's logic)
- Hardware-build probe compiles against v9
