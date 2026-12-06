#pragma once
#include "gpio.h"

namespace daisy {

// Host Switch3 (on-off-on toggle switch) shim (M44, FR-DEV-7; FR-DEV-47).
// Same public API as libDaisy v8.1.0's hid/switch3.h: Init(pina, pinb) with
// both outer terminals, and Read() sampling the position — there is no
// Debounce(). On hardware Read() polls the two pulled-up pins; here it reads
// the virtual position written over IPC (tgl<N>, keyed by pin A).
class Switch3 {
public:
    enum
    {
        POS_CENTER = 0,
        POS_LEFT   = 1,
        POS_UP     = 1,
        POS_RIGHT  = 2,
        POS_DOWN   = 2,
    };

    // Records pin A (pin.pin), which keys the virtual position. Pin B is
    // accepted for source compatibility; its terminal has no separate state.
    void Init(dsy_gpio_pin pina, dsy_gpio_pin pinb);

    // POS_CENTER, POS_UP or POS_DOWN; POS_CENTER before Init().
    int Read();

private:
    int pin_{-1};
};

} // namespace daisy
