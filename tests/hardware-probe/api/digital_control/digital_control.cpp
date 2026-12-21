// DigitalControl API probe (FR-DEV-55). Uses every libDaisy v9
// DigitalControl member and System::GetNow(). It is compiled against the
// emulator shim (tests/shim-compile/run_compile_tests.sh) and built and
// linked against real libDaisy v9 (scripts/hardware-build-examples.sh), so a
// name or signature that differs between the two fails one of the builds.
// Never flashed.

#include "daisy_seed.h"

using namespace daisy;

DaisySeed hardware;

volatile uint32_t sink;

int main(void)
{
    hardware.Init();

    DigitalControl button;
    button.Init(true);

    for(;;)
    {
        button.Debounce(hardware.adc.GetFloat(0) > 0.5f);
        if(button.RisingEdge())
            hardware.SetLed(true);
        if(button.FallingEdge())
            hardware.SetLed(false);
        sink = button.Pressed() ? button.TimeHeldMs() : System::GetNow();
        sink += button.state_ + (button.flip_ ? 1u : 0u) + button.rising_edge_time_;
        System::Delay(1);
    }
}
