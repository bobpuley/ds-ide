# M96 — OLED Wiring Fix

**Version:** 0.27.5
**Status:** in progress
**Source:** bug intake 2026-12-05 — OLED wiring checked against `libDaisy/src/dev/oled_ssd130x.h`

## Goal

Make the OLED's wiring and generated code match real libDaisy on both standard hookups: I2C1 on D11/D12 and 4-wire SPI1 on D7 CS, D8 SCK, D9 DC, D10 MOSI, D30 RESET. A new OLED defaults to I2C1. After this milestone, the Wiring Editor shows the pins you actually solder, and a project with an OLED builds unchanged for the real board.

## Sprint Tasks

### [x] fix: Resolve the OLED's SPI1 footprint from libDaisy's 4-wire wiring (FR-DEV-46)

The SPI1 footprint is derived from the generic `SPI1_*` pins, so D9 is shown as MISO (the SSD1306 is write-only; D9 is DC) and D30 (RESET) is missing, so its conflicts are never detected.

**Affected files:** `src/devices/registry.ts`, `src/devices/attachment.ts`, `src/wiring/drop-targets.ts`, `src/wiring/peripheral-state.ts`, `src/wiring/wiring-panel.ts`, `src/test/unit/`

**DoD:**
- The registry supports an optional per-device `busFootprints` override; `resolveDeviceBusFootprint(deviceId, bus)` returns it when present and the generic `resolveBusFootprint(bus)` otherwise
- Every device-footprint call site (`resolveFootprint`, drop targets, peripheral state, wiring panel) uses the per-device resolver
- OLED on SPI1 occupies exactly D7 `SPI1_NSS`, D8 `SPI1_SCK`, D9 `OLED_DC`, D10 `SPI1_MOSI`, D30 `OLED_RESET`; OLED on I2C1 occupies exactly D11 `I2C1_SCL`, D12 `I2C1_SDA`
- Unit tests: both footprints; a control wired on D30 blocks the SPI1 drop target but not I2C1; SPI OLED and MIDI USB on `USB_HS_D` are reported as conflicting
- Footprints of all other devices are unchanged (existing tests green)

---

### [x] fix: Default a new OLED to I2C1 (FR-DEV-46)

Most SSD1306 modules are 4-pin I2C, but a new OLED is placed on SPI1.

**Affected files:** `src/devices/registry.ts`, `src/devices/codegen/oled.ts`, `src/test/unit/`

**DoD:**
- `busChoices` is `['I2C1', 'SPI1']` and `DEFAULT_BUS` is `'I2C1'`; enabling an OLED with no existing declaration writes `OledDisplay<SSD130xI2c128x64Driver>`
- An OLED already declared with the SPI driver keeps SPI1 (bus read back from source)
- The ⚠️ ASSUMPTION about `SSD130xI2c128x64Driver` in `codegen/oled.ts` is removed (name confirmed in libDaisy's `oled_ssd130x.h`)
- Unit tests updated for the new default; SPI1 remains selectable

---

### [x] fix: Generate an OLED init that compiles against real libDaisy (FR-DEV-46)

The codegen emits `ds_ide_oled.Init();`, but libDaisy's `OledDisplay::Init(Config)` has no default argument, so the project does not build for hardware; the shim hides this with `= Config()`.

**Affected files:** `src/devices/codegen/oled.ts`, `emulator/shim/include/daisy/oled_display.h`, `tests/oled-shim/test_oled.cpp`, `examples/midi-synth-oled/midi_synth_oled.cpp` (now `examples/midi-synth-oled-i2c/` and `examples/midi-synth-oled-spi/`), `ai/DAISY_IDE_AI_GUIDE.md`, `src/test/unit/devices/codegen-oled.test.ts`

**DoD:**
- The generated init line is `  ds_ide_oled.Init(decltype(ds_ide_oled)::Config());`; `isInitLine` still recognises the legacy `ds_ide_oled.Init();` line, so toggling or switching the bus replaces it
- The shim's `OledDisplay::Init` takes `const Config&` with no default argument (same signature as libDaisy); a legacy `Init();` fails the emulator build
- The bundled `midi-synth-oled` example, the OLED shim tests and the AI agent guide use the new form; the guide's OLED snippet shows the I2C1 default and states the pins for both buses
- The `midi-synth-oled` example builds both in the emulator and with the hardware Makefile (`make`) against real libDaisy
- Human-test feedback (2026-12-06): the example is split by bus into `midi-synth-oled-i2c` (I2C1) and `midi-synth-oled-spi` (SPI1), identical apart from the OLED declaration; both build for hardware
- Native suite and `npm test` green

---

### [x] chore: Verify both OLED hookups on hardware (FR-DEV-46)

**Affected files:** none (manual test)

**DoD:**
- An I2C SSD1306 module wired to D11/D12 and placed with the default bus shows the effect's output on the real Daisy Seed
- An SPI SSD1306 module wired to D7/D8/D9/D10/D30 with the bus switched to SPI1 shows the effect's output on the real Daisy Seed
- Result recorded in the PR before the sprint-close tag

> Verification record (2026-12-06): both hookups confirmed on a real Daisy Seed by the user during sprint-close human testing — I2C SSD1306 on D11/D12 with the default bus, SPI SSD1306 on D7/D8/D9/D10/D30 with SPI1.
