# M100 — Pin Popover Owner Line

**Version:** 0.28.1
**Status:** planned
**Source:** feature intake 2026-12-07 — the pin popover describes OLED pins in two different ways and hand-wired controls not at all; mockup `docs/mockups/v30-pin-popover-owner-line.html`

## Goal

Make the pin-hover popover describe every wired item the same way: an owner line `<role> · <device type>` and the matching chip highlighted. After this milestone a pot on D15 shows `ADC0 · Pot` with the ADC0 chip highlighted, a button shows `GPIO · Button`, and the OLED pins are unchanged.

## Sprint Tasks

### [x] feat: Give hand-wired controls an owner line and highlight in the pin popover (FR-WE-17)

Hand-wired controls get `owner: null` in the overlay state, so their pins show no owner line and no highlighted chip, unlike bus-peripheral pins.

**Affected files:** `src/wiring/pin-overlay-state.ts`, `src/wiring/pin-popover.ts`, `src/webview/wiring-webview.ts`, `src/test/unit/wiring/pin-overlay-state.test.ts`, `src/test/unit/wiring/pin-popover.test.ts`

**DoD:**
- `computePinOverlayStates` returns a `PinOwner` for every hand-wired pin: `owner` is the registry label of its device type (never the instance id), `signal` is the role
- A pot's role is the pin's ADC-family function (D15 → `ADC0 · Pot`, `ADC0` chip highlighted); if the pin lists no ADC function the GPIO chip is highlighted and nothing throws
- Button, LED, toggle, RGB LED and encoder pins show `GPIO · <device type>` with the GPIO chip highlighted
- OLED pins are unchanged (`SPI1_MOSI · OLED` highlights `SPI1_MOSI`; `OLED_DC · OLED` highlights the GPIO chip)
- Unit tests cover the pot, a plain GPIO control, the no-ADC fallback and the unchanged OLED cases; existing popover and overlay tests pass
- Manual check in the Extension Development Host: hover D15 (pot), D16 (button), D9 and D10 (OLED) and compare with the mockup
