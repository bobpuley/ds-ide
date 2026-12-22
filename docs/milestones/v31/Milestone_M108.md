# M108 — E2E: Real Emulator

**Version:** 0.29.5
**Status:** in progress
**Source:** feature intake 2026-12-21 — `docs/raw/e2e_improvements.md` sections 1–2 (turn manual tests into e2e tests)

## Goal

Give the e2e harness a fixture that builds and runs the real `effect_emu` through the extension's own commands, plus a gated test API to watch its IPC traffic, then move the emulator-side manual tests (pot, NaN, generators, scope/spectrum, sample rate, MIDI clock and keyboard, OLED, SD card, record/replay) onto it. After this milestone, on macOS, `npm run test:e2e` exercises the real build→run inner loop, and only the checks that need ears, real devices or webview layout stay manual.

## Sprint Tasks

### [x] feat: Add the gated test API and the real-emulator fixture (FR-TEST-6)

**Affected files:** `src/extension.ts`, `src/test/e2e/test-api.ts`, `.vscode-test.mjs`, `src/test/e2e/fixtures/real-emulator-project/`, `src/test/e2e/real-emulator/inner-loop.test.ts`

**DoD:**
- `activate()` returns `{ onMessage, send }` over `EmulatorManager` only when `DS_IDE_E2E=1`; a unit test checks it returns `undefined` otherwise
- `.vscode-test.mjs` sets `DS_IDE_E2E=1` and makes the real-emulator fixture available (second workspace folder or second config; the choice and the reason are written in `04_architecture.md`)
- The fixture wires a pot, a button, MIDI TRS and USB, an I2C OLED and an SD card; it builds with the real CMake toolchain through `ds-ide.build` and starts through `ds-ide.runEffect`, once per suite
- Inner loop: after the first build, an edit to the effect source → build → run → IPC handshake takes < 30 s (measured and printed); the emulator is stopped and the edit reverted afterwards
- On non-macOS hosts the real-emulator specs are skipped with a message; M107 specs still run
- The decision on the default `npm run test:e2e` versus a separate script is recorded (FR-TEST-6 assumption)

---

### [ ] test: Cover pot, NaN, generators, scope/spectrum and sample rate on the real emulator (FR-TEST-7)

**Affected files:** `src/test/e2e/real-emulator/signal-path.test.ts`, `src/test/e2e/real-emulator/sample-rate.test.ts`, `src/test/e2e/helpers/scope-analysis.ts`, `src/test/e2e/fixtures/real-emulator-project/`

**DoD:**
- A `controlValue` pot change changes the scope peak amplitude in the expected direction
- The fixture's button makes the effect output NaN → a `nan` event arrives and the stubbed `showWarningMessage` gets the NaN warning
- Impulse/Step: the measured waveform and period match the set parameters within a stated tolerance; Silence is exactly 0.0; a sweep restarts at its start frequency
- Generators → External → Generators with a redeploy in between keeps the generator parameters
- Changing the generator changes the next scope and spectrum frames
- Sample rate: `PrintLine` output shows 96000 / 2000, a replay at another rate gives the rate warning, `sample_rate_after_start` arrives, and the frequency measured from scope data is within tolerance of the generator's

---

### [ ] test: Cover MIDI clock and keyboard, OLED, SD card and record/replay on the real emulator (FR-TEST-8)

**Affected files:** `src/test/e2e/real-emulator/midi.test.ts`, `src/test/e2e/real-emulator/oled-sd.test.ts`, `src/test/e2e/real-emulator/record-replay.test.ts`, `src/test/e2e/fixtures/real-emulator-project/`

**DoD:**
- MIDI clock: Start/Stop/Continue are seen by the effect; the number of Timing Clock messages over a fixed time is within tolerance of 24 PPQN at the set BPM; the clock still runs after a redeploy
- Note On/Off, CC and Program Change sent over IPC to TRS and USB come back as `midiRx` with the right type and data
- The OLED framebuffer from IPC matches the fixture's known drawing pixel for pixel
- A file the fixture writes to the SD card appears in the SD card viewer's tree without restarting the emulator
- Record → replay: the replayed output samples equal the recorded ones
- The manual checklist is updated: these items move out of it, DAW/host-device MIDI and the host MIDI bridge stay in it
