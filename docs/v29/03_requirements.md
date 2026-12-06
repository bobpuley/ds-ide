> **v28 complete** — archived to `docs/v28/` on 2026-11-23. This file now seeds v29 planning.

# 03 — Requirements (v29)

> **v23 complete** — all v23 requirements implemented; ACs green.
> Archived: [`docs/v23/03_requirements.md`](v23/03_requirements.md).
>
> **v24 complete** — all v24 requirements implemented; ACs green.
> Archived: [`docs/v24/03_requirements.md`](v24/03_requirements.md).
>
> **v25 complete** — all v25 requirements implemented; ACs green.
> Archived: [`docs/v25/03_requirements.md`](v25/03_requirements.md).
>
> **v26 complete** — all v26 requirements implemented; ACs green.
> Archived: [`docs/v26/03_requirements.md`](v26/03_requirements.md).
>
> **v27 complete** — all v27 requirements implemented; ACs green.
> Archived: [`docs/v27/03_requirements.md`](v27/03_requirements.md).
>
> **v28 complete** — all v28 requirements implemented; ACs green.
> Archived: [`docs/v28/03_requirements.md`](v28/03_requirements.md).

## Bug fixes — OLED wiring (intake 2026-12-05)

**FR-DEV-46 — The OLED is wired like real libDaisy on both buses.** [Clarifies FR-DEV-14, which offered SPI1 and I2C1 but derived the SPI1 footprint from the generic `SPI1_*` pins and never stated the libDaisy wiring.] The OLED's pin footprint per bus equals the defaults of libDaisy's SSD130x transports:
- **I2C1:** D11 = SCL, D12 = SDA (I2C address 0x3C).
- **SPI1 (4-wire):** D7 = CS, D8 = SCK, D9 = DC, D10 = MOSI, D30 = RESET. MISO is not used.

The Wiring Editor (drop targets, pin highlights, conflicts, device popover, footprint labels) shows exactly these pins, with these signal names, for the selected bus. A newly placed OLED defaults to **I2C1**; the bus of an OLED already in the source is kept. The generated setup compiles unchanged against real libDaisy for both buses, and the emulator shim's `OledDisplay::Init` has the same signature as libDaisy's (`Init(Config)`, no default argument), so code that would not compile on hardware does not compile in the emulator either. Bundled examples and the AI agent guide use the generated form.

## Bug fixes — hardware build parity (review 2026-12-05)

