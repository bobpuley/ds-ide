#include "daisy/switch3.h"
#include "emulator_state.h"

namespace daisy {

void Switch3::Init(dsy_gpio_pin pina, dsy_gpio_pin /*pinb*/) {
    pin_ = canonical_gpio_index(pina);  // AC-48: port*32+pin to avoid aliasing
}

int Switch3::Read() {
    if (pin_ < 0 || pin_ >= daisy_emu::EmulatorState::kNumGpioPins) return POS_CENTER;
    const int raw = daisy_emu::g_state.toggle_states[pin_].load(std::memory_order_relaxed);
    // The IPC server range-checks positions; anything else reads as centre.
    return (raw == POS_UP || raw == POS_DOWN) ? raw : POS_CENTER;
}

}  // namespace daisy
