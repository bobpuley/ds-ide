// Unit test for the Tca9534 / I2CHandle shims (FR-DEV-56): v9 driver semantics
// over an emulated register file, virtual buttons in, LED telemetry out.

#include "daisy_seed.h"
#include "dev/tca9534.h"
#include "emulator_state.h"
#include "led_telemetry.h"

#include <cstdio>
#include <memory>
#include <string>
#include <vector>

namespace daisy_emu {
EmulatorState g_state;  // single global, as defined in runtime/main.cpp
}

using daisy_emu::EmulatorState;
using daisy_emu::g_state;
using namespace daisy;

static int failures = 0;
#define CHECK(cond, msg) do { \
    if (!(cond)) { std::printf("  FAIL  %s\n", msg); ++failures; } \
    else         { std::printf("  PASS  %s\n", msg); } \
} while (0)

static std::unique_ptr<daisy_emu::LedSampler> g_sampler;
static std::vector<std::string> drain() {
    std::vector<std::string> out;
    g_sampler->collect([&](const char* m) { out.push_back(m); });
    return out;
}

static void reset() {
    for (auto& b : g_state.button_states) b.store(false);
    for (auto& e : g_state.expanders) { e.output.store(0xFF); e.config.store(0xFF); }
    g_sampler = std::make_unique<daisy_emu::LedSampler>();
}

static bool has(const std::vector<std::string>& v, const std::string& m) {
    for (const auto& s : v) if (s == m) return true;
    return false;
}

static void test_pin_mapping() {
    std::printf("--- virtual pin numbers ---\n");
    CHECK(daisy_emu::expander_slot(0x20) == 0 && daisy_emu::expander_slot(0x27) == 7, "TCA9534 addresses map to slots 0-7");
    CHECK(daisy_emu::expander_slot(0x38) == 8 && daisy_emu::expander_slot(0x3F) == 15, "TCA9534A addresses map to slots 8-15");
    CHECK(daisy_emu::expander_slot(0x1F) == -1 && daisy_emu::expander_slot(0x28) == -1 && daisy_emu::expander_slot(0x40) == -1,
          "any other address has no slot");
    CHECK(daisy_emu::expander_pin(0, 0) == 64 && daisy_emu::expander_pin(15, 7) == 191, "pins follow the board's 64 GPIO slots");
    CHECK(EmulatorState::kNumDigitalPins == 192, "192 digital pins in total");
}

static void test_i2c_handle() {
    std::printf("--- I2CHandle ---\n");
    I2CHandle i2c;
    uint8_t data[2] = {7, 7};
    CHECK(i2c.WriteDataAtAddress(0x20, 1, 1, data, 1, 10) == I2CHandle::Result::ERR, "a transfer before Init fails");
    I2CHandle::Config cfg;
    cfg.periph         = I2CHandle::Config::Peripheral::I2C_1;
    cfg.speed          = I2CHandle::Config::Speed::I2C_400KHZ;
    cfg.mode           = I2CHandle::Config::Mode::I2C_MASTER;
    cfg.pin_config.scl = Pin(PORTB, 8);
    cfg.pin_config.sda = Pin(PORTB, 9);
    CHECK(i2c.Init(cfg) == I2CHandle::Result::OK, "Init succeeds");
    CHECK(i2c.GetConfig().speed == I2CHandle::Config::Speed::I2C_400KHZ && i2c.GetConfig().address == 0x10, "GetConfig returns the config");
    CHECK(i2c.ReceiveBlocking(0x50, data, 2, 10) == I2CHandle::Result::OK && data[0] == 0 && data[1] == 0, "a receive reads zeros");
    static int calls = 0;
    i2c.TransmitDma(0x50, data, 2, [](void* c, I2CHandle::Result r) {
        if (r == I2CHandle::Result::OK) ++*static_cast<int*>(c);
    }, &calls);
    CHECK(calls == 1, "a DMA transfer runs its callback");
    I2CHandle copy = i2c;
    CHECK(copy.TransmitBlocking(0x50, data, 2, 10) == I2CHandle::Result::OK, "a copied handle is initialised too");
    cfg.mode = I2CHandle::Config::Mode::I2C_SLAVE;
    i2c.Init(cfg);
    CHECK(i2c.ReadDataAtAddress(0x20, 0, 1, data, 1, 10) == I2CHandle::Result::ERR, "register access in slave mode fails, as in v9");
}

