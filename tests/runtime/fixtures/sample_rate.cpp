// M104 test fixture (FR-DEV-52): passthrough that runs at 8 kHz, then switches
// to 96 kHz while audio runs (the emulator applies it and warns).
#include "daisy_seed.h"

using namespace daisy;

DaisySeed hw;

static void Callback(AudioHandle::InterleavingInputBuffer  in,
                     AudioHandle::InterleavingOutputBuffer out,
                     size_t                                size)
{
    for (size_t i = 0; i < size; i++)
        out[i] = in[i];
}

int main(void)
{
    hw.Init();
    hw.SetAudioBlockSize(48);
    hw.SetAudioSampleRate(SaiHandle::Config::SampleRate::SAI_8KHZ);
    hw.StartAudio(Callback);
    System::Delay(3000);  // leaves the test time to see 8 kHz first
    hw.SetAudioSampleRate(SaiHandle::Config::SampleRate::SAI_96KHZ);
    while (1) { System::Delay(10); }
}
