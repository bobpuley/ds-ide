// Hardware-build probe skeleton (FR-HW-6). scripts/gen-hardware-probe.ts fills
// the four ds-ide blocks with the extension's own codegen, once per device
// variant, and scripts/hardware-build-examples.sh builds each result against
// real libDaisy. The probe only has to compile and link; it is never flashed.

#include "daisy_seed.h"

using namespace daisy;

DaisySeed hardware;

// ds-ide:controls:begin
// ds-ide:controls:end

// ds-ide:peripherals:begin
// ds-ide:peripherals:end

static void AudioCallback(AudioHandle::InterleavingInputBuffer  in,
                          AudioHandle::InterleavingOutputBuffer out,
                          size_t                                size)
{
    for (size_t i = 0; i < size; i++)
        out[i] = in[i];
}

int main(void)
{
    hardware.Init();

// ds-ide:controls:init:begin
// ds-ide:controls:init:end

// ds-ide:peripherals:init:begin
// ds-ide:peripherals:init:end

    hardware.StartAudio(AudioCallback);
    for (;;) { System::Delay(1); }
}
