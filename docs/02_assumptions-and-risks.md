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

*Other v31 bets and risks to be defined during planning.*
