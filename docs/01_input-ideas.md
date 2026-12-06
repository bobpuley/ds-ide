> **v28 complete** — archived to `docs/v28/` on 2026-11-23. This file now seeds v29 planning.

# 01 — Input Ideas (v29)

> **v1 complete** — ds-ide 0.1.0–0.1.7 (M0–M7), all ACs green. Full v1 ideas archived in
> [`docs/v1/01_input-ideas.md`](v1/01_input-ideas.md).
>
> **v2 complete** — ds-ide 0.2.0–0.2.9 (M8–M15), all ACs green. Full v2 ideas archived in
> [`docs/v2/01_input-ideas.md`](v2/01_input-ideas.md).
>
> **v3 complete** — ds-ide 0.3.0–0.3.3 (M16–M18), all ACs green. Full v3 ideas archived in
> [`docs/v3/01_input-ideas.md`](v3/01_input-ideas.md).
>
> **v4 complete** — ds-ide 0.4.0–0.4.3 (M19–M22), all ACs green. Full v4 ideas archived in
> [`docs/v4/01_input-ideas.md`](v4/01_input-ideas.md).
>
> **v5 complete** — ds-ide 0.5.0–0.5.1 (M23–M24), all ACs green. Full v5 ideas archived in
> [`docs/v5/01_input-ideas.md`](v5/01_input-ideas.md).
>
> **v6 complete** — archived to `docs/v6/` on 2026-06-21. Full v6 ideas archived in
> [`docs/v6/01_input-ideas.md`](v6/01_input-ideas.md).
>
> **v7 complete** — archived to `docs/v7/` on 2026-06-21. Full v7 ideas archived in
> [`docs/v7/01_input-ideas.md`](v7/01_input-ideas.md).
>
> **v8 complete** — archived to `docs/v8/` on 2026-06-22. Full v8 ideas archived in
> [`docs/v8/01_input-ideas.md`](v8/01_input-ideas.md).
>
> **v9 complete** — archived to `docs/v9/` on 2026-06-29. Full v9 ideas archived in
> [`docs/v9/01_input-ideas.md`](v9/01_input-ideas.md).
>
> **v10 complete** — archived to `docs/v10/` on 2026-06-30. Full v10 ideas archived in
> [`docs/v10/01_input-ideas.md`](v10/01_input-ideas.md).
>
> **v11 complete** — archived to `docs/v11/` on 2026-07-04. Full v11 ideas archived in
> [`docs/v11/01_input-ideas.md`](v11/01_input-ideas.md).
>
> **v12 complete** — archived to `docs/v12/` on 2026-07-05. Full v12 ideas archived in
> [`docs/v12/01_input-ideas.md`](v12/01_input-ideas.md).
>
> **v13 complete** — archived to `docs/v13/` on 2026-07-05. Full v13 ideas archived in
> [`docs/v13/01_input-ideas.md`](v13/01_input-ideas.md).
>
> **v14 complete** — archived to `docs/v14/` on 2026-07-22. Full v14 ideas archived in
> [`docs/v14/01_input-ideas.md`](v14/01_input-ideas.md).
>
> **v15 complete** — archived to `docs/v15/` on 2026-07-25. Full v15 ideas archived in
> [`docs/v15/01_input-ideas.md`](v15/01_input-ideas.md).
>
> **v16 complete** — archived to `docs/v16/` on 2026-07-25. Full v16 ideas archived in
> [`docs/v16/01_input-ideas.md`](v16/01_input-ideas.md).
>
> **v17 complete** — archived to `docs/v17/` on 2026-08-23. Full v17 ideas archived in
> [`docs/v17/01_input-ideas.md`](v17/01_input-ideas.md).
>
> **v18 complete** — archived to `docs/v18/` on 2026-08-25. Full v18 ideas archived in
> [`docs/v18/01_input-ideas.md`](v18/01_input-ideas.md).
>
> **v19 complete** — archived to `docs/v19/` on 2026-08-27. Full v19 ideas archived in
> [`docs/v19/01_input-ideas.md`](v19/01_input-ideas.md).
>
> **v20 complete** — archived to `docs/v20/` on 2026-08-30. Full v20 ideas archived in
> [`docs/v20/01_input-ideas.md`](v20/01_input-ideas.md).
>
> **v21 complete** — archived to `docs/v21/` on 2026-08-30. Full v21 ideas archived in
> [`docs/v21/01_input-ideas.md`](v21/01_input-ideas.md).
>
> **v22 complete** — archived to `docs/v22/` on 2026-09-30. Full v22 ideas archived in
> [`docs/v22/01_input-ideas.md`](v22/01_input-ideas.md).
>
> **v23 complete** — archived to `docs/v23/` on 2026-09-30. Full v23 ideas archived in
> [`docs/v23/01_input-ideas.md`](v23/01_input-ideas.md).
>
> **v24 complete** — archived to `docs/v24/` on 2026-10-03. Full v24 ideas archived in
> [`docs/v24/01_input-ideas.md`](v24/01_input-ideas.md).
>
> **v25 complete** — ds-ide 0.25.0-win.1–0.25.0-win.8 (M77–M84), Windows support, all ACs green. Full v25 ideas archived in
> [`docs/v25/01_input-ideas.md`](v25/01_input-ideas.md).
>
> **v26 complete** — ds-ide 0.24.4–0.25.0 (M85–M91), the first public preview, all ACs green. Full v26 ideas archived in
> [`docs/v26/01_input-ideas.md`](v26/01_input-ideas.md).
>
> **v27 complete** — ds-ide 0.25.1 (M92), AI agent guide, all ACs green. Full v27 ideas archived in
> [`docs/v27/01_input-ideas.md`](v27/01_input-ideas.md).
>
> **v28 complete** — ds-ide 0.27.2–0.27.4 (M93–M95), fixes for the HIGH findings of the 2026-11-21 code reviews, all ACs green. Full v28 ideas archived in
> [`docs/v28/01_input-ideas.md`](v28/01_input-ideas.md).

