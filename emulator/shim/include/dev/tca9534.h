#pragma once
// libDaisy v9 Tca9534 (dev/tca9534.h), host shim (FR-DEV-56). Same API and
// driver logic as v9; only the register transfer differs: it reaches the
// emulated chip (tca9534.cpp) instead of the I2C bus.
//
// Input pins: a virtual button in the Controls Editor. Released reads high and
// pressed reads low, as on a board with the external pull-ups the chip needs
// (it has none). Output pins: a virtual LED, lit when the pin is high.

#include <cstdint>
#include "daisy/gpio.h"
#include "daisy/i2c_handle.h"

namespace daisy {

enum class Tca9534Register : uint8_t {
    INPUT    = 0x00,
    OUTPUT   = 0x01,
    POLARITY = 0x02,
    CONFIG   = 0x03,  // 1 = input, 0 = output
};

enum class Tca9534Mode : uint8_t { INPUT, OUTPUT };

// Register access on the emulated chip. False when no TCA9534 (0x20-0x27) or
// TCA9534A (0x38-0x3F) can answer at `address`. Lock-free: safe from the audio callback.
bool tca9534_write_register(uint8_t address, Tca9534Register reg, uint8_t value);
bool tca9534_read_register(uint8_t address, Tca9534Register reg, uint8_t& value);

class Tca9534 {
public:
    struct Config {
        I2CHandle::Config i2c_config;
        uint8_t           i2c_address;

        void Defaults() {
            i2c_config.periph         = I2CHandle::Config::Peripheral::I2C_1;
            i2c_config.speed          = I2CHandle::Config::Speed::I2C_400KHZ;
            i2c_config.mode           = I2CHandle::Config::Mode::I2C_MASTER;
            i2c_config.pin_config.scl = Pin(PORTB, 8);
            i2c_config.pin_config.sda = Pin(PORTB, 9);
            i2c_address               = 0x20;
        }
    };

    Tca9534() {}

    void Init() {
        Config cfg;
        cfg.Defaults();
        Init(cfg);
    }

    void Init(const Config& config) {
        address_ = config.i2c_address;
        owned_i2c_.Init(config.i2c_config);
        i2c_          = &owned_i2c_;
        config_       = 0xFF;
        output_state_ = 0x00;
        WriteReg(Tca9534Register::CONFIG, config_);
        WriteReg(Tca9534Register::OUTPUT, output_state_);
    }

    // As in v9, a shared-bus Init writes no register: the chip keeps its
    // power-on state (all inputs, output register 0xFF) until the first call.
    void Init(I2CHandle& i2c, uint8_t address = 0x20) {
        i2c_          = &i2c;
        address_      = address;
        config_       = 0xFF;
        output_state_ = 0x00;
    }

    bool SetConfig(uint8_t config) {
        config_ = config;
        return WriteReg(Tca9534Register::CONFIG, config_);
    }

    bool SetOutputState(uint8_t output) {
        output_state_ = output;
        return WriteReg(Tca9534Register::OUTPUT, output_state_);
    }

    bool PinMode(uint8_t pin, Tca9534Mode mode) {
        if (pin > 7) return false;
        config_ = WithBit(config_, pin, mode == Tca9534Mode::INPUT);
        return WriteReg(Tca9534Register::CONFIG, config_);
    }

    bool WritePin(uint8_t pin, bool high) {
        if (pin > 7) return false;
        output_state_ = WithBit(output_state_, pin, high);
        return WriteReg(Tca9534Register::OUTPUT, output_state_);
    }

    bool ReadInput(uint8_t& value) {
        last_ok_ = BusReady() && tca9534_read_register(address_, Tca9534Register::INPUT, value);
        return last_ok_;
    }

    bool ReadPin(uint8_t pin, bool& high) {
        uint8_t value = 0;
        if (!ReadInput(value) || pin > 7) return false;
        high = (value & (1u << pin)) != 0;
        return true;
    }

    bool LastTransferOk() const { return last_ok_; }
    bool LastReadOk() const { return last_ok_; }

    uint8_t OutputState() const { return output_state_; }
    uint8_t ConfigRegister() const { return config_; }
    uint8_t Address() const { return address_; }

private:
    static uint8_t WithBit(uint8_t reg, uint8_t pin, bool set) {
        return static_cast<uint8_t>(set ? (reg | (1u << pin)) : (reg & ~(1u << pin)));
    }

    // Asks the handle with an empty transfer, so an uninitialised or slave-mode bus fails.
    bool BusReady() {
        return i2c_ != nullptr
            && i2c_->WriteDataAtAddress(address_, 0, 1, nullptr, 0, 10) == I2CHandle::Result::OK;
    }

    bool WriteReg(Tca9534Register reg, uint8_t value) {
        last_ok_ = BusReady() && tca9534_write_register(address_, reg, value);
        return last_ok_;
    }

    I2CHandle* i2c_{nullptr};
    I2CHandle  owned_i2c_;
    uint8_t    address_{0x20};
    uint8_t    output_state_{0x00};
    uint8_t    config_{0xFF};
    bool       last_ok_{false};
};

}  // namespace daisy
