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

*Other v31 requirements not yet defined.*
