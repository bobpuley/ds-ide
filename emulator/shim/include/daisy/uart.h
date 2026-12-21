#pragma once

namespace daisy {

// libDaisy v9 UartHandler (per/uart.h) — only the Config enums, which
// LoggerImpl<LOGGER_UART>::Config needs (FR-DEV-54). The emulator has no
// general-purpose UART: Logger<LOGGER_UART> prints to the PrintLine output.
class UartHandler {
public:
    struct Config {
        enum class Peripheral {
            USART_1, USART_2, USART_3, UART_4, UART_5, USART_6, UART_7, UART_8, LPUART_1,
        };
        enum class StopBits { BITS_0_5, BITS_1, BITS_1_5, BITS_2 };
        enum class Parity { NONE, EVEN, ODD };
        enum class Mode { RX, TX, TX_RX };
        enum class WordLength { BITS_7, BITS_8, BITS_9 };
    };
};

}  // namespace daisy
