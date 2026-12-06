import { describe, it, expect } from 'vitest';
import { makeTargetName, projectMakefile } from '../../../hardware/project-makefile';

// FR-HW-8: the one libDaisy-style Makefile used by the wizard, by Add Makefile
// (FR-HW-9) and committed in every example.

describe('projectMakefile()', () => {
  it('is the libDaisy-style Makefile from the architecture, with overridable library paths', () => {
    expect(projectMakefile({ target: 'tremolo_filter', source: 'tremolo_filter.cpp' })).toBe(
      'TARGET = tremolo_filter\n' +
      'CPP_SOURCES = tremolo_filter.cpp\n' +
      '# Daisy IDE passes its own copies on the command line; outside the IDE these\n' +
      '# defaults expect libDaisy and DaisySP next to the project\'s parent folder.\n' +
      'LIBDAISY_DIR ?= ../../libDaisy\n' +
      'DAISYSP_DIR ?= ../../DaisySP\n' +
      'USE_FATFS = 1\n' +
      'C_INCLUDES += -I$(DAISYSP_DIR)/Source\n' +
      'LIBS += -ldaisysp\n' +
      'LIBDIR += -L$(DAISYSP_DIR)/build\n' +
      'SYSTEM_FILES_DIR = $(LIBDAISY_DIR)/core\n' +
      'include $(SYSTEM_FILES_DIR)/Makefile\n',
    );
  });

  it('names a source in a subfolder with forward slashes', () => {
    expect(projectMakefile({ target: 'x', source: 'src\\fx.cpp' })).toContain('CPP_SOURCES = src/fx.cpp\n');
  });

  it('refuses a source make cannot take (spaces) or that is not a .cpp', () => {
    expect(() => projectMakefile({ target: 'x', source: 'my fx.cpp' })).toThrow(/space/);
    expect(() => projectMakefile({ target: 'x', source: 'fx.c' })).toThrow(/\.cpp/);
  });
});

describe('makeTargetName()', () => {
  it.each([
    ['tremolo-filter', 'tremolo-filter'],
    ['My Effect', 'My_Effect'],
    ['fx (copy) 2', 'fx__copy__2'],
    ['über.fx', '_ber_fx'],
    ['', 'effect'],
  ])('%j -> %j', (folder, target) => {
    expect(makeTargetName(folder)).toBe(target);
  });
});
