// Unit test for the FatFS host shim (M45, FR-DEV-10).
//
// Exercises f_mount/f_open/f_read/f_write/f_lseek/f_close against a real,
// disposable host directory (the test runner cds into a temp dir first, so
// "sdcard/" lands there, never in the repo). No IPC, no EmulatorState — this
// shim has no runtime controlValue traffic at all, unlike every other
// wired-control shim. Plain asserts; exit 0 on success.

#include "daisy/fatfs_host.h"

#include <sys/stat.h>

#include <cstdio>
#include <cstring>
#include <type_traits>
#include <utility>

// FR-DEV-49: the SD card wrappers accept exactly libDaisy v8.1.0's calls —
// SdmmcHandler::Init(const Config&) and FatFSInterface::Init(const Config&) /
// Init(uint8_t media), with no argument-less overloads.
template <typename T, typename = void>
struct has_noarg_init : std::false_type {};
template <typename T>
struct has_noarg_init<T, std::void_t<decltype(std::declval<T&>().Init())>> : std::true_type {};
static_assert(!has_noarg_init<daisy::SdmmcHandler>::value, "SdmmcHandler::Init() needs a Config, as in libDaisy");
static_assert(!has_noarg_init<daisy::FatFSInterface>::value, "FatFSInterface::Init() needs a media, as in libDaisy");
static_assert(std::is_same<decltype(std::declval<daisy::SdmmcHandler&>().Init(
                  std::declval<const daisy::SdmmcHandler::Config&>())), daisy::SdmmcHandler::Result>::value,
              "SdmmcHandler::Init returns Result");
static_assert(std::is_same<decltype(std::declval<daisy::FatFSInterface&>().Init(
                  std::declval<uint8_t>())), daisy::FatFSInterface::Result>::value,
              "FatFSInterface::Init(media) returns Result");
static_assert(daisy::FatFSInterface::Config::MEDIA_SD == 0x01, "MEDIA_SD");

static int failures = 0;
#define CHECK(cond, msg) do { \
    if (!(cond)) { std::printf("  FAIL  %s\n", msg); ++failures; } \
    else         { std::printf("  PASS  %s\n", msg); } \
} while (0)

using namespace daisy;

static bool dir_exists(const char* path) {
    struct stat st{};
    return ::stat(path, &st) == 0 && S_ISDIR(st.st_mode);
}

static void test_mount_creates_directory() {
    FATFS fs{};
    const FRESULT r = f_mount(&fs, "/", 1);
    CHECK(r == FR_OK, "f_mount returns FR_OK");
    CHECK(fs.mounted, "FATFS.mounted is set");
    CHECK(dir_exists(sdcard_root()), "sdcard_root() directory now exists");
}

static void test_write_read_round_trip() {
    FATFS fs{};
    f_mount(&fs, "/", 1);

    FIL fw{};
    CHECK(f_open(&fw, "notes.txt", FA_WRITE | FA_CREATE_ALWAYS) == FR_OK, "opens for write+create");
    const char* msg = "hello daisy";
    unsigned int bw = 0;
    CHECK(f_write(&fw, msg, static_cast<unsigned int>(std::strlen(msg)), &bw) == FR_OK, "f_write succeeds");
    CHECK(bw == std::strlen(msg), "f_write reports full byte count");
    CHECK(f_close(&fw) == FR_OK, "f_close succeeds");

    FIL fr{};
    CHECK(f_open(&fr, "notes.txt", FA_READ) == FR_OK, "reopens for read");
    char buf[64] = {};
    unsigned int br = 0;
    CHECK(f_read(&fr, buf, sizeof(buf) - 1, &br) == FR_OK, "f_read succeeds");
    CHECK(br == std::strlen(msg), "f_read reports full byte count");
    CHECK(std::strncmp(buf, msg, br) == 0, "read-back content matches what was written");
    f_close(&fr);
}

static void test_seek() {
    FATFS fs{};
    f_mount(&fs, "/", 1);

    FIL fw{};
    f_open(&fw, "seekme.txt", FA_WRITE | FA_CREATE_ALWAYS);
    const char* msg = "0123456789";
    unsigned int bw = 0;
    f_write(&fw, msg, static_cast<unsigned int>(std::strlen(msg)), &bw);
    f_close(&fw);

    FIL fr{};
    f_open(&fr, "seekme.txt", FA_READ);
    CHECK(f_lseek(&fr, 5) == FR_OK, "f_lseek to offset 5 succeeds");
    char buf[8] = {};
    unsigned int br = 0;
    f_read(&fr, buf, 4, &br);
    CHECK(br == 4, "reads 4 bytes after seek");
    CHECK(std::strncmp(buf, "5678", 4) == 0, "seek lands at the expected offset");
    f_close(&fr);
}

