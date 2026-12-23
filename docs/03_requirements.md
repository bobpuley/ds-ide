> **v30 complete** — archived to `docs/archived/v30/` on 2026-12-19. This file now seeds v31 planning.

> **v29 complete** — archived to `docs/archived/v29/` on 2026-12-06. This file now seeds v30 planning.

> **v28 complete** — archived to `docs/archived/v28/` on 2026-11-23. This file now seeds v29 planning.

# 03 — Requirements (v31)

> **v23 complete** — all v23 requirements implemented; ACs green.
> Archived: [`docs/archived/v23/03_requirements.md`](archived/v23/03_requirements.md).
>
> **v24 complete** — all v24 requirements implemented; ACs green.
> Archived: [`docs/archived/v24/03_requirements.md`](archived/v24/03_requirements.md).
>
> **v25 complete** — all v25 requirements implemented; ACs green.
> Archived: [`docs/archived/v25/03_requirements.md`](archived/v25/03_requirements.md).
>
> **v26 complete** — all v26 requirements implemented; ACs green.
> Archived: [`docs/archived/v26/03_requirements.md`](archived/v26/03_requirements.md).
>
> **v27 complete** — all v27 requirements implemented; ACs green.
> Archived: [`docs/archived/v27/03_requirements.md`](archived/v27/03_requirements.md).
>
> **v28 complete** — all v28 requirements implemented; ACs green.
> Archived: [`docs/archived/v28/03_requirements.md`](archived/v28/03_requirements.md).
>
> **v29 complete** — all v29 requirements implemented; ACs green.
> Archived: [`docs/archived/v29/03_requirements.md`](archived/v29/03_requirements.md).
>
> **v30 complete** — all v30 requirements implemented; ACs green.
> Archived: [`docs/archived/v30/03_requirements.md`](archived/v30/03_requirements.md).

## libDaisy v9.0.0 — hardware build and shim parity (intake 2026-12-19)

Source: GitHub issue #35, intake 2026-12-19 (`01_input-ideas.md`). Decisions taken at intake: the shim gains every v9 API except the devkit board support packages (deferred, Risk R3); MIDI gets full message-type parity plus an on-screen clock source; the sample rate is honoured with resampled I/O; `CheckBoardVersion()` is driven by a setting; TCA9534 is a full registry device.

### M102 — libDaisy 9 Hardware Build

**FR-HW-10 — Managed hardware-build bundle uses libDaisy v9.0.0.**
The managed bundle (FR-HW-7) moves from `libDaisy-v8.1.0+DaisySP-a0494a3adb67` (`daisy-libs-1`) to `libDaisy-v9.0.0+DaisySP-a0494a3adb67` (`daisy-libs-2`). DaisySP is unchanged.
- `make-daisy-libs-bundle.mjs` pins `v9.0.0`; the bundle build compiles libDaisy, DaisySP, every bundled example and every device probe against v9 (Bet B1).
- `resources/daisy-libs.json` points to the published `daisy-libs-2` release with a correct SHA-256, size, extracted size and archive root; every `requiredFiles` path exists in v9 (Bet B2).
- An existing install of `daisy-libs-1` is replaced by `daisy-libs-2` on the next Build for Hardware, using the existing install/replace flow.
- The `hardware-build (macos)` CI check is green against `daisy-libs-2`.
- `check-daisy-libs-updates` reports libDaisy up to date, and issue #35 is closed when the release ships.
- Every "v8.1.0" mention in user-facing text (README, setting descriptions), dev docs (CONTRIBUTING, `docs/toolchain-mirror.md`, CI workflow) and code comments is updated after re-checking the claim against v9. Archived milestone files are not touched.
- CHANGELOG (user-facing): hardware builds use libDaisy 9; pots reach full scale on the real board; effects tuned around the old reduced range may behave slightly differently (Risk R1).
- Manual check on a real Seed: a pot at full rotation reads ~1.0 (was ~0.97 with v8.1.0, default `OVS_32`).
> ⚠️ ASSUMPTION: the owner publishes the `daisy-libs-2` GitHub release by hand before the release PR is merged (Risk R2).

