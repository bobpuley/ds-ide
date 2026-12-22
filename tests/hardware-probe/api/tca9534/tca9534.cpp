// Tca9534 / I2CHandle API probe (FR-DEV-56). Uses every public libDaisy v9
// Tca9534 member and the I2CHandle calls the shim provides. It is compiled
// against the emulator shim (tests/shim-compile/run_compile_tests.sh) and built
// and linked against real libDaisy v9 (scripts/hardware-build-examples.sh), so a
// name or signature that differs between the two fails one of the builds.
// Never flashed.

#include "daisy_seed.h"

using namespace daisy;

DaisySeed hardware;

volatile uint32_t sink;

static void OnDone(void* context, I2CHandle::Result result)
{
    *static_cast<volatile uint32_t*>(context) = result == I2CHandle::Result::OK ? 1 : 0;
}

int main(void)
{
    hardware.Init();

    // Owned bus.
    Tca9534 owned;
    owned.Init();
    Tca9534::Config cfg;
    cfg.Defaults();
    cfg.i2c_address = 0x27;
    owned.Init(cfg);

    // Shared bus.
    I2CHandle::Config i2c_cfg;
    i2c_cfg.periph         = I2CHandle::Config::Peripheral::I2C_1;
    i2c_cfg.speed          = I2CHandle::Config::Speed::I2C_400KHZ;
    i2c_cfg.mode           = I2CHandle::Config::Mode::I2C_MASTER;
    i2c_cfg.pin_config.scl = Pin(PORTB, 8);
    i2c_cfg.pin_config.sda = Pin(PORTB, 9);
    I2CHandle i2c;
    if(i2c.Init(i2c_cfg) != I2CHandle::Result::OK)
        sink = i2c.GetConfig().address;
    Tca9534 shared;
    shared.Init(i2c);
    shared.Init(i2c, 0x21);
    shared.SetOutputState(0x00);
    shared.SetConfig(0xFE);
    shared.PinMode(1, Tca9534Mode::OUTPUT);
    shared.PinMode(2, Tca9534Mode::INPUT);
    shared.WritePin(0, true);

    uint8_t data[2] = {0, 0};
    i2c.TransmitBlocking(0x50, data, 2, 10);
    i2c.ReceiveBlocking(0x50, data, 2, 10);
    i2c.TransmitDma(0x50, data, 2, OnDone, const_cast<uint32_t*>(&sink));
    i2c.ReceiveDma(0x50, data, 2, OnDone, const_cast<uint32_t*>(&sink));
    i2c.WriteDataAtAddress(0x50, static_cast<uint8_t>(Tca9534Register::OUTPUT), 1, data, 1, 10);
    i2c.ReadDataAtAddress(0x50, static_cast<uint8_t>(Tca9534Register::INPUT), 1, data, 1, 10);

    for(;;)
    {
        uint8_t port = 0;
        bool    high = false;
        if(shared.ReadInput(port) && shared.ReadPin(3, high))
            sink = port + (high ? 1u : 0u);
        sink = shared.OutputState() + shared.ConfigRegister() + shared.Address()
               + (shared.LastTransferOk() ? 1u : 0u) + (shared.LastReadOk() ? 1u : 0u);
        System::Delay(1);
    }
}
