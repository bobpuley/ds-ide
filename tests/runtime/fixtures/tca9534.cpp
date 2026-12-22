// M106 test fixture (FR-DEV-56): mirrors expander input P0 onto output P7.
#include "daisy_seed.h"

using namespace daisy;

DaisySeed hw;
Tca9534   expander;

static void AudioCallback(AudioHandle::InterleavingInputBuffer  in,
                          AudioHandle::InterleavingOutputBuffer out,
                          size_t                                size)
{
    for (size_t i = 0; i < size; i++) out[i] = in[i];
}

int main(void)
{
    hw.Init();
    Tca9534::Config cfg;
    cfg.Defaults();
    cfg.i2c_address = 0x21;
    expander.Init(cfg);
    expander.SetConfig(0x7F);  // P7 output, P0-P6 inputs
    hw.StartAudio(AudioCallback);
    while (1) {
        bool high = true;
        expander.ReadPin(0, high);
        expander.WritePin(7, !high);  // pressed = low
        System::Delay(5);
    }
}
