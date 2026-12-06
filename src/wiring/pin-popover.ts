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
  /** The GPIO row's label ("GPIO"), or a peripheral family ("UART", "SPI / I2S", …). */
  label: string;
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

const FAMILY_PREFIX =
  /^(SDMMC|USART|UART|LPUART|SPI|I2S|I2C|SAI|TIM|HRTIM|LPTIM|ADC|DAC|FDCAN|USB|DFSDM|QUADSPI|FMC|MCO|ETH|OTG|SPDIFRX|DCMI|LCD|SWPMI|TRACE|D[12]PWREN)/;

/** Peripheral family a function name belongs to (the popover's row label). */
export function functionFamily(fn: string): string {
  const m = FAMILY_PREFIX.exec(fn);
  if (!m) return 'Other';
  const f = m[1]!;
  if (f === 'USART' || f === 'UART' || f === 'LPUART') return 'UART';
  if (f === 'SPI' || f === 'I2S') return 'SPI / I2S';
  if (f === 'D1PWREN' || f === 'D2PWREN') return 'Power';
  return f;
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
  // Alt 1 and Alt 2 merged, each function listed once, in CSV order.
  const alts = [...new Set([...def.functions.alt1, ...def.functions.alt2])];
  if (alts.length === 0) {
    return { ...base, groups: [], note: `${primary} only — no alternate functions` };
  }

  const signal = owner?.signal ?? null;
  // The signal may be a plain GPIO role (e.g. OLED_DC) that is not a listed
  // alternate function — then the pin is in use as its GPIO.
  const signalListed = signal !== null && alts.includes(signal);
  const groups: PinFunctionGroup[] = [{
    label: primary,
    functions: [{ name: names, inUse: owner !== null && !signalListed }],
  }];
  for (const fn of alts) {
    const family = functionFamily(fn);
    let g = groups.find(x => x.label === family);
    if (!g) { g = { label: family, functions: [] }; groups.push(g); }
    g.functions.push({ name: fn, inUse: signalListed && fn === signal });
  }
  return { ...base, groups, note: null };
}
