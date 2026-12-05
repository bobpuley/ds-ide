> **v28 complete** — archived to `docs/v28/` on 2026-11-23. This file now seeds v29 planning.

# 02 — Assumptions & Risks (v29)

> **All prior versions complete** — full bet/risk history in their respective archives.
> **v23 complete** — all v23 bets held; risks resolved or managed.
> Archived: [`docs/v23/02_assumptions-and-risks.md`](v23/02_assumptions-and-risks.md).
>
> **v24 complete** — all v24 bets held; risks resolved or managed.
> Archived: [`docs/v24/02_assumptions-and-risks.md`](v24/02_assumptions-and-risks.md).
>
> **v25 complete** — all v25 bets held; risks resolved or managed.
> Archived: [`docs/v25/02_assumptions-and-risks.md`](v25/02_assumptions-and-risks.md).
>
> **v26 complete** — all v26 bets held; risks resolved or managed.
> Archived: [`docs/v26/02_assumptions-and-risks.md`](v26/02_assumptions-and-risks.md).
>
> **v27 complete** — all v27 bets held; risks resolved or managed.
> Archived: [`docs/v27/02_assumptions-and-risks.md`](v27/02_assumptions-and-risks.md).
>
> **v28 complete** — all v28 bets held; risks resolved or managed.
> Archived: [`docs/v28/02_assumptions-and-risks.md`](v28/02_assumptions-and-risks.md).

## OLED wiring (intake 2026-12-05)

- **False assumption retired — "a bus footprint is its whole `canonicalBusSignal` namespace."** True for SDMMC1 and USART1, false for the OLED's 4-wire SPI: libDaisy uses no MISO and drives DC (D9) and RESET (D30) as plain GPIOs. Replaced by a per-device footprint override (FR-DEV-46, `04_architecture.md`).
- **Assumption resolved — `SSD130xI2c128x64Driver` exists.** Confirmed in libDaisy's `src/dev/oled_ssd130x.h`, along with the transport defaults: I2C1 PB8/PB9 (D11/D12) at 0x3C; SPI1 PG10/PG11/PB5 (D7/D8/D10), DC PB4 (D9), RESET PB15 (D30).
- **Risk — a lenient shim hides hardware build failures.** The shim's `Init(const Config& = Config())` let code compile in the emulator that fails on hardware. Mitigation: the shim matches libDaisy's signature exactly. Existing projects with the legacy `ds_ide_oled.Init();` now fail in the emulator build as well; the user re-toggles the OLED or edits the line (owner decision, 2026-12-05).

> ⚠️ ASSUMPTION: the owner has both an I2C and an SPI SSD1306 module (or can borrow one) for M96's hardware check. If only one is available, the other bus is verified by building against real libDaisy only.

## Hardware build parity (review 2026-12-05)

- **False assumption retired — "a lenient shim is harmless because it does not affect emulator behaviour."** The shim's extra default arguments (`Init()` on OLED, SD, FatFS, MIDI UART; `invert = true` on RgbLed), the extra `Switch3::Debounce()`, the extra includes in `daisy_seed.h` and the `const` `MidiEvent::As*()` let generated code and 4 of 5 bundled examples compile in the emulator but not for the board. That breaks the north-star promise that the emulator is a stand-in for the hardware build. Replaced by the shim parity rule (FR-DEV-49) and the `hardware-build` check (FR-HW-6).
- **False assumption retired — "a toggle is a single-pin device" (FR-DEV-7).** libDaisy's `Switch3` reads two GPIOs; the one-pin model was a deliberate emulator simplification that cannot be wired on hardware.
- **Risk — breaking existing user projects.** The stricter shim makes projects with legacy generated lines (one-pin toggle, three-argument `RgbLed::Init`, argument-less SD/MIDI TRS/OLED `Init`) fail in the emulator build. Mitigation: the Wiring Editor recognises every legacy line by prefix and rewrites it on the next edit, and the legacy one-pin toggle is flagged. The CHANGELOG entry for 0.27.6 lists the affected lines.
- **Risk — CI time and flakiness.** The `hardware-build` job adds an ARM toolchain install and libDaisy/DaisySP builds to every PR. Mitigation: cache the toolchain and the built libraries by pinned ref.

> ⚠️ ASSUMPTION: libDaisy **v8.1.0** is the reference version for hardware parity. It is the newest tag checked locally (`ds-ide-test-proj/libDaisy`, v8.1.0-10). The extension does not ship libDaisy; users bring their own, and an older libDaisy (e.g. v5.4 in `DaisyExamples`) can differ in signatures (`dsy_gpio_pin` vs `Pin`).

> ⚠️ ASSUMPTION: the GitHub-hosted `macos-latest` runner can install `arm-none-eabi-gcc` through Homebrew within the job's time budget; if not, the job pins the Arm GNU Toolchain tarball instead.
