> **v29 complete** — archived to `docs/archived/v29/` on 2026-12-06. This file now seeds v30 planning.

> **v28 complete** — archived to `docs/archived/v28/` on 2026-11-23. This file now seeds v29 planning.

# 04 — Architecture (v30)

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

## 4. Architecture (v30)

### Wiring Editor board view (FR-WE-14…16, M99)

- **Orientation — single source.** `scripts/gen-pin-table.ts` assigns each `PinDef` its `side`/`row`; the 180° rotation is done there (left column = pins 21→40, right column = 20→1 top to bottom). `wiring-webview.ts`, bus brackets, drop lanes and `splitPinsBySide` keep consuming `side`/`row` unchanged. Only the static art moves: the USB polygons in `wiring-panel.ts` go to the bottom edge (`#usb-port-group` id and its highlight/drop-target behaviour unchanged), the board label stays centred.
- **Pin functions data.** New `resources/Seed_pinout.csv` (official Daisy download, LF line endings) is read by `gen-pin-table.ts` alongside the existing `Daisy_Seed_Rev4_Pinout.csv`. The generator adds `functions: { primary, alt1: string[], alt2: string[] }` to `PinDef` (whitespace-trimmed, split on `/`; non-GPIO rows take their fixed function; Daisy-name column ignored for non-GPIO rows to drop the "PG3" error). Rev4 still feeds `canonicalBusSignal` / bus-footprint resolution unchanged (`attachment.ts`). A consistency unit test asserts both CSVs agree on STM32 pin names and D/A numbers and that functions found in only one file are on a reviewed allow-list.
- **Popover.** A pure module `src/wiring/pin-popover.ts` builds the popover view-model from `PinDef` + the live peripheral owner (no DOM, unit-testable); alternate functions are grouped by peripheral family (`functionFamily`), Alt 1 and Alt 2 merged and de-duplicated. `wiring-webview.ts` renders it into one `#pin-popover` element (pointer-following, viewport-clamped, `pointer-events: none`), replacing the per-pin `data-tip` tooltip path for pins. The USB-connector tooltip is unchanged. Theme colours via `--ds-*` tokens only (no-hardcoded-colours guard applies).
- **Frame background.** `#board-frame` loses its `--ds-surface-raised` background and border (`wiring-panel.ts`); `.ds-hc` still adds the contrast border in high-contrast kinds. `board-art.ts` (fixed hardware colours, FR-THM-4) is untouched.

### Pin popover owner line (FR-WE-17, M100)

- `computePinOverlayStates` (`src/wiring/pin-overlay-state.ts`) currently sets `owner: null` for every hand-wired pin; it will instead emit a `PinOwner` (`signal` = role, `owner` = registry label of the control's device type, from `REGISTRY[deviceType].label`) for wired controls too, so `pinOwners` in `wiring-webview.ts` covers all wired items.
- `buildPinPopoverModel` (`src/wiring/pin-popover.ts`) is unchanged in shape: the highlight rule already marks the chip equal to `owner.signal`, falling back to the GPIO chip when the signal is not a listed alternate. A pot's role is the pin's ADC-family function; other controls use the role `GPIO`, which the fallback maps to the GPIO chip. No new modules, no data-format change.

### Release notes (FR-REL-1, M101)

No architecture impact: `CHANGELOG.md` stays at the repository root and keeps its `## <version> — <date>` headings, so `package-metadata.test.ts` and the release flow are unchanged. One new unit test (in `src/test/unit/build/package-metadata.test.ts`) scans the file for `FR-`/`NFR-` IDs and milestone IDs; the sprint-close protocol in `CLAUDE.md` and `.github/pull_request_template.md` gain a one-line rule. No separate release registry: `docs/05_dev-plan.md` and the archived `docs/vN/05_dev-plan.md` already carry it.
