# M99 — Wiring Editor Board View Polish

**Version:** 0.28.0
**Status:** planned
**Source:** feature intake 2026-12-06 — board orientation vs. Daisy docs, per-pin alternate functions, dark-theme board background; mockup `docs/mockups/v30-wiring-board-view.html`

## Goal

Make the Wiring Editor's Daisy Seed drawing match the official Daisy pinout image (rotated 180°, USB at the bottom), show every pin's primary and alternate functions in a hover popover fed by the official Daisy `Seed_pinout.csv`, and let the board sit on the editor background in every theme. After this milestone a user can read a pin's functions without leaving the panel, and the drawing no longer shows a mismatched box in dark themes.

## Sprint Tasks

### [ ] feat: Add the official pin-function data to the generated pin table (FR-WE-15)

The pin table only knows the Rev4 schematic CSV; the popover needs the curated Primary / Alt 1 / Alt 2 functions from the official Daisy `Seed_pinout.csv`, and that data must be checked, not trusted blindly.

**Affected files:** `resources/Seed_pinout.csv`, `scripts/gen-pin-table.ts`, `src/devices/pin-table.gen.ts`, `src/test/unit/devices/pin-table.test.ts`

**DoD:**
- `resources/Seed_pinout.csv` is the official Daisy download (LF endings, unmodified content); the root-level copy is removed
- `gen-pin-table.ts` adds `functions: { primary, alt1, alt2 }` to every `PinDef` (trimmed, split on `/`, empty entries dropped); non-GPIO pins take their fixed function (`GND`, `VIN`, `AGND`, `+3V3A`, `+3V3D`, `AUDIO IN/OUT L/R`), ignoring the Daisy-name column (pin 40 is GND, not "PG3")
- Rev4-derived fields (`canonicalBusSignal`, `i2c`/`uart`/`spi`, `sdmmc`) are byte-identical to before
- Unit test: both CSVs agree on the STM32 pin name and D/A numbers of all 30 GPIO rows
- Unit test: every function in the official CSV that is absent from the Rev4 CSV is on an explicit reviewed allow-list in the test (initially `ADC0–11`, `DAC1_OUT1/2`, `SAI2_*`, `USB_HS_*`, `USART3_CK`, `I2C4_SMBA`); an unlisted one fails the test
- Unit test: `functions` for pins D1 (pin 2), D14 (pin 15) and A0/D15 (pin 22) equal the expected values from the CSV
- `npm run gen:pins` is idempotent (re-running produces no diff)

---

### [ ] feat: Rotate the board 180° to match the Daisy docs (FR-WE-14)

The drawing has USB at the top and pin 1 top-left; the official pinout image has USB at the bottom and pin 1 bottom-right.

**Affected files:** `scripts/gen-pin-table.ts`, `src/devices/pin-table.gen.ts`, `src/wiring/wiring-panel.ts`, `src/test/unit/wiring/bus-bracket.test.ts`, `src/test/unit/wiring/drop-targets.test.ts`, `src/test/unit/wiring/wiring-panel.test.ts`, `src/test/unit/devices/pin-table.test.ts`

**DoD:**
- Generated `PinDef`s place pins 21→40 top-to-bottom on the left and 20→1 top-to-bottom on the right (pin 1 bottom-right, pin 21 top-left)
- The micro-USB art sits on the bottom edge; `#usb-port-group` highlight, tooltip and drop-target behaviour (midiUsb INTERNAL) work as before
- Bus brackets, drop lanes and `splitPinsBySide` consume the new `side`/`row` with no code change; their existing tests pass with flipped fixtures only
- Unit test pins the new orientation (pin 1 → side R row 19, pin 21 → side L row 0, pin 40 → side L row 19, pin 20 → side R row 0)
- Manual check in the Extension Development Host: layout matches `docs/mockups/v30-wiring-board-view.html` "Rotated" mode; drag a device onto a pin and wire a bus peripheral end to end

---

### [ ] feat: Show a pin-function popover on pin hover (FR-WE-15)

Pins that carry several functions (e.g. pin 2 → D1 / SD Data 3 / USART3 Rx) give no hint in the panel today; the only hover text is a live tooltip for pins owned by a bus peripheral.

**Affected files:** `src/wiring/pin-popover.ts`, `src/webview/wiring-webview.ts`, `src/wiring/wiring-panel.ts`, `src/test/unit/wiring/pin-popover.test.ts`, `src/test/unit/wiring/wiring-panel.test.ts`

**DoD:**
- `pin-popover.ts` (pure, no DOM) builds the view-model: header `Pin <n> · <names>` + STM32 pin; optional owner line ("signal · owner") when a peripheral owns the pin; Primary / Alt 1 / Alt 2 groups; the function in use is flagged; "no alternate functions" and fixed-pin (power/GND/audio) variants
- The webview renders one `#pin-popover`: follows the pointer, clamped inside the viewport, `pointer-events: none`, hidden on `mouseleave` and while a drag is in progress, styled with `--ds-*` tokens only (no-hardcoded-colours guard stays green; `.ds-hc` border in high-contrast)
- Clicking a wired pin is unchanged: it opens the existing `#device-popover` (Show panel / Remove or Disable, wiring details); the hover popover hides while the device popover is open and does not reappear until it closes; a click on a free pin stays inert (FR-UDM-10)
- Pins with alternate functions show a "+n" hint beside their label (n = number of Alt 1 + Alt 2 functions)
- The old per-pin `data-tip` tooltip path is removed for pins and its tests are migrated to the popover (owner line preserved); the USB-connector tooltip is unchanged
- Unit tests cover each view-model variant (free GPIO with alts, no alts, owned pin, fixed pin) and the "+n" count
- Manual check matches mockup option A in Dark+, Light+ and a high-contrast theme

---

### [ ] fix: Make the board frame transparent and borderless (FR-WE-16)

In dark themes the frame uses the editor-widget colour (#252526 in Dark+) against the #1e1e1e editor background, so the drawing sits in a visibly mismatched box.

**Affected files:** `src/wiring/wiring-panel.ts`, `src/test/unit/wiring/wiring-panel.test.ts`, `src/test/unit/webview/no-hardcoded-colours.test.ts`

**DoD:**
- `#board-frame` has `background: transparent` and no border in normal themes; `.ds-hc` still adds the contrast border in high-contrast kinds
- The board body, USB art and pin colours keep their fixed hardware colours (FR-THM-4); no new hardcoded colours outside `board-art.ts`
- Unit test asserts the generated CSS has no `--ds-surface-raised` background or border on `#board-frame`
- Manual check: no visible box around the drawing in Dark+, Light+ and a third-party dark theme
