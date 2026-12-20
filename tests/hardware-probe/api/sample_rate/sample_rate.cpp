// Sample-rate API probe (FR-DEV-52). Uses every libDaisy v9
// SaiHandle::Config::SampleRate value and DaisySeed::SetAudioSampleRate /
// AudioSampleRate / AudioCallbackRate. It is compiled against the emulator
// shim (tests/shim-compile/run_compile_tests.sh) and built and linked against
// real libDaisy v9 (scripts/hardware-build-examples.sh), so a name or
// signature that differs between the two fails one of the builds.
// Never flashed.

#include "daisy_seed.h"

using namespace daisy;

DaisySeed hardware;

volatile float sink;

static void AudioCallback(AudioHandle::InputBuffer  in,
                          AudioHandle::OutputBuffer out,
                          size_t                    size)
{
    for(size_t i = 0; i < size; i++)
    {
        out[0][i] = in[0][i];
        out[1][i] = in[1][i];
    }
}

int main(void)
{
    hardware.Init();
    hardware.SetAudioBlockSize(48);

    const SaiHandle::Config::SampleRate rates[] = {
        SaiHandle::Config::SampleRate::SAI_8KHZ,
        SaiHandle::Config::SampleRate::SAI_16KHZ,
        SaiHandle::Config::SampleRate::SAI_32KHZ,
        SaiHandle::Config::SampleRate::SAI_48KHZ,
        SaiHandle::Config::SampleRate::SAI_96KHZ,
        SaiHandle::Config::SampleRate::SAI_192KHZ,
    };
    for(SaiHandle::Config::SampleRate r : rates)
    {
        hardware.SetAudioSampleRate(r);
        sink = hardware.AudioSampleRate() + hardware.AudioCallbackRate();
    }

    hardware.SetAudioSampleRate(SaiHandle::Config::SampleRate::SAI_96KHZ);
    hardware.StartAudio(AudioCallback);
    for(;;) {}
}
