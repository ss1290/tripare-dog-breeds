# Performance report

The assessment targets cached startup under 3 seconds, sustained 60 FPS during list scrolling, and under 150 MB under normal use. Device measurements and profiler screenshots are recorded here only when captured. Development traces include tooling overhead and should be identified separately from release runs.

## Android export

| Item | Bytes |
| --- | ---: |
| Main Hermes bundle | 2,287,715 |
| Main Hermes bundle, gzip | 993,657 |
| Exported local assets | 6,299 |
| Export metadata | 1,368 |
| Normalized live catalog snapshot | 1,337,019 |

The live sync returned 283 breeds, nine groups, and metadata for 2,354 photos. Photo files are downloaded separately from the bundle.

## Android 14 emulator

The smoke test used Expo Go 54 on an API 34 Pixel 6 AVD with a 60 Hz display. The full catalog, themed list, group filter, search, traits, gallery paging, and cached breed details in airplane mode were verified.

| Measurement | Result |
| --- | ---: |
| Active frame submission cadence in a separate four-swipe run | 60.0 FPS across 118 intervals |
| Frames rendered during 12 list swipes | 234 |
| Janky frames in that run | 19 (8.12%) |
| Median / 95th-percentile frame time | 25 ms / 34 ms |
| Expo Go total PSS during scrolling | 255.0–259.9 MiB |

[Android rendering profiler](screenshots/07-scroll-frame-profiler.png) and [React Native FPS overlay](screenshots/08-scroll-fps-monitor.png) during the 283-breed list scroll. Memory is reported from Android PSS samples.

Frame cadence uses adjacent intended frame timestamps less than 66 ms apart to exclude pauses between gestures. Android's jank and frame-time measurements account for frame work independently. The PSS samples from `dumpsys meminfo` were 261,066, 266,123, 265,074, 262,359, and 264,439 KiB. They include the Expo Go host process. These samples describe the Expo Go development run.

## Standalone Android release

Built an x86_64 release APK (25,298,733 bytes) and ran it on a Pixel 6 Android 14 emulator at 60 Hz. After the first sync, the full catalog opened from disk on each offline process restart.

| Measurement | Result |
| --- | --- |
| Cached catalog and search visible in airplane mode, three launches | 0.81 s, 2.77 s, 0.75 s |
| Active frame submission cadence, scrolling | 58.0 FPS across 119 intervals |
| Frames in 14 list swipes | 351, including 44 janky frames (12.54%) |
| Median / 95th-percentile frame time | 29 ms / 48 ms |
| Peak process PSS during scrolling | 148,425 KiB (144.9 MiB / 152.0 MB) |

Cached startup was sampled by comparing successive emulator frames with the loaded offline list. The numbers include screenshot capture and matching time. The release run displayed the cached catalog within three seconds in all three trials. Sustained 60 FPS and the 150 MB decimal memory target were missed on this emulator.

[Release memory during scrolling](screenshots/09-release-memory.png) shows all 15 Android `dumpsys meminfo` samples. The frame figures come from `dumpsys gfxinfo`. iOS JavaScript export passed. iOS device or simulator performance was not measured on Windows.

## Reproduce

1. Run `npm run bundle` to export the Android bundle. Measure the output in `dist/_expo/static/js/android/`. Exported Hermes bytecode, compressed transfer size, and APK size are separate measurements.
2. Download the catalog, enable airplane mode, and cold-launch a release build. Measure from launch to the first usable search or scroll.
3. Capture Android Studio Memory Profiler while scrolling the unfiltered list and opening a gallery. Record the device, OS, renderer, catalog count, and peak memory.
4. Capture frame timings with Android System Trace or `adb shell dumpsys gfxinfo` after resetting the counters. Include list flings, filters, and gallery swipes. Repeat on the intended iOS device with Instruments.
