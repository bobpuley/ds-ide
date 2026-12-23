> **v30 complete** — archived to `docs/archived/v30/` on 2026-12-19. This file now seeds v31 planning.

> **v29 complete** — archived to `docs/archived/v29/` on 2026-12-06. This file now seeds v30 planning.

> **v28 complete** — archived to `docs/archived/v28/` on 2026-11-23. This file now seeds v29 planning.

# 04 — Architecture (v31)

> **v23 complete** — full v23 architecture in
> [`docs/archived/v23/04_architecture.md`](archived/v23/04_architecture.md).
>
> **v24 complete** — full v24 architecture in
> [`docs/archived/v24/04_architecture.md`](archived/v24/04_architecture.md).
>
> **v25 complete** — full v25 architecture in
> [`docs/archived/v25/04_architecture.md`](archived/v25/04_architecture.md).
>
> **v26 complete** — full v26 architecture in
> [`docs/archived/v26/04_architecture.md`](archived/v26/04_architecture.md).
>
> **v27 complete** — full v27 architecture in
> [`docs/archived/v27/04_architecture.md`](archived/v27/04_architecture.md).
>
> **v28 complete** — full v28 architecture in
> [`docs/archived/v28/04_architecture.md`](archived/v28/04_architecture.md).
>
> **v29 complete** — full v29 architecture in
> [`docs/archived/v29/04_architecture.md`](archived/v29/04_architecture.md).
>
> **v30 complete** — full v30 architecture in
> [`docs/archived/v30/04_architecture.md`](archived/v30/04_architecture.md).

## libDaisy v9.0.0 — architecture impact (intake 2026-12-19)

**M102 (FR-HW-10/11) — no architecture change.** Same bundle pipeline (`make-daisy-libs-bundle.mjs` → GitHub release → `resources/daisy-libs.json` → managed install in global storage); only the pinned ref, the release number (`daisy-libs-2`) and the manifest values change. The corpus refresh changes data, not structure.

**M103 (FR-DEV-50/51, FR-MIDI-2) — MIDI parsing and clock.**
- `emulator/shim/include/daisy/midi_event.h` + `emulator/shim/src/midi_event.cpp` are rewritten to v9's enum and struct layout. The webview name table (`midi-webview.ts`) follows the enum position and is pinned by a test.
- `StartReceiveRt`: real-time events bypass the handler's event queue and run the user callback on the emulator's MIDI input thread. They never run on the RT audio thread.
- **Clock generator in the emulator.** New IPC message `midiClock { bpm, action: 'start' | 'stop' | 'continue' | 'tempo', target: 'uart' | 'usb' }` (extension → emulator), validated by a new narrower in `src/ipc/narrow.ts`. A timer thread in the emulator's MIDI input path sends Start/Stop/Continue and then Timing Clock at 24 PPQN with a drift-free deadline (same pattern as `System::Delay`). These bytes go through the same input path as host-bridge bytes. The keyboard panel only sends control messages.
- Host MIDI bridge: real-time bytes are no longer dropped, and they are forwarded on the existing MIDI-in IPC path.

**M104 (FR-DEV-52) — two sample-rate domains.**
- The emulator gains an *effect rate* (set by `SetAudioSampleRate`, default 48 kHz) separate from the *device rate* (host audio device). `emulator_state.sample_rate` holds the effect rate.
- A preallocated, lock-free resampler sits between the device and the `BlockAdapter` (FR-EMU-12) on input and output, and is bypassed when the two rates are equal. Generators, WAV reader, session recorder, scope/spectrum and capture use the effect rate. The rate travels to the extension in the existing scope/telemetry metadata, so time and frequency axes stay correct.
> ⚠️ ASSUMPTION: a small polyphase/windowed-sinc resampler written in-tree (no new third-party dependency) is enough; it is chosen during M104 implementation.

**M105 (FR-DEV-53/54/55) — shim-only additions plus one setting.** `ds-ide.boardVersion` (resource scope) is passed to the emulator as a launch argument, like the other launch settings. `Logger<>` routes to the existing `PrintLine` output path. `DigitalControl` is header-only. No IPC change.

**M106 (FR-DEV-56/57) — I2C bus sharing in the device model.**
- The shim gets a minimal `I2CHandle` (config + no-op transfers), used by `Tca9534`. The OLED's I2C transport may use it too.
- Device registry: a bus-attached device can declare an `address`. The bus conflict check (`src/devices/attachment.ts`) allows several devices on one I2C bus when their addresses differ, and rejects a clash with a fix suggestion.
- The TCA9534's 8 pins map onto the existing button/LED primitives. Expander state goes over the existing `controlValue`/`controlSnapshot`/LED-telemetry IPC with ids scoped to the instance. No new message type.

## E2E test improvements — architecture impact (intake 2026-12-21)

**M107 (FR-TEST-3/4/5) — no architecture change.** Test-only: the specs stub `vscode.window` prompts/notifications and `child_process.spawn` in the e2e extension host (Bet B4); the fake `make` output carries a linker memory-region table; a fake `dfu-util` sits in the fixture's fake toolchain.

**M108 (FR-TEST-6/7/8) — one new extension seam.**
- `activate()` changes from `void` to returning `DsIdeTestApi | undefined`: `{ onMessage(listener): Disposable, send(msg): void }` over the existing `EmulatorManager`. It is returned only when `process.env.DS_IDE_E2E === '1'`, which `.vscode-test.mjs` sets for the test host (Bet B6). No new IPC message, no emulator change for the seam itself. *Bug fixed along the way (M108, 2026-12-22):* `PrintLine`/`Logger` now flush stdout after each call (`emulator/shim/src/daisy_seed.cpp`); stdout is a pipe to the extension, so the text used to appear only after 4 KB or at exit.
- New fixture `src/test/e2e/fixtures/real-emulator-project/` (effect source + `controllers.yaml`). The real-emulator specs (`src/test/e2e/real-emulator/`) open it in a second test-cli configuration (*decided in M108, 2026-12-22*), not as a second workspace folder: a multi-root window would change which folder and which settings scope the M107 specs run against, and those specs stub `spawn`, which the real build needs. `vscode-test` runs both configurations (`stubbed`, `real-emulator`), each in its own VS Code and test profile.
- e2e stays out of `.github/workflows/test.yml` (Risk R6).

## Clipping, generator and sample-rate tests — architecture impact (intake 2026-12-23)

**M109 (FR-TEST-9/10/11) — no product architecture change.** Test-only:
- New dev dependency `happy-dom`, enabled per test file (`// @vitest-environment happy-dom`); the default vitest environment stays `node`. It is not bundled into the extension or the VSIX.
- Test split: e2e specs check what the emulator sends and what the extension posts to the webview; unit tests check what the webview does with those messages. The e2e harness still does not read the webview DOM.
- The real-emulator fixture effect gets more Program Change commands (output boost for clipping, 8 kHz, 192 kHz). No new IPC message.

*Other v31 architecture not yet defined.*
