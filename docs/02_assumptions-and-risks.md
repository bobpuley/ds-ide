> **v30 complete** — archived to `docs/archived/v30/` on 2026-12-19. This file now seeds v31 planning.

> **v29 complete** — archived to `docs/archived/v29/` on 2026-12-06. This file now seeds v30 planning.

> **v28 complete** — archived to `docs/archived/v28/` on 2026-11-23. This file now seeds v29 planning.

# 02 — Assumptions & Risks (v31)

> **All prior versions complete** — full bet/risk history in their respective archives.
> **v23 complete** — all v23 bets held; risks resolved or managed.
> Archived: [`docs/archived/v23/02_assumptions-and-risks.md`](archived/v23/02_assumptions-and-risks.md).
>
> **v24 complete** — all v24 bets held; risks resolved or managed.
> Archived: [`docs/archived/v24/02_assumptions-and-risks.md`](archived/v24/02_assumptions-and-risks.md).
>
> **v25 complete** — all v25 bets held; risks resolved or managed.
> Archived: [`docs/archived/v25/02_assumptions-and-risks.md`](archived/v25/02_assumptions-and-risks.md).
>
> **v26 complete** — all v26 bets held; risks resolved or managed.
> Archived: [`docs/archived/v26/02_assumptions-and-risks.md`](archived/v26/02_assumptions-and-risks.md).
>
> **v27 complete** — all v27 bets held; risks resolved or managed.
> Archived: [`docs/archived/v27/02_assumptions-and-risks.md`](archived/v27/02_assumptions-and-risks.md).
>
> **v28 complete** — all v28 bets held; risks resolved or managed.
> Archived: [`docs/archived/v28/02_assumptions-and-risks.md`](archived/v28/02_assumptions-and-risks.md).
>
> **v29 complete** — all v29 bets held; risks resolved or managed.
> Archived: [`docs/archived/v29/02_assumptions-and-risks.md`](archived/v29/02_assumptions-and-risks.md).
>
> **v30 complete** — all v30 bets held; risks resolved or managed.
> Archived: [`docs/archived/v30/02_assumptions-and-risks.md`](archived/v30/02_assumptions-and-risks.md).

## libDaisy v9.0.0 (intake 2026-12-19)

**Bet B1 — v9 is a drop-in for everything ds-ide generates.**
> ⚠️ ASSUMPTION: the v8.1.0 → v9.0.0 header diff of the APIs ds-ide generates against (`daisy.h`, `daisy_seed.h/.cpp`, `per/sai.h`, `per/spi.h`, `hid/logger.h`, `hid/midi.h`, `per/adc.cpp`, `per/uart.cpp`) is additive only. Read from the diff, not yet compiled. Verified when `make-daisy-libs-bundle.mjs` builds every bundled example and device probe against v9 and `hardware-build (macos)` is green.

**Bet B2 — the bundle manifest shape survives the bump.**
> ⚠️ ASSUMPTION: every path listed in `requiredFiles` of `resources/daisy-libs.json` still exists in the v9 tree, and existing installs move from `daisy-libs-1` to `daisy-libs-2` with the existing FR-HW-7 install/replace flow, with no code change.

**Bet B3 — shim additions mirror libDaisy v9 exactly.**
> ⚠️ ASSUMPTION: each v9 API added to the emulator shim in v31 (MIDI real-time delivery, `BoardVersion`, `SAI_192KHZ`, `LOGGER_UART`, `DigitalControl`, `Tca9534`) copies the v9 signature and type names verbatim, and code that compiles against the shim also compiles against real v9 (the M97 parity rule). Checked per API by a hardware-build probe.