**FR-DEV-47 — The toggle is a two-pin on-off-on switch.** [Corrects FR-DEV-7, which modelled `Switch3` as a single-pin device.] A toggle occupies two GPIO pins (slots `A` and `B`, allocated together like the RGB LED's pins); its middle terminal goes to GND. The generated setup is `<id>.Init(daisy::seed::D<a>, daisy::seed::D<b>);`. The emulator's `Switch3` has libDaisy's API: `Init(Pin, Pin)` and `Read()` returning `POS_CENTER` (0), `POS_UP` (1) or `POS_DOWN` (2); it has no `Debounce()`. A toggle annotation with one pin (legacy) is reported in the Wiring Editor as needing a second pin rather than silently accepted.

**FR-DEV-48 — The RGB LED's polarity is explicit.** [Gap in FR-DEV-8.] Each placed RGB LED has a polarity, *common cathode* (common leg to GND, `invert = false`, the default) or *common anode* (common leg to 3V3, `invert = true`), set in the Wiring Editor and read back from the source's `Init` call. The generated setup is `<id>.Init(D<r>, D<g>, D<b>, <invert>);`. The emulator's `RgbLed::Init` has no default for `invert`, as in libDaisy, and the emulator renders brightness the same for both polarities.

**FR-DEV-49 — Every generated device setup compiles against real libDaisy.** [Gap in FR-DEV-4 / FR-DEV-10 / FR-DEV-16.] For every device in the registry, the declarations and setup the extension generates build unchanged with the project's hardware `Makefile` against libDaisy. In particular:
- SD card: `SdmmcHandler::Config` with `Defaults()`, `ds_ide_sd.Init(cfg)`, `ds_ide_fatfs.Init(FatFSInterface::Config::MEDIA_SD)`.
- MIDI TRS: `ds_ide_midi_trs.Init(MidiUartHandler::Config())` (USART1, TX = D13, RX = D14).
- OLED: enabling it ensures `#include "dev/oled_ssd130x.h"` is present in the effect source; the include is left in place when the OLED is disabled.

No shim class accepts a call (default argument, method or overload) that the same libDaisy class rejects; the shim headers no longer include headers that `daisy_seed.h` does not include. Bundled examples and the AI agent guide use only the libDaisy API. Projects that relied on the lenient shim now fail in the emulator build with the same error they would get on hardware.

**FR-HW-6 — Bundled examples are proven to build for hardware.** A required CI check, `hardware-build (macos)`, installs `arm-none-eabi-gcc`, checks out libDaisy and DaisySP at pinned tags, and builds with the hardware `Makefile`: every example under `examples/`, plus a probe effect that declares every registry device in every bus/mode variant (OLED on I2C1 and SPI1, MIDI USB internal and external, RGB LED in both polarities). Any compile or link error fails the check. It is added to the `main` ruleset next to the existing required checks.

## Hardware build out of the box (intake 2026-12-06)

**FR-HW-7 — Daisy IDE provides libDaisy and DaisySP for hardware builds.** [Gap: Build for Hardware assumed the user had a libDaisy checkout; README *Limitations*.] When **Build for Hardware** runs and `ds-ide.libDaisyPath` is empty, the extension makes sure a managed copy exists in its global storage, then passes it to `make`:
- libDaisy at the pinned tag **v8.1.0** (the shim's reference version, FR-DEV-49), built into `libdaisy.a`, and DaisySP at the same commit as the bundled `vendor/DaisySP`, built into `libdaisysp.a`, both with the toolchain Build for Hardware already uses.
- It is fetched and built once per pinned version and reused by every project and every later build. A progress notification shows the steps and can be cancelled. A cancelled, failed or offline attempt leaves no partial copy and says what went wrong and what to do (retry, or set `ds-ide.libDaisyPath`).
- A missing ARM toolchain or `make` is reported, with the existing install hint, before anything is fetched.
- The managed copy lives in VS Code's global storage, so uninstalling the extension removes it. Projects reach it through a link at `.ds-ide/libs` in the project folder, so the build works whatever the storage path or the user name contains (spaces included).
- `ds-ide.libDaisyPath` (new setting, default empty) points at the user's own libDaisy checkout. When set, it is used instead of the managed copy and nothing is fetched. A path without `core/Makefile` or `build/libdaisy.a` is reported as such. DaisySP is still the managed copy.

**FR-HW-8 — Every example and every new project ships a Makefile.** [Gap: examples and wizard projects set up only the emulator build.] Each bundled example and each project created by **Create New Effect Project** has a libDaisy-style `Makefile` at its root: `TARGET`, `CPP_SOURCES` (the effect source), `LIBDAISY_DIR ?= …` and `DAISYSP_DIR ?= …` with defaults for the usual side-by-side checkout layout, the DaisySP include and link lines, and `include $(LIBDAISY_DIR)/core/Makefile`. Build for Hardware passes the paths from FR-HW-7 on the `make` command line, so the defaults matter only outside the IDE. Every bundled example builds for the board this way with no manual step. A new project also gets a `.gitignore` with `.ds-ide/` and `build/`. The emulator build ignores the Makefile. The README no longer lists hardware builds of examples and new projects as a limitation. The `hardware-build` CI check (FR-HW-6) builds the examples with their own Makefiles instead of generated ones.

**FR-HW-9 — A project without a Makefile can get one in one click.** [Extends FR-PRE-3.] When Build for Hardware finds no Makefile, the error offers **Add Makefile**. It writes the FR-HW-8 Makefile for the project's effect source (`TARGET` from the folder name, made a valid make name), never overwrites an existing file, and then runs the build. Dismissing the error changes nothing.

