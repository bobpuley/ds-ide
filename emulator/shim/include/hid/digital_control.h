#pragma once
// libDaisy v9 DigitalControl (hid/digital_control.h), host shim (FR-DEV-55).
// Header-only, same API and debounce logic as v9: an 8-bit shift register of
// samples fed by Debounce(); the effect's call rate sets the timing. For
// inputs that are not a GPIO pin (shift registers, expanders, a callable).
// Members are zero-initialised here (v9 leaves them indeterminate until
// Init()); code that calls Init() first behaves the same.

#include <cstdint>
#include "daisy/system.h"

namespace daisy {

struct DigitalControl {
    uint8_t  state_{0};
    bool     flip_{false};
    uint32_t rising_edge_time_{0};

    DigitalControl() {}

    inline void Init(bool flip) {
        flip_  = flip;
        state_ = 0x00;
    }

    inline void Debounce(bool input) {
        uint8_t in_val;
        if (flip_)
            in_val = input ? 0 : 1;
        else
            in_val = input ? 1 : 0;
        state_ = static_cast<uint8_t>((state_ << 1) | in_val);
        if (RisingEdge()) {
            rising_edge_time_ = System::GetNow();
        }
    }

    inline bool RisingEdge() const { return state_ == 0x7f; }
    inline bool FallingEdge() const { return state_ == 0x80; }
    inline bool Pressed() const { return state_ == 0xff; }

    inline uint32_t TimeHeldMs() const {
        return Pressed() ? System::GetNow() - rising_edge_time_ : 0;
    }
};

}  // namespace daisy
