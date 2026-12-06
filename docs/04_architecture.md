> **v28 complete** — archived to `docs/v28/` on 2026-11-23. This file now seeds v29 planning.

# 04 — Architecture (v29)

> **v23 complete** — full v23 architecture in
> [`docs/v23/04_architecture.md`](v23/04_architecture.md).
>
> **v24 complete** — full v24 architecture in
> [`docs/v24/04_architecture.md`](v24/04_architecture.md).
>
> **v25 complete** — full v25 architecture in
> [`docs/v25/04_architecture.md`](v25/04_architecture.md).
>
> **v26 complete** — full v26 architecture in
> [`docs/v26/04_architecture.md`](v26/04_architecture.md).
>
> **v27 complete** — full v27 architecture in
> [`docs/v27/04_architecture.md`](v27/04_architecture.md).
>
> **v28 complete** — full v28 architecture in
> [`docs/v28/04_architecture.md`](v28/04_architecture.md).

## OLED bus footprints (FR-DEV-46, M96)

**Per-device bus footprint override.** Bus footprints today come from `resolveBusFootprint(bus)` (`src/devices/attachment.ts`), which collects every pin whose `canonicalBusSignal` is in the bus namespace. That is right for a bus that uses its whole namespace (SDMMC1, USART1), wrong for the OLED's SPI1: it includes MISO (D9, actually used as DC) and misses RESET (D30, a plain GPIO). The registry entry (`src/devices/registry.ts`) gets an optional `busFootprints?: Record<string, { pin: number; signal: string }[]>`. A new `resolveDeviceBusFootprint(deviceId, bus)` returns the override when one exists for that bus, and `resolveBusFootprint(bus)` otherwise. Every call site that resolves a *device's* footprint (`attachment.ts` `resolveFootprint`, `wiring/drop-targets.ts`, `wiring/peripheral-state.ts`, `wiring/wiring-panel.ts`) uses it. The OLED declares an override for SPI1 only: D7 `SPI1_NSS`, D8 `SPI1_SCK`, D9 `OLED_DC`, D10 `SPI1_MOSI`, D30 `OLED_RESET`. I2C1 keeps the generic resolution (D11/D12). D30 is also `USB_HS_D_+`, so an SPI OLED and MIDI USB on `USB_HS_D` now conflict, as they do on hardware.

**Default bus.** `busChoices` becomes `['I2C1', 'SPI1']` (`peripheral-state.ts` defaults to `busChoices[0]`), and `codegen/oled.ts` `DEFAULT_BUS` becomes `'I2C1'`.

**Generated init.** The init line becomes `  ds_ide_oled.Init(decltype(ds_ide_oled)::Config());`. libDaisy's transport `Config` constructors call `Defaults()`, so the default-constructed config gives exactly the pins above on both buses. The line still starts with the `  ds_ide_oled.Init(` prefix, so `isInitLine` recognises both old and new lines. The emulator shim (`emulator/shim/include/daisy/oled_display.h`) drops its `= Config()` default argument to match libDaisy.

## Hardware build parity (FR-DEV-47/48/49, FR-HW-6, M97)

**Toggle as a `pins` device.** `registry.ts` `toggle` becomes `attachmentKind: 'pins'`, `pinCount: 2`, `pinSlots: ['A', 'B']`; `controls-writer.ts` already emits one `daisy::seed::D<p>` per pin for `pins` devices. The annotation gains `pins=a,b` like `rgbled`. The shim's `Switch3` (`emulator/shim/include/daisy/switch3.h`) takes two pins, drops `Debounce()`, and samples the virtual position inside `Read()`; the IPC toggle state (`tgl<N>`) is unchanged.

**RGB LED polarity as source state.** `controls-writer.ts`'s `pins` init line appends `, <invert>` for `rgbled`. The polarity is not a new annotation field: it is read back from the fourth `Init` argument (same "source text is the source of truth" rule as the OLED bus), defaulting to `false`. A placed RGB LED's popover offers the choice and rewrites the `Init` line through the existing source-edit runner (FR-WE-13). The shim's `RgbLed::Init` drops its `= true` default.

**Peripheral init lines.** `codegen/shared.ts`'s `makeSimplePeripheralCodegen` emits fixed lines `${prefix});`, which is where the argument-less inits come from. It takes full init lines instead (each still recognised by its prefix, so legacy lines are replaced on the next toggle). SD emits three lines: `SdmmcHandler::Config ds_ide_sd_cfg;`, `ds_ide_sd_cfg.Defaults();` and `ds_ide_sd.Init(ds_ide_sd_cfg);`, followed by `ds_ide_fatfs.Init(FatFSInterface::Config::MEDIA_SD);`.

**Peripheral includes.** `PeripheralCodegenStrategy` gains an optional `includes?: string[]`. On enable, the writer inserts each missing `#include` after the last existing `#include` line. OLED declares `"dev/oled_ssd130x.h"`. The shim provides `emulator/shim/include/dev/oled_ssd130x.h` (driver types + transport `Config`s), and the shim's `daisy_seed.h` stops including the OLED header.

**Shim parity rule.** For each shim class used by the registry, the public signatures are a subset of libDaisy v8.1.0's. This is enforced by the `hardware-build` probe (FR-HW-6), not by a separate signature diff.

**`hardware-build` CI job.** It lives in `.github/workflows/test.yml` on `macos-latest`. It installs `arm-none-eabi-gcc` (Homebrew cask, cached), checks out `electro-smith/libDaisy@v8.1.0` and `electro-smith/DaisySP` at a pinned commit (cached by ref), and builds both. It then runs `scripts/hardware-build-examples.sh`, which generates a `Makefile` per example (the examples ship none) and per probe under `tests/hardware-probe/`, and runs `make`. The probe source is produced by the codegen itself (a small `ts-node` script calling the registry's codegen for each variant), so it tests what the extension writes, not a hand copy.
