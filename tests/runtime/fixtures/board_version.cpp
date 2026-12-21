// M105 test fixture (FR-DEV-53/54): prints CheckBoardVersion() through
// DaisySeed::PrintLine and Logger<LOGGER_UART>, then idles.
#include "daisy_seed.h"

using namespace daisy;

DaisySeed hw;

int main(void)
{
    hw.Init();
    hw.PrintLine("BOARD=%d", static_cast<int>(hw.CheckBoardVersion()));
    LoggerImpl<LOGGER_UART>::Config cfg;
    cfg.tx_pin = seed::D13;
    Logger<LOGGER_UART>::Configure(cfg);
    Logger<LOGGER_UART>::PrintLine("UART_BOARD=%d", static_cast<int>(hw.CheckBoardVersion()));
    Logger<LOGGER_NONE>::PrintLine("MUTED");
    while (1) { System::Delay(10); }
}