static void test_sync_makes_data_visible_while_open() {
    FATFS fs{};
    f_mount(&fs, "/", 1);
    FIL fw{};
    f_open(&fw, "synced.txt", FA_WRITE | FA_CREATE_ALWAYS);
    const char msg[] = "line one\n";
    unsigned bw = 0;
    f_write(&fw, msg, sizeof(msg) - 1, &bw);
    CHECK(f_sync(&fw) == FR_OK, "f_sync succeeds on an open file");

    // The writer is still open: a second handle must already see the bytes.
    FIL fr{};
    f_open(&fr, "synced.txt", FA_READ);
    char buf[32] = {};
    unsigned br = 0;
    f_read(&fr, buf, sizeof(buf) - 1, &br);
    CHECK(br == sizeof(msg) - 1 && std::strcmp(buf, msg) == 0, "synced bytes are readable before f_close");
    f_close(&fr);
    f_close(&fw);

    FIL bad{};
    CHECK(f_sync(&bad) == FR_INVALID_PARAMETER, "f_sync on an unopened file is rejected");
}

static void test_missing_file_error() {
    FATFS fs{};
    f_mount(&fs, "/", 1);

    FIL fr{};
    CHECK(f_open(&fr, "does-not-exist.txt", FA_READ) == FR_NO_FILE, "opening a missing file for read returns FR_NO_FILE");
}

static void test_path_escape_rejected() {
    FATFS fs{};
    f_mount(&fs, "/", 1);

    FIL fw{};
    const FRESULT r = f_open(&fw, "../escaped.txt", FA_WRITE | FA_CREATE_ALWAYS);
    CHECK(r == FR_INVALID_NAME, "a path with a \"..\" segment is refused with FR_INVALID_NAME");
    CHECK(!dir_exists("../escaped.txt"), "no file was created outside the card root");
}

// FR-DEV-49: the setup the extension generates mounts the card.
static void test_generated_setup_mounts() {
    SdmmcHandler sd;
    FatFSInterface fatfs;
    SdmmcHandler::Config sd_cfg;
    sd_cfg.Defaults();
    CHECK(sd_cfg.speed == SdmmcHandler::Speed::FAST, "Defaults(): FAST, as in libDaisy");
    CHECK(sd_cfg.width == SdmmcHandler::BusWidth::BITS_4, "Defaults(): 4-bit bus, as in libDaisy");
    CHECK(sd.Init(sd_cfg) == SdmmcHandler::Result::OK, "SdmmcHandler::Init(cfg) is OK");
    CHECK(fatfs.Init(FatFSInterface::Config::MEDIA_SD) == FatFSInterface::OK, "FatFSInterface::Init(MEDIA_SD) is OK");
    CHECK(fatfs.GetSDFileSystem().mounted, "the SD file system is mounted");

    FatFSInterface by_cfg;
    FatFSInterface::Config cfg{};
    cfg.media = FatFSInterface::Config::MEDIA_SD;
    CHECK(by_cfg.Init(cfg) == FatFSInterface::OK, "FatFSInterface::Init(Config) is OK");

    FatFSInterface none;
    CHECK(none.Init(uint8_t{0}) == FatFSInterface::ERR_NO_MEDIA_SELECTED, "no media selected is reported");
    FatFSInterface usb;
    CHECK(usb.Init(FatFSInterface::Config::MEDIA_USB) == FatFSInterface::ERR_GENERIC, "USB media is not emulated");
}

int main() {
    std::printf("=== FatFS host shim unit tests (M45, FR-DEV-10, FR-DEV-49) ===\n");
    test_generated_setup_mounts();
    test_mount_creates_directory();
    test_write_read_round_trip();
    test_seek();
    test_sync_makes_data_visible_while_open();
    test_missing_file_error();
    test_path_escape_rejected();
    std::printf("\nResult: %s\n", failures == 0 ? "all passed" : "FAILURES");
    return failures == 0 ? 0 : 1;
}
