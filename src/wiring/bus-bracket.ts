// Pure reducer from (peripheral display states, pin table) to one collapsed
// bracket per enabled bus peripheral and board side (FR-DEV-12, FR-DEV-46) — no DOM access, so it's
// unit-testable directly. A bracket spans from its peripheral's topmost to
// bottommost pin row (even across a gap — a wired control interspersed, or a
// non-contiguous footprint), and carries one label, never one per pin.
import type { PinDef } from '../devices/pin-table.gen';
import type { PeripheralDisplayState } from './peripheral-state';
import type { ResolvedPin } from '../devices/attachment';

export interface BusBracket {
  id: string;
  label: string;
  side: 'L' | 'R';
  minRow: number;
  maxRow: number;
  pins: ResolvedPin[];
  /** FR-DEV-57: this bracket's place among the `slots` devices sharing its bus, so each stays clickable. */
  slot: number;
  slots: number;
}

export interface SideSegment {
  side: 'L' | 'R';
  /** Pins on this side, in board-row order. */
  pins: number[];
  minRow: number;
  maxRow: number;
}

// FR-DEV-46: a footprint can span both board sides (the SPI OLED: D7-D10 on
// the left, RESET on D30 on the right). Brackets and drop lanes are drawn
// per side, so this groups the pins per side — left first — with each
// side's row span. Pins not in the table are skipped.
export function splitPinsBySide(pins: number[], pinDefs: PinDef[]): SideSegment[] {
  const segments: SideSegment[] = [];
  for (const side of ['L', 'R'] as const) {
    const defs = pins
      .map(pin => pinDefs.find(d => d.pin === pin))
      .filter((d): d is PinDef => d !== undefined && d.side === side)
      .sort((a, b) => a.row - b.row);
    if (defs.length === 0) continue;
    segments.push({
      side,
      pins: defs.map(d => d.pin!),
      minRow: defs[0]!.row,
      maxRow: defs[defs.length - 1]!.row,
    });
  }
  return segments;
}

// One bracket per enabled peripheral per board side it occupies.
export function computeBusBrackets(
  peripherals: PeripheralDisplayState[],
  pinDefs: PinDef[],
): BusBracket[] {
  const brackets: BusBracket[] = [];

  for (const p of peripherals) {
    if (!p.enabled || p.pins.length === 0) continue;
    const sharing = peripherals.filter(o => o.enabled && o.pins.length > 0 && o.bus === p.bus);

    for (const seg of splitPinsBySide(p.pins.map(rp => rp.pin), pinDefs)) {
      brackets.push({
        id: p.id,
        label: p.label,
        side: seg.side,
        minRow: seg.minRow,
        maxRow: seg.maxRow,
        pins: seg.pins.map(pin => p.pins.find(rp => rp.pin === pin)!),
        slot: sharing.indexOf(p),
        slots: sharing.length,
      });
    }
  }

  return brackets;
}
