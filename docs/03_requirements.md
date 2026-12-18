> **v29 complete** — archived to `docs/archived/v29/` on 2026-12-06. This file now seeds v30 planning.

> **v28 complete** — archived to `docs/archived/v28/` on 2026-11-23. This file now seeds v29 planning.

# 03 — Requirements (v30)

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

## 3. Requirements (v30)

### 3.1 Wiring Editor board view (`FR-WE-14…FR-WE-16`)

*Continues the Wiring Editor series FR-WE-1…FR-WE-13 (see `docs/archived/v3/` … `docs/archived/v29/03_requirements.md`). Mockup: [`docs/mockups/v30-wiring-board-view.html`](mockups/v30-wiring-board-view.html) — decisions 2026-12-06: rotated board, popover style B (grouped by peripheral, no "+n" hint), transparent borderless frame. (Corrected 2026-12-06: an earlier draft of this section recorded style A and the "+n" hint by mistake.)*

- **FR-WE-14** — The Wiring Editor's Daisy Seed drawing shall use the orientation of the official Daisy documentation pinout image (rotated 180° from v29): micro-USB connector at the **bottom** of the board, pin 1 (D0) at the **bottom-right** and pin 20 at the top-right, pin 21 at the top-left and pin 40 at the bottom-left. Pin numbers, labels, bus brackets, drop lanes and drag/drop shall behave as before in the new orientation.
- **FR-WE-15** — Hovering an assignable pin shall show **one popover** with: the pin number and its names (e.g. `Pin 2 · D1`) and STM32 pin; the live "signal · owner" line when an enabled peripheral owns the pin (replaces the old text tooltip, FR-DEV-12); and the pin's functions **grouped by peripheral** (a GPIO row with the pin's names, then one row per peripheral family — e.g. UART, SPI / I2S, I2C, SDMMC, TIM — listing that family's functions once, merging the CSV's Alt 1 and Alt 2 columns) taken from the official Daisy `Seed_pinout.csv`, with the function currently in use highlighted. A pin with no alternate functions says so; power/fixed pins show their fixed function. The board labels carry no extra hint. The popover follows the pointer, stays inside the viewport and does not intercept pointer events. Source data shall come from `resources/Seed_pinout.csv` through the pin-table generator, and shall be verified: its STM32 pin names and D/A numbers must equal the Rev4 CSV's, and any function not corroborated by the Rev4 CSV must be on a reviewed allow-list.
- **FR-WE-16** — The board frame shall have a **transparent background and no border** in normal themes, so the drawing sits on the editor background in every theme (Dark+, Light+, third-party dark themes). High-contrast kinds keep their contrast border. The board body keeps its fixed hardware colours (FR-THM-4).
- **FR-WE-17** — The pin-hover popover (FR-WE-15) shall describe **every** wired item with the same two elements: an owner line `<role> · <device type>` and the highlight of the chip for that role. `role` is the pin function the item uses; `device type` is the registry label (`OLED`, `Pot`, `Button`, `LED`, …) — never the instance id, which the board already shows next to the pin. Bus peripherals keep their footprint signals (`SPI1_MOSI · OLED` highlights `SPI1_MOSI`; `OLED_DC · OLED` highlights the GPIO chip). A pot shows its ADC function (`ADC0 · Pot`, ADC chip highlighted); every other hand-wired control shows `GPIO · <device type>` with the GPIO chip highlighted. If a pot's pin has no ADC function listed the GPIO chip is highlighted instead. Per-pin roles of multi-pin controls (RGB LED, encoder, toggle) are out of scope. Mockup: [`docs/mockups/v30-pin-popover-owner-line.html`](mockups/v30-pin-popover-owner-line.html) (agreed 2026-12-07).


### 3.2 Release notes (`FR-REL-1`)

- **FR-REL-1** — `CHANGELOG.md` shall be written for **end users**: each release lists the features and the main bug fixes a user can notice, in plain language, under a heading `## <version> — <date>` (the format `package-metadata.test.ts` reads). It shall contain **no internal codes** — no requirement IDs (`FR-…`, `NFR-…`), no milestone IDs or names (`M99`, "Wiring Editor board view polish (M99)"), and no references to internal documents — and no content only the team needs (test counts, CI jobs, refactors with no user-visible effect). This applies to the whole history, not just new entries. The link between a release and the internal documentation (milestone, requirement IDs) is **not** kept in the changelog and needs no separate document: it is the `Version` column of the milestone registry in `docs/05_dev-plan.md` and, for archived versions, `docs/vN/05_dev-plan.md`. Exceptions with no registry row — patch releases `0.8.1`, `0.20.5`, `0.27.0`, `0.27.1` — are recoverable from the git history of `CHANGELOG.md`. A unit test shall fail if `CHANGELOG.md` contains a requirement ID or a milestone ID, and the sprint-close protocol (`CLAUDE.md`) and the PR template shall say so.
