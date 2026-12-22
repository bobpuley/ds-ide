#pragma once
// libDaisy v9 I2CHandle (per/i2c.h), host shim (FR-DEV-56). Same public API; the
// emulator has no I2C bus, so transfers do nothing: sends are accepted and
// receives read zeros. Device shims (dev/tca9534.h) talk to the emulator state
// themselves and use the handle only to know the bus is usable.
//
// A transfer on a handle that was never initialised returns ERR here; on the
// board it dereferences a null pointer.

#include <cstdint>
#include <cstring>
#include "daisy/gpio.h"

namespace daisy {

class I2CHandle {
public:
    struct Config {
        enum class Mode { I2C_MASTER, I2C_SLAVE };
        enum class Peripheral { I2C_1 = 0, I2C_2, I2C_3, I2C_4 };
        enum class Speed { I2C_100KHZ, I2C_400KHZ, I2C_1MHZ };

        // v9 leaves these indeterminate until set; the values here are its zeros.
        Peripheral periph{Peripheral::I2C_1};
        struct {
            Pin scl;
            Pin sda;
        } pin_config;
        Speed   speed{Speed::I2C_100KHZ};
        Mode    mode{Mode::I2C_MASTER};
        uint8_t address = 0x10;
    };

    enum class Result { OK, ERR };
    enum class Direction { TRANSMIT, RECEIVE };

    typedef void (*CallbackFunctionPtr)(void* context, Result result);

    I2CHandle() = default;
    I2CHandle(const I2CHandle& other) = default;
    I2CHandle& operator=(const I2CHandle& other) = default;

    Result Init(const Config& config) {
        // v9 rejects reserved slave addresses.
        if (config.mode == Config::Mode::I2C_SLAVE && (config.address < 16 || config.address > 119))
            return Result::ERR;
        config_      = config;
        initialised_ = true;
        return Result::OK;
    }

    const Config& GetConfig() const { return config_; }

    Result TransmitBlocking(uint16_t, uint8_t*, uint16_t, uint32_t) { return Ready(); }

    Result ReceiveBlocking(uint16_t, uint8_t* data, uint16_t size, uint32_t) { return Zeros(data, size); }

    // The callback runs before the call returns; on the board it runs from the DMA interrupt.
    Result TransmitDma(uint16_t, uint8_t*, uint16_t, CallbackFunctionPtr callback, void* callback_context) {
        return Finish(Ready(), callback, callback_context);
    }

    Result ReceiveDma(uint16_t, uint8_t* data, uint16_t size, CallbackFunctionPtr callback, void* callback_context) {
        return Finish(Zeros(data, size), callback, callback_context);
    }

    Result ReadDataAtAddress(uint16_t, uint16_t, uint16_t, uint8_t* data, uint16_t data_size, uint32_t) {
        return IsMaster() ? Zeros(data, data_size) : Result::ERR;
    }

    Result WriteDataAtAddress(uint16_t, uint16_t, uint16_t, uint8_t*, uint16_t, uint32_t) {
        return IsMaster() ? Result::OK : Result::ERR;
    }

private:
    Result Ready() const { return initialised_ ? Result::OK : Result::ERR; }
    bool   IsMaster() const { return initialised_ && config_.mode == Config::Mode::I2C_MASTER; }

    Result Zeros(uint8_t* data, uint16_t size) const {
        if (initialised_ && data != nullptr) std::memset(data, 0, size);
        return Ready();
    }

    static Result Finish(Result result, CallbackFunctionPtr callback, void* context) {
        if (result == Result::OK && callback != nullptr) callback(context, result);
        return result;
    }

    Config config_{};
    bool   initialised_{false};
};

}  // namespace daisy
