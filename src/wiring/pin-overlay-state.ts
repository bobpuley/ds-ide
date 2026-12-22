// Pure reducer combining wired-control state and bus-peripheral occupancy
// into one final visual class per assignable pin (FR-DEV-11/12 regression
// fix) — no DOM access, so it's unit-testable directly. Computing the full
// end-state on every call (rather than incrementally add/removing classes
// in the DOM) is deliberate: the earlier DOM-side version only ever *added*
// `pin-bus` and never restored the default class once a peripheral was
// disabled, leaving its pins visually "connected" forever. A pure "what
// should this pin look like right now" function makes that class of bug
// structurally impossible — applying it is just "set the classList to
// exactly this," never a delta.
import type { PinDef, WiredPin } from './wiring-panel';
import type { PeripheralDisplayState } from './peripheral-state';
import { computePinDisplayStates, type PinDisplayClass } from './wired-pin-state';
import { computeBusBrackets } from './bus-bracket';
import type { PinOwner } from './pin-popover';
import { REGISTRY } from '../devices/registry';

/** FR-WE-17: the role a hand-wired control uses on its pin — a pot's ADC function, otherwise GPIO. */
function wiredRole(wp: WiredPin, def: PinDef | undefined): string {
  if (wp.deviceType === 'pot' && def) {
    const adc = [...def.functions.alt1, ...def.functions.alt2].find(fn => /^ADC\d+$/.test(fn));
    if (adc) return adc;
  }
  return 'GPIO';
}

export interface PinOverlayState {
  pin: number;
  className: PinDisplayClass | 'pin-bus';
  assignedId: string | null;
  /** The owner's role + registry label (FR-WE-15/17 popover) — set for any wired control or bus-peripheral pin. */
  owner: PinOwner | null;
}

export function computePinOverlayStates(
  pinDefs: PinDef[],
  wiredPins: WiredPin[],
  peripherals: PeripheralDisplayState[],
): PinOverlayState[] {
  const wiredByPin = new Map(wiredPins.map(wp => [wp.pinNumber, wp] as const));
  const defByPin = new Map(pinDefs.filter(d => d.pin !== null).map(d => [d.pin as number, d] as const));
  const owned = new Map<number, { signal: string | null; owner: string }>();
  for (const b of computeBusBrackets(peripherals, pinDefs)) {
    for (const rp of b.pins) {
      const sharing = owned.get(rp.pin);
      owned.set(rp.pin, { signal: rp.signal, owner: sharing ? `${sharing.owner} + ${b.label}` : b.label });
    }
  }

  return computePinDisplayStates(pinDefs, wiredPins).map(ws => {
    const wp = wiredByPin.get(ws.pin);
    if (wp) {
      const label = REGISTRY[wp.deviceType]?.label ?? wp.deviceType;
      return {
        pin: ws.pin, className: ws.className, assignedId: ws.assignedId,
        owner: { signal: wiredRole(wp, defByPin.get(ws.pin)), owner: label },
      };
    }
    const info = owned.get(ws.pin);
    if (!info) {
      return { pin: ws.pin, className: ws.className, assignedId: ws.assignedId, owner: null };
    }
    return {
      pin: ws.pin,
      className: 'pin-bus' as const,
      assignedId: null,
      owner: { signal: info.signal, owner: info.owner },
    };
  });
}
