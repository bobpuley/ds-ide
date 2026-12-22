// Reject-with-remedy (FR-DEV-13) — an action that would create a pin or
// connector conflict is refused before any state changes, never
// applied-and-flagged. A colliding peripheral occupant gets a one-click
// "move to bus X" remedy when it has a collision-free alternative; a
// colliding hand-wired control never does — the editor never relocates a
// hand-placed control automatically.
import type { PinDef } from '../devices/pin-table.gen';
import type { Attachment } from '../devices/attachment';
import { busAttachment, formatAddress, resolveFootprint, sameBusAddress, sharesBus } from '../devices/attachment';
import { REGISTRY } from '../devices/registry';
import { parseControlsConvention } from '../controllers/controls-convention-parser';
import { computePeripheralDisplayStates, peripheralIds, isPeripheralEnabled } from './peripheral-state';
import { removeFromSource, removeInitFromSource } from './controls-writer';
import { peripheralEditText } from './peripheral-config';

export interface Occupant {
  id: string;
  /** Display name shown in a rejection message, e.g. "vol (Pot)" or "SD Card". */
  label: string;
  kind: 'control' | 'peripheral';
  attachment: Attachment;
}

export type Blocker =
  | { kind: 'pin'; pin: number; signal: string | null; occupant: Occupant }
  | { kind: 'connector'; connectorId: string; occupant: Occupant }
  /** FR-DEV-56: the I2C bus is shareable, but this address on it is taken. */
  | { kind: 'address'; bus: string; address: number; occupant: Occupant };

export interface Remedy {
  /** Human-readable action description, e.g. "Move OLED to I2C1 instead". */
  description: string;
  /** The blocking occupant: the one this remedy would move, or whose address the candidate should avoid. */
  occupantId: string;
  targetBus: string;
  /** FR-DEV-56: set when the fix is another address for the candidate, on the same bus. */
  targetAddress?: number;
}

export interface Rejection {
  blockers: Blocker[];
  remedies: Remedy[];
  /** True when at least one blocker is a hand-wired control (guidance-only, no auto-fix). */
  hasControlBlocker: boolean;
}

function connectorIdOf(a: Attachment): string | null {
  return a.kind === 'connector' ? a.id : null;
}

// Would `attachment` collide with the candidate or any occupant other than
// `excludeId` (the occupant being hypothetically moved)?
function collides(
  attachment: Attachment,
  excludeId: string,
  others: Occupant[],
  candidateAttachment: Attachment,
  pinDefs: PinDef[],
): boolean {
  const connectorId = connectorIdOf(attachment);
  if (connectorId !== null) {
    if (connectorIdOf(candidateAttachment) === connectorId) return true;
    return others.some(o => o.id !== excludeId && connectorIdOf(o.attachment) === connectorId);
  }

  const pins = new Set(resolveFootprint(attachment, pinDefs).map(rp => rp.pin));
  if (pins.size === 0) return false;

  const blockedBy = (other: Attachment): boolean =>
    !sharesBus(attachment, other) && resolveFootprint(other, pinDefs).some(rp => pins.has(rp.pin));
  return blockedBy(candidateAttachment) || others.some(o => o.id !== excludeId && blockedBy(o.attachment));
}

// FR-DEV-56: the first of the candidate's own addresses that no device on its bus uses.
function freeAddress(candidate: Attachment, existing: Occupant[], choices: number[]): number | undefined {
  if (candidate.kind !== 'bus') return undefined;
  return choices.find(address => !existing.some(o => sameBusAddress({ ...candidate, address }, o.attachment)));
}

// Checks whether `candidateAttachment` collides with anything in `existing`.
// Returns null when clear. `candidateBusesFor(occupantId)` reports the buses
// a *blocking peripheral occupant* could be moved to instead — a hand-wired
// control is never offered as a move target, so this is only consulted for
// peripheral blockers. `candidateAddresses` are the I2C addresses the
// candidate itself could use (FR-DEV-56), for suggesting a free one.
export function checkConflict(
  candidateAttachment: Attachment,
  existing: Occupant[],
  pinDefs: PinDef[],
  candidateBusesFor: (occupantId: string) => string[],
  candidateAddresses: number[] = [],
): Rejection | null {
  const blockers: Blocker[] = [];

  const candidateConnector = connectorIdOf(candidateAttachment);
  if (candidateConnector !== null) {
    for (const occ of existing) {
      if (connectorIdOf(occ.attachment) === candidateConnector) {
        blockers.push({ kind: 'connector', connectorId: candidateConnector, occupant: occ });
      }
    }
  } else {
    // A plain pin/pins attachment (a hand-wired control) resolves with no
    // signal of its own — the meaningful signal name at a colliding pin
    // comes from whichever side is bus-attached, typically the candidate.
    const candidateResolved = resolveFootprint(candidateAttachment, pinDefs);
    const candidatePins = new Set(candidateResolved.map(rp => rp.pin));
    const candidateSignalByPin = new Map(candidateResolved.map(rp => [rp.pin, rp.signal]));
    for (const occ of existing) {
      if (sharesBus(candidateAttachment, occ.attachment)) continue;
      if (candidateAttachment.kind === 'bus' && candidateAttachment.address !== undefined
        && sameBusAddress(candidateAttachment, occ.attachment)) {
        blockers.push({ kind: 'address', bus: candidateAttachment.bus, address: candidateAttachment.address, occupant: occ });
        continue;
      }
      for (const rp of resolveFootprint(occ.attachment, pinDefs)) {
        if (!candidatePins.has(rp.pin)) continue;
        const signal = rp.signal ?? candidateSignalByPin.get(rp.pin) ?? null;
        blockers.push({ kind: 'pin', pin: rp.pin, signal, occupant: occ });
      }
    }
  }

  if (blockers.length === 0) return null;

  const hasControlBlocker = blockers.some(b => b.occupant.kind === 'control');

  const remedies: Remedy[] = [];
  const seen = new Set<string>();
  for (const b of blockers) {
    if (b.occupant.kind !== 'peripheral' || seen.has(b.occupant.id)) continue;
    seen.add(b.occupant.id);
    if (b.kind === 'address') {
      const address = freeAddress(candidateAttachment, existing, candidateAddresses);
      if (address !== undefined) {
        remedies.push({
          description: `Use address ${formatAddress(address)} instead`,
          occupantId: b.occupant.id,
          targetBus: b.bus,
          targetAddress: address,
        });
        continue;
      }
    }
    const current = b.occupant.attachment.kind === 'bus' ? b.occupant.attachment : null;
    for (const bus of candidateBusesFor(b.occupant.id)) {
      if (bus === current?.bus) continue;
      const moved = busAttachment(b.occupant.id, bus, current?.address);
      if (!collides(moved, b.occupant.id, existing, candidateAttachment, pinDefs)) {
        remedies.push({
          description: `Move ${b.occupant.label} to ${bus} instead`,
          occupantId: b.occupant.id,
          targetBus: bus,
        });
        break;
      }
    }
  }

  return { blockers, remedies, hasControlBlocker };
}

