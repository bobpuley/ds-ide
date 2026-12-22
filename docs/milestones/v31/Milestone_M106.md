# M106 — TCA9534 I/O Expander

**Version:** 0.29.3
**Status:** in progress
**Source:** feature intake 2026-12-19 — GitHub issue #35 (libDaisy v9.0.0 available) and owner decisions to bring the emulator shim to v9 parity (devkits deferred)

## Goal

Support the TCA9534 I2C GPIO expander from libDaisy v9 end to end: a shim `Tca9534` and minimal `I2CHandle`, an I2C bus that several devices can share at different addresses, and a registry device that can be wired, configured and played from the editors. After this milestone a user can place a TCA9534 next to an I2C OLED, use its pins as virtual buttons and LEDs, and get init code that builds for the real board.

## Sprint Tasks

### [x] feat: Add shim Tca9534 and a minimal I2CHandle (FR-DEV-56)

**Affected files:** `emulator/shim/include/dev/tca9534.h`, `emulator/shim/include/daisy/i2c_handle.h`, `emulator/shim/src/`, `tests/shim-compile/`

**DoD:**
- `Tca9534` has v9's API (owned-bus and shared-bus `Init`, pin modes, `WritePin`, `ReadInput`, ...)
- Input pins read the value the emulator supplies; output pin writes reach the emulator state
- Hardware-build probe compiles against v9

---

### [ ] feat: Allow several I2C devices on one bus at distinct addresses (FR-DEV-56)

**Affected files:** `src/devices/registry.ts`, `src/devices/attachment.ts`, `src/test/unit/devices/`

**DoD:**
- A bus-attached device can declare an address
- A TCA9534 and an I2C OLED can both be on I2C1 (D11/D12) with different addresses; an address clash is rejected with a fix suggestion
- Existing single-device bus checks (SD card, SPI OLED) behave as before

---

### [ ] feat: Add TCA9534 as a registry device with editor UI and codegen (FR-DEV-57)

**Affected files:** `src/devices/registry.ts`, `src/devices/codegen/tca9534.ts`, `src/webview/wiring-webview.ts`, `src/webview/controls/`, `src/controllers/`, `emulator/runtime/ipc_server.cpp`

**DoD:**
- The Wiring Editor palette places a TCA9534 on an I2C bus with an address 0x20–0x27 and a per-pin input/output mode
- Input pins appear as virtual buttons and output pins as virtual LEDs in the Controls Editor, through the existing `controlValue`/`controlSnapshot`/LED telemetry
- Codegen emits init code that compiles against v9 (hardware-build probe), and `controllers.yaml` round-trips the layout
- Mockup of the device card and popover evaluated before the UI is finalised
