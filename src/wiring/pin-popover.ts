// Pure view-model for the pin-hover popover (FR-WE-15) — no DOM access, so it
// is unit-testable directly; the webview only renders what this returns.
import type { PinDef } from '../devices/pin-table.gen';

/** The peripheral occupying a pin, as the webview learns it from the bus brackets. */
export interface PinOwner {
  signal: string | null;
  owner: string;
}

export interface PinFunctionChip {
  name: string;
  /** True for the function the pin is currently driven as (owner's signal). */
  inUse: boolean;
}

export interface PinFunctionGroup {
  label: 'Primary' | 'Alt 1' | 'Alt 2';
  functions: PinFunctionChip[];
}

export interface PinPopoverModel {
  /** `Pin <n> · <names>` */
  title: string;
  stm32: string | null;
  /** `signal · owner` when an enabled peripheral owns the pin. */
  ownerLine: string | null;
  /** Empty for fixed pins and for GPIOs with no alternates (see `note`). */
  groups: PinFunctionGroup[];
  note: string | null;
}

/** Number of Alt 1 + Alt 2 functions — the "+n" hint beside a pin's label. */
export function pinAltCount(def: PinDef): number {
  return def.pin === null ? 0 : def.functions.alt1.length + def.functions.alt2.length;
}

export function buildPinPopoverModel(def: PinDef, owner: PinOwner | null): PinPopoverModel {
  const primary = def.functions.primary.join(' / ');
  if (def.pin === null) {
    return {
      title: `Pin ${def.headerPin} · ${primary}`,
      stm32: def.stm32,
      ownerLine: null,
      groups: [],
      note: `${primary} — fixed, not assignable`,
    };
  }

  const names = def.aLabel ? `${def.aLabel} / ${def.label}` : def.label;
  const base = {
    title: `Pin ${def.headerPin} · ${names}`,
    stm32: def.stm32,
    ownerLine: owner ? `${owner.signal ?? '—'} · ${owner.owner}` : null,
  };
  if (pinAltCount(def) === 0) {
    return { ...base, groups: [], note: `${primary} only — no alternate functions` };
  }

  const raw: Array<[PinFunctionGroup['label'], string[]]> = [
    ['Primary', def.functions.primary],
    ['Alt 1', def.functions.alt1],
    ['Alt 2', def.functions.alt2],
  ];
  const signal = owner?.signal ?? null;
  // The signal may be a plain GPIO role (e.g. OLED_DC) that is not a listed
  // alternate function — then the pin is in use as its Primary (GPIO).
  const signalListed = signal !== null && raw.some(([, fns]) => fns.includes(signal));
  const groups = raw
    .filter(([label, fns]) => label === 'Primary' || fns.length > 0)
    .map(([label, fns]) => ({
      label,
      functions: fns.map(name => ({
        name,
        inUse: owner !== null && (signalListed ? name === signal : label === 'Primary'),
      })),
    }));
  return { ...base, groups, note: null };
}
