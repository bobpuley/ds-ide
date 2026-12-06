// FR-HW-8: the libDaisy-style Makefile every example ships and every new
// project gets (and Add Makefile writes, FR-HW-9). Build for Hardware passes
// LIBDAISY_DIR / DAISYSP_DIR on the make command line (.ds-ide/libs, FR-HW-7),
// so the `?=` defaults only matter when the folder is built outside the IDE.
// USE_FATFS = 1 is always set: it costs no flash when the SD card is unused, so
// enabling the SD card never needs a Makefile edit.

export interface ProjectMakefileOptions {
  /** The make TARGET (see makeTargetName). */
  target: string;
  /** The effect source, relative to the project root, e.g. `tremolo_filter.cpp`. */
  source: string;
}

/** A valid make target for a project folder: characters outside [A-Za-z0-9_-] become `_`. */
export function makeTargetName(folderName: string): string {
  return folderName.replace(/[^A-Za-z0-9_-]/g, '_') || 'effect';
}

export function projectMakefile({ target, source }: ProjectMakefileOptions): string {
  const src = source.replace(/\\/g, '/');
  if (/\s/.test(src)) throw new Error(`The effect source path "${src}" contains a space, which make cannot take`);
  if (!src.endsWith('.cpp')) throw new Error(`The effect source "${src}" is not a .cpp file`);
  return [
    `TARGET = ${makeTargetName(target)}`,
    `CPP_SOURCES = ${src}`,
    '# Daisy IDE passes its own copies on the command line; outside the IDE these',
    '# defaults expect libDaisy and DaisySP next to the project\'s parent folder.',
    'LIBDAISY_DIR ?= ../../libDaisy',
    'DAISYSP_DIR ?= ../../DaisySP',
    'USE_FATFS = 1',
    'C_INCLUDES += -I$(DAISYSP_DIR)/Source',
    'LIBS += -ldaisysp',
    'LIBDIR += -L$(DAISYSP_DIR)/build',
    'SYSTEM_FILES_DIR = $(LIBDAISY_DIR)/core',
    'include $(SYSTEM_FILES_DIR)/Makefile',
    '',
  ].join('\n');
}

/** What a new project ignores: the IDE's build/link folder and the hardware build output. */
export const PROJECT_GITIGNORE = '.ds-ide/\nbuild/\n';
