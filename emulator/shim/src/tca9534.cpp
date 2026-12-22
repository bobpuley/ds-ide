// The emulated TCA9534 behind dev/tca9534.h (FR-DEV-56): its registers live in
// EmulatorState::expanders, its input pins in button_states (the Controls
// Editor's virtual buttons), and LedSampler reports its output pins.
#include "dev/tca9534.h"
#include "emulator_state.h"

namespace daisy {

using daisy_emu::EmulatorState;
using daisy_emu::g_state;

bool tca9534_write_register(uint8_t address, Tca9534Register reg, uint8_t value) {
    const int slot = daisy_emu::expander_slot(address);
    if (slot < 0) return false;
    auto& chip = g_state.expanders[slot];
    switch (reg) {
        case Tca9534Register::OUTPUT: chip.output.store(value); break;
        case Tca9534Register::CONFIG: chip.config.store(value); break;
        // INPUT is read-only on the chip; the driver never writes POLARITY.
        case Tca9534Register::INPUT:
        case Tca9534Register::POLARITY: break;
    }
    return true;
}

bool tca9534_read_register(uint8_t address, Tca9534Register reg, uint8_t& value) {
    const int slot = daisy_emu::expander_slot(address);
    if (slot < 0) return false;
    const auto&   chip   = g_state.expanders[slot];
    const uint8_t output = chip.output.load();
    const uint8_t config = chip.config.load();
    switch (reg) {
        case Tca9534Register::OUTPUT: value = output; break;
        case Tca9534Register::CONFIG: value = config; break;
        case Tca9534Register::POLARITY: value = 0; break;
        case Tca9534Register::INPUT: {
            // An output pin reads back its own level; a released input reads
            // high (external pull-up) and a pressed one low.
            uint8_t levels = 0;
            for (int pin = 0; pin < EmulatorState::kExpanderPins; ++pin) {
                const uint8_t bit  = static_cast<uint8_t>(1u << pin);
                const bool    high = (config & bit)
                    ? !g_state.button_states[daisy_emu::expander_pin(slot, pin)].load()
                    : (output & bit) != 0;
                if (high) levels = static_cast<uint8_t>(levels | bit);
            }
            value = levels;
            break;
        }
    }
    return true;
}

}  // namespace daisy
