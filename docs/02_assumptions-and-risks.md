> **v29 complete** — archived to `docs/v29/` on 2026-12-06. This file now seeds v30 planning.

> **v28 complete** — archived to `docs/v28/` on 2026-11-23. This file now seeds v29 planning.

# 02 — Assumptions & Risks (v30)

> **All prior versions complete** — full bet/risk history in their respective archives.
> **v23 complete** — all v23 bets held; risks resolved or managed.
> Archived: [`docs/v23/02_assumptions-and-risks.md`](v23/02_assumptions-and-risks.md).
>
> **v24 complete** — all v24 bets held; risks resolved or managed.
> Archived: [`docs/v24/02_assumptions-and-risks.md`](v24/02_assumptions-and-risks.md).
>
> **v25 complete** — all v25 bets held; risks resolved or managed.
> Archived: [`docs/v25/02_assumptions-and-risks.md`](v25/02_assumptions-and-risks.md).
>
> **v26 complete** — all v26 bets held; risks resolved or managed.
> Archived: [`docs/v26/02_assumptions-and-risks.md`](v26/02_assumptions-and-risks.md).
>
> **v27 complete** — all v27 bets held; risks resolved or managed.
> Archived: [`docs/v27/02_assumptions-and-risks.md`](v27/02_assumptions-and-risks.md).
>
> **v28 complete** — all v28 bets held; risks resolved or managed.
> Archived: [`docs/v28/02_assumptions-and-risks.md`](v28/02_assumptions-and-risks.md).
>
> **v29 complete** — all v29 bets held; risks resolved or managed.
> Archived: [`docs/v29/02_assumptions-and-risks.md`](v29/02_assumptions-and-risks.md).

## Bets and risks (v30)

### Wiring Editor board view polish (M99)

> ⚠️ ASSUMPTION: The official Daisy `Seed_pinout.csv` (Primary / Alt 1 / Alt 2 columns) is accurate enough to show as the pin-function popover. Checked 2026-12-06: its 31 D-number → STM32 pin pairs match libDaisy v8.1.0 `daisy_seed.h` exactly, and it agrees with the Rev4 schematic CSV on every STM32 pin name. Its function lists are hand-curated and NOT a subset of Rev4's: it adds analog/board functions (`ADC0–11`, `DAC1_OUT1/2`, `SAI2_*`, `USB_HS_*`) and a few real alternate functions Rev4 omits (`USART3_CK` on D6, `I2C4_SMBA` on D10/D12/D26, `SAI2_FS_B` on D27/A0).
> *Mitigation:* a unit test pins the pin-name/D-number agreement between the two CSVs, and every function present in only one file sits on a reviewed allow-list, so a new uncorroborated function fails CI until reviewed.

> ⚠️ ASSUMPTION: Pin 40's Daisy name in the official CSV ("PG3") is a data error (its function is GND, matching Rev4 and the pinout image). The generator ignores the Daisy-name column for non-GPIO rows.

- **Risk — row/side geometry is relied on in several places** (bus brackets, drop lanes, `splitPinsBySide`, hit-testing). A 180° rotation done only in the SVG would desynchronise them. *Mitigation:* rotate at the single source (the generated `PinDef` side/row), not per consumer; existing wiring unit tests must pass unchanged apart from the flipped fixtures.
- **Risk — the popover replaces today's live bus-pin tooltip** (FR-DEV-12 behaviour). *Mitigation:* the live "signal · owner" line is preserved inside the popover; the existing tooltip tests are migrated, not deleted.
- **Risk — transparent frame in high-contrast themes.** *Mitigation:* the frame keeps no border in normal themes (decision 2026-12-06) but the existing `.ds-hc` contrast border still applies in high-contrast kinds.
