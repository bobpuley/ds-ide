TARGET = midi-synth-oled-i2c
CPP_SOURCES = midi_synth_oled_i2c.cpp
# Daisy IDE passes its own copies on the command line; outside the IDE these
# defaults expect libDaisy and DaisySP next to the project's parent folder.
LIBDAISY_DIR ?= ../../libDaisy
DAISYSP_DIR ?= ../../DaisySP
USE_FATFS = 1
C_INCLUDES += -I$(DAISYSP_DIR)/Source
LIBS += -ldaisysp
LIBDIR += -L$(DAISYSP_DIR)/build
SYSTEM_FILES_DIR = $(LIBDAISY_DIR)/core
include $(SYSTEM_FILES_DIR)/Makefile