// Plain-text rejection message naming every blocking pin/connector with its
// signal and owner, any one-click remedies, and guidance when a hand-wired
// control is among the blockers (FR-DEV-13) — the editor never relocates a
// hand-placed control automatically.
export function formatRejection(peripheralLabel: string, rejection: Rejection): string {
  const what = (b: Blocker): string => {
    switch (b.kind) {
      case 'pin': return `D${b.pin}${b.signal ? ` (${b.signal})` : ''}`;
      case 'connector': return `${b.connectorId} connector`;
      case 'address': return `address ${formatAddress(b.address)} on ${b.bus}`;
    }
  };
  const why = rejection.blockers.map(b => `${what(b)} — in use by ${b.occupant.label}`).join('; ');

  const guidance = rejection.hasControlBlocker
    ? ' Move or remove the conflicting control from the board first — controls are not relocated automatically.'
    : '';
  const remedyText = rejection.remedies.length
    ? ` ${rejection.remedies.map(r => r.description).join(' ')}`
    : '';

  return `ds-ide: can't enable ${peripheralLabel} — ${why}.${guidance}${remedyText}`;
}

// Every bus a peripheral could resolve against — a single-element list for
// a fixed-bus peripheral (sdcard), the full choice set for a multi-bus one
// (oled, FR-DEV-14), empty for anything with no bus at all (pin/pins/
// connector-attached devices, or an unknown id). Feeds checkConflict's
// candidateBusesFor parameter from either call site (enabling a peripheral,
// or wiring a new control) so the two never drift into checking different
// bus sets.
export function candidateBusesFor(id: string): string[] {
  const d = REGISTRY[id];
  if (!d) return [];
  return d.busChoices ?? (d.bus ? [d.bus] : []);
}

// Assembles every occupant currently on the board from the effect source
// text — one control occupant per wired control (controls-convention-parser)
// plus one peripheral occupant per *other* enabled peripheral
// (peripheral-state) — excluding `excludingPeripheralId` (the peripheral
// being enabled, which is the candidate, not an existing occupant). Omit it
// entirely when the candidate isn't a peripheral at all (e.g. wiring a new
// control — nothing to exclude, every enabled peripheral is a real occupant).
export function buildOccupants(source: string, excludingPeripheralId?: string): Occupant[] {
  const { controls } = parseControlsConvention(source);
  const controlOccupants: Occupant[] = controls.map(c => ({
    id: c.id,
    label: `${c.id} (${REGISTRY[c.kind]?.label ?? c.kind})`,
    kind: 'control',
    attachment: c.pins ? { kind: 'pins', pins: c.pins } : { kind: 'pin', pin: c.pin },
  }));

  const peripheralOccupants: Occupant[] = computePeripheralDisplayStates(source)
    .filter(p => p.enabled && p.id !== excludingPeripheralId && p.bus)
    .map(p => ({
      id: p.id,
      label: p.label,
      kind: 'peripheral',
      attachment: busAttachment(p.id, p.bus!, p.expander?.address),
    }));

  return [...controlOccupants, ...peripheralOccupants];
}

// FR-UDM-8: removes the occupants a conflict drop replaces — each control
// exactly as its Remove action would, each peripheral as Disable would — so
// the caller can add the new device to the result and write both in one
// edit. An id no longer on the board is skipped: the caller's follow-up
// checkConflict then reports whatever is there instead (stale replace).
export function removeOccupantsFromSource(source: string, ids: string[]): string {
  let text = source;
  for (const id of ids) {
    if (parseControlsConvention(text).controls.some(c => c.id === id)) {
      const afterDecl = removeFromSource(text, id);
      const pots = parseControlsConvention(afterDecl).controls.filter(c => c.kind === 'pot');
      text = removeInitFromSource(afterDecl, id, pots);
    } else if (peripheralIds().includes(id) && isPeripheralEnabled(text, id)) {
      text = peripheralEditText(text, id, false);
    }
  }
  return text;
}
