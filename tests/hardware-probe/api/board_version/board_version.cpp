// Board-version API probe (FR-DEV-53). Uses every libDaisy v9
// DaisySeed::BoardVersion value and CheckBoardVersion(). It is compiled
// against the emulator shim (tests/shim-compile/run_compile_tests.sh) and
// built and linked against real libDaisy v9
// (scripts/hardware-build-examples.sh), so a name or signature that differs
// between the two fails one of the builds. Never flashed.

#include "daisy_seed.h"

using namespace daisy;

DaisySeed hardware;

int main(void)
{
    hardware.Init();

    bool led = false;
    switch(hardware.CheckBoardVersion())
    {
        case DaisySeed::BoardVersion::DAISY_SEED: led = false; break;
        case DaisySeed::BoardVersion::DAISY_SEED_1_1: led = true; break;
        case DaisySeed::BoardVersion::DAISY_SEED_2_DFM: led = false; break;
        case DaisySeed::BoardVersion::DAISY_SEED_1_2: led = true; break;
        case DaisySeed::BoardVersion::DAISY_SEED_3: led = false; break;
    }
    hardware.SetLed(led);
    for(;;) {}
}
