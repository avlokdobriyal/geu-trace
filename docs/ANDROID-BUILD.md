# Android app build

The app is written with **Expo (the framework)** but ships as its **own APK**, not inside Expo Go.
Decided 2026-11-30. The same code base stays ready for iOS later.

## Fixed details
| | |
|---|---|
| App name | **GEU Trace** |
| Android package ID | **`com.geutrace.app`** (permanent: never change it once installed/published) |
| iOS bundle ID | **`com.geutrace.app`** (same; iOS is built later, needs macOS + Xcode or EAS cloud) |
| URL scheme | `geutrace://` |
| Version | `version` 1.0.0, `android.versionCode` 1 (raise versionCode for every APK you hand out) |
| Config | `apps/student/app.json` (Continuous Native Generation) |
| Plain HTTP | allowed (`expo-build-properties` → `usesCleartextTraffic: true`) because the Phase-I backend runs on the laptop over HTTP |

`apps/student/android/` is **generated** by `npx expo prebuild` and is gitignored. Never edit it
by hand; change `app.json` or a config plugin and run prebuild again (`--clean` to start fresh).

## Toolchain on the dev laptop (Fedora 44)
- Android SDK: `~/Android/Sdk` (build-tools 36, platform android-37, platform-tools)
- Java: Android Studio's bundled JBR, `~/Downloads/android-studio/jbr`
- `android/local.properties` contains `sdk.dir=/home/avlokdobriyal/Android/Sdk` (generated, gitignored)

```bash
export JAVA_HOME=~/Downloads/android-studio/jbr
export ANDROID_HOME=~/Android/Sdk
```

## Build a release APK (for the demo: JS bundled inside, no Metro needed)
```bash
cd apps/student
npx expo prebuild --platform android      # only after app.json / native dependency changes
cd android && NODE_ENV=production ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
adb install -r app/build/outputs/apk/release/app-release.apk
```
The release build is signed with the debug keystore (fine for a demo, not for the Play Store).
`-PreactNativeArchitectures=arm64-v8a` builds only for real modern phones (much faster, ~1/3 the size);
drop it to also build x86/x86_64 for emulators and 32-bit ARM.

## Backend address
The app calls `EXPO_PUBLIC_API_URL`, default `http://localhost:8000`, fixed **at build time**.
- Phone on USB: `adb reverse tcp:8000 tcp:8000` (do this after every reconnect / adb restart).
- Emulator: build with `EXPO_PUBLIC_API_URL=http://10.0.2.2:8000`.
- Same Wi-Fi: build with `EXPO_PUBLIC_API_URL=http://<laptop-ip>:8000` and open port 8000 in firewalld.

## Day-to-day development
`npx expo run:android` builds and installs a **debug** build of the same app that loads JS from
Metro (`npx expo start`, port 8081, `adb reverse tcp:8081 tcp:8081`) and reloads on save.

## iOS (later, same code base)
- Every feature is written for both platforms; native settings live in `app.json` for both.
- Plain HTTP to the laptop: iOS App Transport Security allows local-network addresses
  (`NSAllowsLocalNetworking`); a real deployment uses HTTPS instead.
- To verify on iOS before claiming it works: ERP login (Origin header and cookies through
  NSURLSession), PDF picking and upload, secure storage, and the CAPTCHA keyboard.
