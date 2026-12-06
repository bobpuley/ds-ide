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
