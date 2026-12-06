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

> ⚠️ ASSUMPTION: libDaisy **v8.1.0** is the reference version for hardware parity. It is the newest tag checked locally (`ds-ide-test-proj/libDaisy`, v8.1.0-10). An older libDaisy (e.g. v5.4 in `DaisyExamples`) can differ in signatures (`dsy_gpio_pin` vs `Pin`). *Updated 2026-12-06:* the extension no longer leaves libDaisy to the user; it provisions v8.1.0 itself (see *Managed libDaisy* below).

> ⚠️ ASSUMPTION: the GitHub-hosted `macos-latest` runner can install `arm-none-eabi-gcc` through Homebrew within the job's time budget; if not, the job pins the Arm GNU Toolchain tarball instead.

## Managed libDaisy (intake 2026-12-06)

- **False assumption retired — "a hardware build is for users who already have a libDaisy project."** The README listed "examples and wizard projects set up the emulator build only" as a limitation, so the bundled examples, the first thing a new user opens, could not run **Build for Hardware**. That contradicts the north-star loop (emulator first, then the same source on the board). Replaced by a managed libDaisy, a `Makefile` in every example and wizard project, and an *Add Makefile* action for older projects (FR-HW-7, FR-HW-8, FR-HW-9).
- **Risk — the libDaisy source is large and comes from several repositories.** libDaisy v8.1.0 pulls in five git submodules (CMSIS_5, CMSIS-DSP, CMSIS-Device STM32H7xx, STM32H7xx_HAL_Driver, STM32_USB_Device_Library), about 290 MB checked out; GitHub's tag archive does not include them. Mitigation: fetch only what the build needs, pinned and checksummed, into global storage once per libDaisy version (see `04_architecture.md`).
- **Risk — the first hardware build is slow and needs the network.** Fetching plus building `libdaisy.a` and `libdaisysp.a` takes minutes, not seconds. Mitigation: progress notification with cancel, done once per pinned version and reused across projects; a clear message when offline; `ds-ide.libDaisyPath` for users with their own checkout or no network.
- **Risk — the emulator and the board build different DaisySP versions.** The emulator compiles the extension's bundled DaisySP (`vendor/DaisySP`, pinned submodule) and wizard projects carry their own copy in `DaisySP/`. Mitigation: the managed `libdaisysp.a` is built from the same pinned commit as `vendor/DaisySP`, which is also the source the wizard copies into new projects (`DaisySP/Source` only, so that copy cannot be built on its own). Build for Hardware always links the managed library.
- **Risk — a stale or partial managed install.** An interrupted fetch or build must not be mistaken for a usable libDaisy. Mitigation: the managed-toolchain install pattern (work in a temp directory, verify, rename into place, marker file written last).

> ⚠️ ASSUMPTION: `git` is not required on the user's machine. The fetch uses HTTPS archives with pinned SHA-256s, like the managed Windows toolchain, so it works on a machine with only VS Code and the ARM toolchain.

> ⚠️ ASSUMPTION: the ARM toolchain (`arm-none-eabi-gcc`) and `make` stay user-provided on macOS, as today. The managed libDaisy is built with whatever toolchain Build for Hardware already finds; a missing toolchain is reported with the existing install hint before any fetch starts.
- **Risk resolved — make cannot handle spaces in paths.** VS Code's global storage on macOS is under `~/Library/Application Support/`, and GNU make splits `include` and `-L` paths at spaces (verified 2026-12-06). Decision (owner, 2026-12-06): keep the managed copy in global storage, so it is removed with the extension, and give `make` only a relative path through a per-project link, `.ds-ide/libs`. This also covers Windows user names with spaces.

> ⚠️ ASSUMPTION: a directory junction (Windows) or symlink (macOS/Linux) can be created in the project folder without elevated rights. Junctions need no admin rights on NTFS; on a filesystem that refuses links (some network or synced drives), Build for Hardware reports it and suggests `ds-ide.libDaisyPath`.