## Bug intake — OLED wiring (2026-12-05)

- **Bug — OLED wiring does not match the two standard SSD1306 hookups (I2C and SPI).** Raised by users who say the OLED goes on pins 11 and 12.
  - *Observed:* a new OLED defaults to SPI1, whose footprint is D7–D10 with D9 labelled `SPI1_MISO`; D30 is not part of it. The generated setup is `ds_ide_oled.Init();`, which does not compile against real libDaisy (`OledDisplay::Init(Config)` has no default argument); it only works in the emulator because the shim adds one.
  - *Expected:* both standard hookups match libDaisy's transport defaults (`libDaisy/src/dev/oled_ssd130x.h`): I2C1 = D11 SCL, D12 SDA (address 0x3C); 4-wire SPI1 = D7 CS, D8 SCK, D9 DC, D10 MOSI, D30 RESET, no MISO. The generated code compiles on hardware. A new OLED defaults to I2C1, the common 4-pin module (owner decision, 2026-12-05).

## Review — every device's wiring vs. real libDaisy (2026-12-05)

Owner request: "review all the available wiring to ensure they are ok", checked against libDaisy v8.1.0 source, the official `DaisyExamples/seed` examples and online sources, and by compiling the generated code with `arm-none-eabi-gcc` against real libDaisy.
- **OK:** pot (D15–D25 → A0–A10, D28 → A11), button, LED, encoder, MIDI USB (internal / D29–D30); SD card pins D1–D6 and MIDI TRS pins D13 TX / D14 RX match libDaisy's defaults.
- **Bug — toggle (`Switch3`) is wired with one pin.** Real libDaisy's `Switch3::Init(pina, pinb)` reads an on-off-on switch with its middle terminal on GND and the two outer terminals on two GPIOs; it has no `Debounce()`. The extension places it on one pin, generates `Init(D<n>)`, and the examples/AI guide call `Debounce()`.
- **Bug — `RgbLed::Init` misses `invert`.** libDaisy requires `Init(r, g, b, invert)`; the codegen writes three arguments (the shim defaults `invert = true`).
- **Bug — SD card and MIDI TRS setup does not compile on hardware.** `ds_ide_sd.Init();`, `ds_ide_fatfs.Init();` and `ds_ide_midi_trs.Init();` have no matching libDaisy overload (the `SDMMC` example uses `Config` + `Defaults()` and `Init(MEDIA_SD)`).
- **Bug — the OLED header is never included.** Real libDaisy's `daisy_seed.h` does not include `dev/oled_ssd130x.h`; the emulator shim does, so the missing include only fails on hardware.
- **Bug — bundled MIDI examples call `AsNoteOn()` on a `const MidiEvent`,** which real libDaisy rejects.
- **Outcome:** 4 of the 5 bundled examples (`controls-tour`, `controls-sd-logger`, `midi-synth`, `midi-synth-oled`) do not build for the board; only `tremolo-filter` does. Root cause: the shim accepts more than libDaisy (default arguments and methods real libDaisy lacks). Owner decisions: fix in a new milestone M97 (M96 stays OLED-only); RGB LED common anode/cathode is a Wiring Editor choice; a new required CI check builds every example against real libDaisy.

## Feature intake — examples and new projects build for hardware (2026-12-06)

- **Feature — every bundled example and every wizard-created project builds both in the emulator and for the board, with no manual setup.** Raised in M96's human testing: **Build for Hardware** on `midi-synth-oled-i2c` stops with "No Makefile in this project" (a documented limitation: examples and wizard projects ship only the emulator `CMakeLists.txt`). Owner direction (2026-12-06): the IDE manages libDaisy. On first hardware build it fetches libDaisy at the pinned tag v8.1.0 into the extension's global storage and builds `libdaisy.a` and `libdaisysp.a` with the ARM toolchain, cached for later builds (the managed-toolchain pattern of M82). Every example and wizard project ships a standard libDaisy-style `Makefile` with overridable `LIBDAISY_DIR` / `DAISYSP_DIR`; Build for Hardware passes the managed paths. An optional `ds-ide.libDaisyPath` setting overrides the managed copy. M97's `hardware-build` CI job then runs the examples' own Makefiles. A new milestone in v29.
