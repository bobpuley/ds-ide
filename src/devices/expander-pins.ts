// FR-DEV-56/57: the virtual pin numbers of an I/O expander's pins, continuing
// after the board's 64 GPIO slots. Mirrors expander_slot()/expander_pin() in
// emulator/runtime/emulator_state.h; both sides must change together. An
// expander input is a `btn<N>` control id and an output a `led` gpioPin.
const NUM_BOARD_PINS = 64;
const NUM_SLOTS = 16;
export const EXPANDER_PINS = 8;
export const NUM_DIGITAL_PINS = NUM_BOARD_PINS + NUM_SLOTS * EXPANDER_PINS;

/** 0-7 for a TCA9534 address (0x20-0x27), 8-15 for a TCA9534A (0x38-0x3F), else null. */
export function expanderSlot(address: number): number | null {
  if (address >= 0x20 && address <= 0x27) return address - 0x20;
  if (address >= 0x38 && address <= 0x3f) return address - 0x38 + 8;
  return null;
}

/** The digital pin number of pin `pin` (0-7) of the expander at `address`, or null. */
export function expanderPin(address: number, pin: number): number | null {
  const slot = expanderSlot(address);
  return slot === null ? null : NUM_BOARD_PINS + slot * EXPANDER_PINS + pin;
}
