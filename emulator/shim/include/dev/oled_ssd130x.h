#pragma once

// Host shim for libDaisy's dev/oled_ssd130x.h (FR-DEV-46). On hardware the
// SSD130x driver types live in this header, which daisy_seed.h does not
// include, so effect code that declares an OLED includes it explicitly; this
// file lets the same source compile in the emulator. The driver tags and
// OledDisplay are declared in daisy/oled_display.h.
#include "daisy/oled_display.h"
