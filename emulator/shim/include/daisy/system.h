#pragma once
#include <cstdint>

namespace daisy {

class System {
public:
    // Block for approximately ms milliseconds.
    // In the emulator this maps to the host nanosleep (FR-SH-4).
    static void Delay(uint32_t ms);

    // Milliseconds since the emulator started (v9: since SysTick started).
    // Wraps like v9's uint32_t tick, after ~49.7 days.
    static uint32_t GetNow();
};

} // namespace daisy