static void test_inputs() {
    std::printf("--- inputs ---\n");
    reset();
    Tca9534 exp;
    exp.Init();
    CHECK(exp.Address() == 0x20 && exp.ConfigRegister() == 0xFF && exp.OutputState() == 0x00, "Init(): 0x20, all inputs, outputs low");
    CHECK(exp.LastTransferOk(), "Init() writes the registers");
    uint8_t port = 0;
    CHECK(exp.ReadInput(port) && port == 0xFF, "released inputs read high (external pull-ups)");
    g_state.button_states[daisy_emu::expander_pin(0, 3)].store(true);
    CHECK(exp.ReadInput(port) && port == 0xF7, "a pressed input reads low");
    bool high = true;
    CHECK(exp.ReadPin(3, high) && !high, "ReadPin of the pressed pin is low");
    CHECK(exp.ReadPin(2, high) && high, "ReadPin of a released pin is high");
    CHECK(!exp.ReadPin(8, high), "ReadPin rejects pin 8");
}

static void test_outputs() {
    std::printf("--- outputs ---\n");
    reset();
    Tca9534 exp;
    exp.Init();
    CHECK(drain().empty(), "input pins send no LED telemetry");
    CHECK(exp.PinMode(5, Tca9534Mode::OUTPUT) && exp.ConfigRegister() == 0xDF, "PinMode clears the config bit");
    CHECK(has(drain(), "{\"type\":\"led\",\"gpioPin\":69,\"lit\":false}"), "a new output reports its level");
    CHECK(exp.WritePin(5, true) && exp.OutputState() == 0x20, "WritePin sets the output bit");
    auto msgs = drain();
    CHECK(msgs.size() == 1 && has(msgs, "{\"type\":\"led\",\"gpioPin\":69,\"lit\":true}"), "a high output lights its LED");
    uint8_t port = 0;
    exp.ReadInput(port);
    CHECK(port == 0xFF, "an output pin reads back its own level");
    exp.WritePin(5, false);
    exp.ReadInput(port);
    CHECK(port == 0xDF, "a low output reads back low");
    drain();
    exp.WritePin(5, true);
    drain();
    exp.PinMode(5, Tca9534Mode::INPUT);
    CHECK(has(drain(), "{\"type\":\"led\",\"gpioPin\":69,\"lit\":false}"), "turning a lit output into an input clears its LED");
    CHECK(!exp.PinMode(8, Tca9534Mode::OUTPUT) && !exp.WritePin(8, true), "pin 8 is rejected");
}

static void test_shared_bus() {
    std::printf("--- shared bus ---\n");
    reset();
    Tca9534 none;
    CHECK(!none.WritePin(0, true) && !none.LastTransferOk(), "a driver without Init has no bus");
    I2CHandle i2c;
    Tca9534 early;
    early.Init(i2c, 0x21);
    CHECK(!early.SetConfig(0x00), "a shared bus that was never initialised fails");

    I2CHandle::Config cfg;
    cfg.periph = I2CHandle::Config::Peripheral::I2C_1;
    cfg.speed  = I2CHandle::Config::Speed::I2C_400KHZ;
    cfg.mode   = I2CHandle::Config::Mode::I2C_MASTER;
    i2c.Init(cfg);
    Tca9534 a, b, missing;
    a.Init(i2c, 0x21);
    b.Init(i2c, 0x22);
    missing.Init(i2c, 0x50);
    CHECK(a.SetConfig(0x00) && b.SetConfig(0xFF), "two expanders share one bus");
    // Shared Init writes nothing: the chip still holds its power-on output (all high).
    uint8_t port = 0;
    CHECK(a.ReadInput(port) && port == 0xFF, "outputs start high until SetOutputState, as on the chip");
    a.SetOutputState(0x01);
    CHECK(a.ReadInput(port) && port == 0x01, "SetOutputState drives the port");
    g_state.button_states[daisy_emu::expander_pin(2, 0)].store(true);
    CHECK(b.ReadInput(port) && port == 0xFE, "the second expander has its own pins");
    CHECK(!missing.ReadInput(port) && !missing.LastReadOk(), "no chip answers at a foreign address");
}

int main() {
    test_pin_mapping();
    test_i2c_handle();
    test_inputs();
    test_outputs();
    test_shared_bus();
    std::printf(failures ? "\n%d failure(s)\n" : "\nAll passed\n", failures);
    return failures ? 1 : 0;
}
