// FR-DEV-54: Logger<LoggerDestination> with v9's static API. Every
// destination except LOGGER_NONE prints to the same output as
// DaisySeed::PrintLine (stdout, \r\n line ending); LOGGER_NONE prints
// nothing; Configure() exists only for LOGGER_UART.

#include "daisy_seed.h"
#include "emulator_state.h"

#include <cstdarg>
#include <cstdio>
#include <string>
#include <type_traits>
#include <unistd.h>

namespace daisy_emu { EmulatorState g_state; }

using namespace daisy;

static int failures = 0;
#define CHECK(cond, msg) do { \
    if (!(cond)) { std::printf("  FAIL  %s\n", msg); ++failures; } \
    else         { std::printf("  PASS  %s\n", msg); } \
} while (0)

template <typename F>
static std::string capture_stdout(F fn) {
    fflush(stdout);
    int saved_fd = dup(STDOUT_FILENO);
    int pipefd[2];
    if (pipe(pipefd) != 0) return "<pipe failed>";
    dup2(pipefd[1], STDOUT_FILENO);
    close(pipefd[1]);
    fn();
    fflush(stdout);
    dup2(saved_fd, STDOUT_FILENO);
    close(saved_fd);
    char buf[4096];
    ssize_t n = read(pipefd[0], buf, sizeof(buf) - 1);
    close(pipefd[0]);
    if (n < 0) n = 0;
    return std::string(buf, static_cast<size_t>(n));
}

// Detects a callable static Configure(LoggerImpl<LOGGER_UART>::Config).
template <typename L, typename = void>
struct has_configure : std::false_type {};
template <typename L>
struct has_configure<L, decltype(L::Configure(std::declval<LoggerImpl<LOGGER_UART>::Config>()))>
    : std::true_type {};

template <LoggerDestination D>
static void print_line_v(const char* fmt, ...) {
    va_list va;
    va_start(va, fmt);
    Logger<D>::PrintLineV(fmt, va);
    va_end(va);
}
template <LoggerDestination D>
static void print_v(const char* fmt, ...) {
    va_list va;
    va_start(va, fmt);
    Logger<D>::PrintV(fmt, va);
    va_end(va);
}

template <LoggerDestination D>
static void check_printing_destination(const char* name) {
    std::printf("--- %s ---\n", name);
    std::string want_line = "value=42\r\n";
    CHECK(capture_stdout([] { Logger<D>::PrintLine("value=%d", 42); }) == want_line,
          "PrintLine formats and ends the line with \\r\\n");
    CHECK(capture_stdout([] { Logger<D>::Print("a=%s", "b"); }) == "a=b",
          "Print formats without a line ending");
    CHECK(capture_stdout([] { print_line_v<D>("x%d", 1); }) == "x1\r\n", "PrintLineV");
    CHECK(capture_stdout([] { print_v<D>("y%d", 2); }) == "y2", "PrintV");
    CHECK(capture_stdout([] { Logger<D>::StartLog(); }) == "Daisy is online\r\n===============\r\n",
          "StartLog() prints v9's start banner");
    CHECK(capture_stdout([] { Logger<D>::StartLog(true); }) == "Daisy is online\r\n===============\r\n",
          "StartLog(true) does not block waiting for a terminal");
    {
        Logger<D> instance;  // v9 has a public default constructor
        (void)instance;
    }
    CHECK(capture_stdout([] { DaisySeed hw; hw.PrintLine("value=%d", 42); })
              == capture_stdout([] { Logger<D>::PrintLine("value=%d", 42); }),
          "same output as DaisySeed::PrintLine");
}

int main() {
    std::printf("=== Logger unit tests (M105 / FR-DEV-54) ===\n\n");

    static_assert(LOGGER_NONE == 0 && LOGGER_INTERNAL == 1 && LOGGER_EXTERNAL == 2
                  && LOGGER_SEMIHOST == 3 && LOGGER_UART == 4,
                  "LoggerDestination values in v9 order");
    static_assert(std::is_same<Logger<>, Logger<LOGGER_INTERNAL>>::value,
                  "the default destination is LOGGER_INTERNAL");

    check_printing_destination<LOGGER_INTERNAL>("LOGGER_INTERNAL");
    check_printing_destination<LOGGER_EXTERNAL>("LOGGER_EXTERNAL");
    check_printing_destination<LOGGER_SEMIHOST>("LOGGER_SEMIHOST");
    check_printing_destination<LOGGER_UART>("LOGGER_UART");

    std::printf("--- LOGGER_NONE ---\n");
    CHECK(capture_stdout([] {
              Logger<LOGGER_NONE>::StartLog(true);
              Logger<LOGGER_NONE>::Print("a%d", 1);
              Logger<LOGGER_NONE>::PrintLine("b%d", 2);
              print_v<LOGGER_NONE>("c");
              print_line_v<LOGGER_NONE>("d");
          }).empty(),
          "LOGGER_NONE prints nothing");

    std::printf("--- Configure ---\n");
    CHECK(has_configure<Logger<LOGGER_UART>>::value, "Logger<LOGGER_UART>::Configure exists");
    CHECK(!has_configure<Logger<LOGGER_INTERNAL>>::value, "no Configure on LOGGER_INTERNAL");
    CHECK(!has_configure<Logger<LOGGER_EXTERNAL>>::value, "no Configure on LOGGER_EXTERNAL");
    CHECK(!has_configure<Logger<LOGGER_SEMIHOST>>::value, "no Configure on LOGGER_SEMIHOST");
    CHECK(!has_configure<Logger<LOGGER_NONE>>::value, "no Configure on LOGGER_NONE");
    {
        LoggerImpl<LOGGER_UART>::Config cfg;
        CHECK(cfg.baudrate == 115200, "UART Config defaults to 115200 baud");
        CHECK(!cfg.tx_pin.IsValid(), "UART Config tx_pin defaults to an invalid Pin");
        cfg.uart    = UartHandler::Config::Peripheral::USART_1;
        cfg.tx_pin  = seed::D13;  // a seed:: constant, as v9 code writes it
        cfg.tx_pin  = Pin(PORTB, 6);
        cfg.baudrate = 9600;
        Logger<LOGGER_UART>::Configure(cfg);
        CHECK(capture_stdout([] { Logger<LOGGER_UART>::PrintLine("after configure"); }) == "after configure\r\n",
              "after Configure() the UART logger prints to the PrintLine output");
    }

    std::printf("--- helper macros ---\n");
    {
        char buf[32];
        std::snprintf(buf, sizeof(buf), FLT_FMT3, FLT_VAR3(123.5f));
        CHECK(std::string(buf) == " 123.500", "FLT_FMT3 / FLT_VAR3 format a float like v9");
        CHECK(std::string(LOGGER_NEWLINE) == "\r\n" && LOGGER_BUFFER == 128, "LOGGER_NEWLINE / LOGGER_BUFFER");
    }

    std::printf("\nResult: %s\n", failures == 0 ? "all passed" : "FAILURES");
    return failures == 0 ? 0 : 1;
}
