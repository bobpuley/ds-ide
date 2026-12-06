// SD card's codegen strategy (FR-DEV-10) — unlike pot's N-instance shared
// array, a bus peripheral like this is enabled or not: at most one
// declaration and at most one Init call, never keyed by an id or pin the
// way every pin-attached device is. Mirrors the real libDaisy pattern of
// pairing an SdmmcHandler with a FatFSInterface that mounts the card; the
// emulator's fatfs_host shim (emulator/shim/src/fatfs_host.cpp) maps the
// mount onto a workspace-relative host directory instead of real hardware.
//
// FR-DEV-49: libDaisy v8.1.0 has no argument-less SdmmcHandler::Init or
// FatFSInterface::Init — the handler takes a Config (Defaults(): 4-bit bus,
// fast speed) and FatFS the media to mount.
import { makeSimplePeripheralCodegen } from './shared';

const SD_HANDLE_NAME = 'ds_ide_sd';
const SD_CFG_NAME = `${SD_HANDLE_NAME}_cfg`;
const FATFS_NAME = 'ds_ide_fatfs';

export const sdcardCodegen = makeSimplePeripheralCodegen({
  declLine: `  SdmmcHandler ${SD_HANDLE_NAME}; FatFSInterface ${FATFS_NAME};`,
  initLines: [
    `  SdmmcHandler::Config ${SD_CFG_NAME};`,
    `  ${SD_CFG_NAME}.Defaults();`,
    `  ${SD_HANDLE_NAME}.Init(${SD_CFG_NAME});`,
    `  ${FATFS_NAME}.Init(FatFSInterface::Config::MEDIA_SD);`,
  ],
});
