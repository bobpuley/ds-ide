#pragma once
// libDaisy v9 Logger (hid/logger.h + hid/logger_impl.h), host shim
// (FR-DEV-54). Same static API and destinations. Every destination except
// LOGGER_NONE prints to the DaisySeed::PrintLine output (the effect's stdout,
// shown in the Daisy IDE output channel), with v9's \r\n line ending;
// LOGGER_NONE prints nothing. Configure() exists only for LOGGER_UART, as in
// v9; the UART settings are accepted and ignored.

#include <cmath>
#include <cstdarg>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <type_traits>

#include "gpio.h"
#include "uart.h"

namespace daisy {

#define LOGGER_NEWLINE "\r\n"  // line ending, as v9
#define LOGGER_BUFFER 128      // v9's transmit buffer size (not used by the emulator)

#define PPCAT_NX(A, B) A##B
#define PPCAT(A, B) PPCAT_NX(A, B)
#define STRINGIZE_NX(A) #A
#define STRINGIZE(A) STRINGIZE_NX(A)

// Floating-point printf helpers, as v9 (e.g. FLT_FMT3 / FLT_VAR3(x)).
// clang-format off
#define FLT_FMT(_n) STRINGIZE(PPCAT(PPCAT(%c%d.%0, _n), d))
// clang-format on
#define FLT_VAR(_n, _x)                   \
    (_x < 0 ? '-' : ' '), (int)(abs(_x)), \
        (int)(((abs(_x)) - (int)(abs(_x))) * pow(10, (_n)))
#define FLT_FMT3 FLT_FMT(3)
#define FLT_VAR3(_x) FLT_VAR(3, _x)

enum LoggerDestination {
    LOGGER_NONE,
    LOGGER_INTERNAL,
    LOGGER_EXTERNAL,
    LOGGER_SEMIHOST,
    LOGGER_UART,
};

template <LoggerDestination dest>
class LoggerImpl {
public:
    static void Init() {}
};

template <>
class LoggerImpl<LOGGER_UART> {
public:
    struct Config {
        UartHandler::Config::Peripheral uart = UartHandler::Config::Peripheral::USART_1;
        Pin                             tx_pin;
        uint32_t                        baudrate = 115200;
    };

    static void Configure(const Config cfg) { config_ = cfg; }
    static void Init() {}

protected:
    static Config config_;
};

inline LoggerImpl<LOGGER_UART>::Config LoggerImpl<LOGGER_UART>::config_{};

namespace logger_detail {
// Defined in daisy_seed.cpp; shared with DaisySeed::PrintLine.
void vprint(const char* format, va_list va, bool newline);
}  // namespace logger_detail

template <LoggerDestination dest = LOGGER_INTERNAL>
class Logger {
public:
    Logger() {}

    __attribute__((format(printf, 1, 2))) static void Print(const char* format, ...) {
        va_list va;
        va_start(va, format);
        PrintV(format, va);
        va_end(va);
    }

    __attribute__((format(printf, 1, 2))) static void PrintLine(const char* format, ...) {
        va_list va;
        va_start(va, format);
        PrintLineV(format, va);
        va_end(va);
    }

    // wait_for_pc has no effect: there is no terminal to wait for.
    static void StartLog(bool wait_for_pc = false) {
        (void)wait_for_pc;
        LoggerImpl<dest>::Init();
        PrintLine("Daisy is online");
        PrintLine("===============");
    }

    static void PrintV(const char* format, va_list va) { logger_detail::vprint(format, va, false); }
    static void PrintLineV(const char* format, va_list va) { logger_detail::vprint(format, va, true); }

    template <LoggerDestination D = dest>
    static std::enable_if_t<D == LOGGER_UART> Configure(const LoggerImpl<LOGGER_UART>::Config cfg) {
        LoggerImpl<LOGGER_UART>::Configure(cfg);
    }
};

// Muted log, as v9.
template <>
class Logger<LOGGER_NONE> {
public:
    Logger() {}
    static void Print(const char*, ...) {}
    static void PrintLine(const char*, ...) {}
    static void StartLog(bool = false) {}
    static void PrintV(const char*, va_list) {}
    static void PrintLineV(const char*, va_list) {}
};

}  // namespace daisy