**FR-HW-11 — Daisy knowledge corpus matches the bundled libDaisy.**
`daisy-seed-knowledge/` is refreshed to the libDaisy v9.0.0 docs and the matching DaisyExamples, and the graphify graph (`graphify-out/`) is rebuilt, so API answers describe v9 (Risk R5).
- A graphify query about `StartReceiveRt`, `BoardVersion::DAISY_SEED_3` or `Tca9534` returns v9 content.

### M103 — MIDI Real-Time & Message Parity

**FR-DEV-50 — Shim MIDI message types match libDaisy v9.**
The shim's `MidiMessageType`, `SystemCommonType`, `SystemRealTimeType` and `ChannelModeType` have the same names, order and kind of enum as libDaisy v9, and `MidiEvent` has the same accessors (`AsNoteOn`, `AsNoteOff`, `AsControlChange`, `AsProgramChange`, `AsPitchBend`, `AsChannelPressure`, `AsPolyphonicKeyPressure`, `AsChannelMode`, ...) and fields (`srt_type`, `sc_type`, `cm_type`).
- The parser classifies every status byte the way v9 does, including running status (#693) and real-time bytes that arrive in the middle of a message.
- Code that compiles against the shim compiles against v9 (hardware-build probe); the shim-only `Unknown` value is removed or mapped the way v9 does.
- The webview type-name table is pinned to the enum order by a unit test (Risk R4); the monitor labels every type correctly.
> ⚠️ ASSUMPTION: no shipped example or wizard template depends on the shim-only `MidiMessageType::Unknown`; checked during implementation.

**FR-DEV-51 — `StartReceiveRt` delivers real-time messages synchronously.**
`MidiUartHandler` and `MidiUsbHandler` gain `StartReceiveRt(MidiEventCallback)` with v9's signature. SystemRealTime events go to the callback as they arrive and are not queued for `PopEvent()`; with plain `StartReceive()` they are queued as in v9.
> ⚠️ ASSUMPTION: "synchronously" in the emulator means the callback runs on the MIDI input thread (not the audio thread), which matches the real board's interrupt context closely enough for effect code.

**FR-MIDI-2 — Real-time messages from the host and an on-screen clock source.**
- The host MIDI bridge passes real-time bytes (Timing Clock, Start, Continue, Stop, Active Sensing, Reset) from a host device to the emulator.
- The on-screen keyboard panel gets a clock source: a tempo field (BPM), Start, Stop and Continue. While running it sends Timing Clock at 24 PPQN to the selected MIDI input.
- The monitor shows real-time messages; Timing Clock and Active Sensing can be hidden with a filter so they don't flood the list.

### M104 — Selectable Sample Rate

**FR-DEV-52 — `SetAudioSampleRate` is honoured in the emulator.**
The shim adds `SaiHandle::Config::SampleRate` (`SAI_8KHZ` … `SAI_192KHZ`, v9 order) and `DaisySeed::SetAudioSampleRate()` with v9's signature.
- The effect callback runs at the requested rate, and `AudioSampleRate()` and `AudioCallbackRate()` return values consistent with it.
- Host audio input/output is resampled between the device rate and the effect rate; input generators, WAV input, session recording, scope and spectrum use the effect rate (time base and frequency axis stay correct).
- The resampler runs on the RT thread without allocation, locks or blocking I/O.
- Changing the rate after `StartAudio()` behaves the way v9 does (documented in the implementation).
> ⚠️ ASSUMPTION: the resampler's quality target is "audibly transparent for monitoring", not mastering-grade; the effect itself always sees the exact requested rate.

### M105 — Board Version, Logger & DigitalControl

**FR-DEV-53 — `CheckBoardVersion()` reports a configurable board.**
The shim adds `DaisySeed::BoardVersion` (`DAISY_SEED`, `DAISY_SEED_1_1`, `DAISY_SEED_2_DFM`, `DAISY_SEED_1_2`, `DAISY_SEED_3`, v9 order) and `CheckBoardVersion()`. It returns the value of a new resource-scoped `ds-ide.boardVersion` setting (default `DAISY_SEED_1_1`), passed to the emulator at launch.

**FR-DEV-54 — `Logger` with every v9 destination, including UART.**
The shim adds `Logger<LoggerDestination>` with `LOGGER_NONE`, `LOGGER_INTERNAL`, `LOGGER_EXTERNAL`, `LOGGER_SEMIHOST` and `LOGGER_UART`, plus `Configure()` for `LOGGER_UART` only (as in v9). Every destination except `LOGGER_NONE` prints to the same output as `DaisySeed::PrintLine`; `LOGGER_NONE` prints nothing.

**FR-DEV-55 — `DigitalControl` debouncer.**
The shim adds `hid/digital_control.h` with v9's `DigitalControl` API (`Init(bool flip)`, `Debounce(bool)`, the state queries), with the same debounce behaviour.

### M106 — TCA9534 I/O Expander

**FR-DEV-56 — Shim `Tca9534` and a shared I2C bus.**
The shim adds `dev/tca9534.h` with v9's `Tca9534` API (owned-bus `Init()`/`Init(Config)` and shared-bus `Init(I2CHandle&, address)`, pin modes, `WritePin`, `ReadInput`, ...) and the minimal `I2CHandle` it needs. Generated code compiles against v9 (hardware-build probe).
> ⚠️ ASSUMPTION: a TCA9534 can share I2C1 (D11/D12) with an I2C OLED at a different address; the wiring conflict check is relaxed to allow distinct addresses on one I2C bus and still rejects an address clash.

**FR-DEV-57 — TCA9534 as a registry device.**
TCA9534 is a device in the registry, placed from the Wiring Editor palette on an I2C bus with a configurable address (0x20–0x27). Its 8 pins are set as input or output; input pins appear as virtual buttons and output pins as virtual LEDs in the Controls Editor, using the existing `controlValue`/`controlSnapshot` IPC. Codegen emits the init code, and `controllers.yaml` saves the layout like other peripherals.

## E2E test improvements (intake 2026-12-21)

Source: `docs/raw/e2e_improvements.md`, sections 1 and 2 (`01_input-ideas.md`). Decisions taken at intake: the tests run in the VS Code e2e harness (`src/test/e2e/`, `npm run test:e2e`) and go through the extension's own code paths, not `tests/runtime/`; they are local-only, with no CI job (Risk R6); the real-emulator suite is macOS-only; the < 30 s budget applies to a warm rebuild; one rich fixture project serves every real-emulator spec. Section 3 of the note stays manual (breakpoint time freeze, real host audio and listening, scope-chip DOM/layout, Controls Editor UI).

Facts checked at intake: memory-budget alerting parses the linker's memory-region table from the `make` output (`parseMemoryRegionTable` in `src/commands/hardware-build.ts`); the NaN/Inf diagnostic already exists (the audio engine sends `{"type":"event","kind":"nan"|"inf"}`, and `wireManagerEvents` in `src/extension.ts` shows a warning).

### M107 — E2E: Hardware Commands

**FR-TEST-3 — Hardware-variant prompt and persistence are tested end to end.**
With `showQuickPick` stubbed and `ds-ide.hardwareVariant` unset at every scope:
- The first `ds-ide.buildHardware` shows the variant prompt; the picked value is written at WorkspaceFolder scope.
- A second build does not show the prompt and uses the saved value.
- Dismissing the prompt builds with `base`, writes nothing, and the next build shows the prompt again.

**FR-TEST-4 — Hardware memory-budget alerting is tested end to end.**
The fake `make` prints a linker memory-region table:
- A region at or above the near-limit threshold gives the "memory usage near limit" warning naming that region.
- SDRAM in use with `ds-ide.hardwareVariant = base` gives the blocking SDRAM error; with `65mb-sdram` it doesn't.
- A table with every region well below the limit gives neither.

**FR-TEST-5 — DFU flash dispatch is tested end to end.**
With a fake `dfu-util` (found the way the real one is) and a `.bin` in the fixture's `build/`, `ds-ide.flash` spawns `dfu-util` with the Daisy Seed arguments (internal flash at `0x08000000:leave`, the found `.bin`); cancelling the bootloader prompt spawns nothing. A real flash stays a manual test.

### M108 — E2E: Real Emulator

**FR-TEST-6 — Real-emulator e2e fixture and test API.**
- `activate()` returns a test API (subscribe to the `EmulatorManager` message stream, send an IPC message) when `DS_IDE_E2E=1` and `undefined` otherwise (Bet B6).
- A new fixture project with a pot, a button, MIDI TRS and USB, an I2C OLED and an SD card wired in `controllers.yaml` and its source is built with the real CMake toolchain through `ds-ide.build` and started through `ds-ide.runEffect`, once per suite.
- Inner-loop check: after the first build, edit the effect source, then build → run → IPC handshake completes in under 30 s. The cold first build only has to finish within the suite timeout.
- The suite runs on macOS; on other platforms its specs are skipped with a message saying why.
*Decided in M108 (2026-12-22):* the real-emulator specs run with `npm run test:e2e` next to the M107 specs, with no separate script; the cold build takes only seconds. One group alone: `npm run test:e2e -- --label real-emulator` (or `stubbed`).

**FR-TEST-7 — Signal-path behaviour is tested against the real emulator.**
Through the test API and the scope/telemetry data:
- Pot → output: a `controlValue` change changes the scope amplitude.
- NaN: pressing the fixture's button makes the effect output NaN; the `nan` event arrives and the warning is shown.
- Input generators: Impulse/Step waveform and period, Silence is exactly zero, a sweep restarts; switching Generators ↔ External and redeploying keeps the generator parameters.
- Scope and spectrum frames change when the generator changes.
- Sample rate (FR-DEV-52, M104 manual-test steps 1, 5, 6): `PrintLine` shows the requested rate and block rate (96000 / 2000), replaying a recording made at another rate gives the rate warning, the `sample_rate_after_start` event arrives, and the frequency measured from scope data matches the generator.

**FR-TEST-8 — Device behaviour is tested against the real emulator.**
- MIDI clock (FR-MIDI-2): Start/Stop/Continue via IPC; the number of Timing Clock messages over a fixed time matches 24 PPQN at the set tempo within a tolerance; the clock keeps running after a redeploy. Clock to/from a DAW or host device stays manual.
- On-screen keyboard → effect: note, CC and Program Change sent over IPC come back as `midiRx`. The host MIDI bridge stays manual.
- OLED: the IPC framebuffer matches the fixture's known drawing.
- SD card: a file written by the fixture appears in the SD card viewer's tree without a restart.
- Session recording/replay: record, replay, and the replayed output matches the recorded output exactly.

## Clipping, generator and sample-rate tests (intake 2026-12-23)

Source: owner request (`01_input-ideas.md`). A manual case leaves the checklist only when every point of its "Expected result" is checked by an automated test, unit or e2e. Same limits as FR-TEST-6: real-emulator specs run on macOS, locally, not in CI (Risk R6). The unit tests run in CI with `npm test`.

Facts checked at intake: the audio engine sends `{"type":"event","kind":"clip"}` when an output sample exceeds ±1; by design it shows no notification (`extension.test.ts`). The `Meters` class has unit tests for the clip latch, but no test checks that the CLIP chip lights up in the panel. The FR-GEN-5 unit test in `scope-panel.test.ts` only looks at the initial HTML, so it does not prove that selecting a generator leaves the Scope settings alone.

### M109 — Tests: Clipping, Generators & Sample Rates

**FR-TEST-9 — Scope panel behaviour is tested in a simulated DOM.**
The real `scope-webview.ts` runs against the panel's real HTML in `happy-dom` (dev dependency, not shipped):
- Clipping: a `scope` message with a full-scale output sample lights the CLIP chip of that channel only; it stays lit when the signal recovers and clears on click and on Reset peaks. A `clip` event appears in the events strip and in the history.
- Generators: with Time, Gain, Scale and Trigger set to non-default values, selecting each of the seven generators changes none of them.

**FR-TEST-10 — Clipping and every generator's signal are tested against the real emulator.**
- Clipping: when the fixture effect's output exceeds ±1, the `clip` event arrives and is posted to the Scope panel, and the scope frames carry the samples above full scale that the meter reads; the events stop when the cause is removed.
- Sine is a clean sine at its Freq; White noise has a flat spectrum; Pink falls by about 3 dB per octave; the log sweep rises from From to To; Two-tone has its peaks at 60 Hz and 7 kHz at about 4:1. Impulse, Step, Silence and the sweep restart are already covered by FR-TEST-7.

**FR-TEST-11 — The lowest and highest effect sample rates are tested against the real emulator.**
At 8 kHz and 192 kHz, as FR-TEST-7 does at 48 and 96 kHz: the status and `PrintLine` report the rate, and a 1 kHz sine measures 1 kHz on the scope and on the spectrum. Listening, WAV pitch, glitches/xruns and Live mode stay manual.

*Other v31 requirements not yet defined.*