**Risk R1 — hardware ADC behaviour changes for existing projects.** v9 fixes the off-by-one oversampling ratio (#695): a pot at full rotation reads ~1.0 instead of ~0.97 (default `OVS_32`). An effect tuned around the reduced range may behave slightly differently after a rebuild. *Accepted:* it is a fix, and it restores emulator/hardware parity. Called out in the CHANGELOG.

**Risk R2 — the bundle release is a manual, outward-facing step.** `daisy-libs-2` has to be published by the owner (`gh release create`) before the manifest that points to it can ship. If the release isn't published, installs fail on download. *Mitigation:* the publish is an explicit owner step in the milestone, and it comes before the release PR is merged.

**Risk R3 — shim scope creep.** v9 also ships three devkit board support packages (desktop, eurorack, pedal) that depend on `AnalogControl`, `GateIn`, `DacHandle`, `LedDriverPca9685` and fixed board layouts, none of which the shim has. *Decision (2026-12-19):* devkits are deferred out of v31. Logged as a later idea.

**Risk R4 — positional MIDI type tables drift.** `MIDI_TYPE_NAMES` in the webview is indexed by the position of the C++ `MidiMessageType` enum (see v17). Adding SystemRealTime handling can mislabel monitor entries if the enum order is not kept identical to v9. *Mitigation:* a unit test pins the name table against the enum order.

**Risk R5 — the Daisy knowledge corpus lags the bundled library.** `daisy-seed-knowledge/` and its graphify graph describe the older libDaisy. Answers about v9 APIs would be wrong until it is refreshed. *Mitigation:* refresh it in the bundle milestone.

## E2E test improvements (intake 2026-12-21)

**Bet B4 — VS Code UI calls can be stubbed inside the e2e extension host.**
*Confirmed in M107 (2026-12-22):* the specs replace `vscode.window.showQuickPick`, `showInformationMessage`, `showWarningMessage` and `showErrorMessage` on the `vscode` module object the extension sees (`src/test/e2e/helpers/stub-window.ts`). The object is not frozen, so the fallback seam through the gated test API (FR-TEST-6) is not needed.

**Bet B5 — the real emulator runs headless in the e2e host.**
*Confirmed in M108 (2026-12-22) for input:* the specs use the generators, a WAV file and recordings, never the microphone. With an output device present the emulator plays through it, so the specs are audible. Without one it falls back to its silent loop (`audio_engine.cpp`), which `tests/runtime/` relies on; the M108 specs themselves have so far only run on a developer Mac, not on a machine without an output device.

**Bet B6 — the test API never reaches users.**
*Confirmed in M108 (2026-12-22, unit test in `extension.test.ts`):* `activate()` returns the test API only when `DS_IDE_E2E=1` is set by the e2e runner. Without it, it returns `undefined`, so no other extension can drive the emulator through it.

**Risk R6 — e2e is local-only and can go stale.** *Owner decision (2026-12-21):* `npm run test:e2e` is not added to CI (not even as a non-required job). Nothing stops a PR from breaking it; it is found at the next local run. *Accepted.*

**Risk R7 — timing and signal assertions can flake.** The warm build→run budget (< 30 s), clock counts at 24 PPQN and scope-measured frequencies depend on machine load. *Mitigation:* tolerances are stated in each DoD (counts and frequencies within a range, not exact), and the cold first build only has to finish within the suite timeout.

## Clipping, generator and sample-rate tests (intake 2026-12-23)

**Bet B7 — the real Scope webview script runs in a simulated DOM.**
*Confirmed in M109 (2026-12-23):* `src/webview/scope-webview.ts` runs unchanged in a vitest file that uses the `happy-dom` environment, on the HTML body from `ScopePanel`, with `acquireVsCodeApi`, the canvas 2D context, the canvas size and `requestAnimationFrame` stubbed. One workaround: happy-dom 21 ignores the `selected` attribute when it parses a list and always picks the second option, so the test applies the attribute itself.

**Risk R8 — a simulated DOM has no layout or painting.** Tests in it prove classes, text, attributes and posted messages, not colours, sizes or positions. *Mitigation:* the manual cases on chip layout, popover flipping and theme legibility stay manual.

**Risk R9 — spectrum assertions are coarse and noisy.** The emulator's spectrum has 1024 points: bins are 46.9 Hz wide at 48 kHz (60 Hz falls between two bins) and 187.5 Hz at 192 kHz, and one noise frame varies a lot from bin to bin. *Mitigation:* noise slopes are measured on many averaged frames over octave bands; the two-tone 4:1 ratio is measured on full-rate captured samples, not on bins; tolerances are stated in the specs.

*Other v31 bets and risks to be defined during planning.*
