// Logger API probe (FR-DEV-54). Uses every libDaisy v9 LoggerDestination,
// the static Print/PrintLine/PrintV/PrintLineV/StartLog API, the UART-only
// Configure() and the FLT_FMT/FLT_VAR helpers. It is compiled against the
// emulator shim (tests/shim-compile/run_compile_tests.sh) and built and
// linked against real libDaisy v9 (scripts/hardware-build-examples.sh), so a
// name or signature that differs between the two fails one of the builds.
// Never flashed.

#include <cstdarg>
#include "daisy_seed.h"

using namespace daisy;

DaisySeed hardware;

using UartLog = Logger<LOGGER_UART>;

static void LogLine(const char* format, ...)
{
    va_list va;
    va_start(va, format);
    UartLog::PrintLineV(format, va);
    va_end(va);
    va_start(va, format);
    Logger<LOGGER_SEMIHOST>::PrintV(format, va);
    va_end(va);
}

int main(void)
{
    hardware.Init();

    LoggerImpl<LOGGER_UART>::Config cfg;
    cfg.uart     = UartHandler::Config::Peripheral::USART_1;
    cfg.tx_pin   = seed::D13;
    cfg.baudrate = 115200;
    UartLog::Configure(cfg);
    UartLog::StartLog();
    UartLog::PrintLine("board up, gain " FLT_FMT3, FLT_VAR3(0.5f));

    Logger<LOGGER_INTERNAL>::StartLog(false);
    Logger<LOGGER_INTERNAL>::Print("internal %d", 1);
    Logger<LOGGER_EXTERNAL>::PrintLine("external %u", 2u);
    Logger<LOGGER_SEMIHOST>::PrintLine("semihost %s", "ok");
    Logger<LOGGER_NONE>::StartLog(true);
    Logger<LOGGER_NONE>::PrintLine("muted %d", 3);
    Logger<>::PrintLine("default destination");
    LogLine("value=%d", 42);

    for(;;) {}
}
