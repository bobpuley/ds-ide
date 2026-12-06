#pragma once

// Host shim for libDaisy's dev/oled_ssd130x.h (FR-DEV-46, FR-DEV-49). As on
// hardware, daisy_seed.h declares OledDisplay (daisy/oled_display.h) but not
// the SSD130x driver types: effect code that declares an OLED includes this
// header, and code that forgets it fails here the same way it would for the
// board. The emulator does not simulate the SPI/I2C transport, so the drivers
// are empty tags; only their names must match.
#include "daisy/oled_display.h"

namespace daisy {

// Names as declared in libDaisy v8.1.0's dev/oled_ssd130x.h (FR-DEV-46).
struct SSD130x4WireSpi128x64Driver {};
struct SSD130xI2c128x64Driver {};

}  // namespace daisy
