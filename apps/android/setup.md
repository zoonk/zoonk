# Android setup and commands

Setting up the toolchain, the commands, the local API, and the details behind [AGENTS.md](AGENTS.md)'s rules.

## Setup

1. Run `pnpm install` from the repository root.
2. Open this directory in Android Studio. Choose a [compatible IDE](https://developer.android.com/studio/releases#android_gradle_plugin_and_android_studio_compatibility) for the AGP version in the [version catalog](gradle/libs.versions.toml).
3. Install `platform-tools`, `platforms;android-37.2`, `build-tools;37.0.0` and Android Emulator with the SDK Manager. Set `JAVA_HOME` to a JDK matching the [Gradle JVM configuration](gradle/gradle-daemon-jvm.properties).
4. Create phone and tablet AVDs in Device Manager. Use a Google Play image with TalkBack available for accessibility testing. Optionally create a lightweight AOSP ATD AVD (`sdkmanager "system-images;android-37.0;aosp_atd;arm64-v8a"` and `avdmanager create avd -n Zoonk_ATD_37 -k "system-images;android-37.0;aosp_atd;arm64-v8a" -d pixel_7`) — `make -C apps/android ui-test` prefers installed ATD AVDs automatically for lower CPU and RAM use without locking your interactive phone AVD. To run the oldest Android the app supports, create an AVD for `MIN_SDK` the same way (`system-images;android-26;google_apis;arm64-v8a`, named `Zoonk_Oldest_26`) and pass its name to the launcher. On Apple Silicon, the launcher scripts also tune installed AVD `config.ini` files to `hw.gpu.enabled=yes`, `hw.gpu.mode=host`, and `hw.cpu.ncore<=2` (set `ZOONK_EMULATOR_TUNE_AVDS=0` to opt out).

The launcher detects the standard SDK location; set `ANDROID_HOME` for a custom installation. Use the committed Gradle wrapper rather than a separately installed Gradle.

After the first Debug build creates your debug keystore, run `pnpm db:setup` to register its signing fingerprint with the local API and web app. This enables Android restore keys and App Links. Worktree setup also registers it when the keystore already exists.

## Commands

Run from the repository root:

| Command                        | Purpose                                                                                       |
| ------------------------------ | --------------------------------------------------------------------------------------------- |
| `pnpm android:phone`           | Build, install, and launch on a phone emulator.                                               |
| `pnpm android:tablet`          | Build, install, and launch on a tablet emulator.                                              |
| `pnpm android:build`           | Build the Release APK.                                                                        |
| `pnpm android:check`           | Run translation checks, tests, and formatting.                                                |
| `make -C apps/android lint`    | Check formatting, Android Lint, and the custom lint rules' tests.                             |
| `make -C apps/android test`    | Run JVM unit tests.                                                                           |
| `make -C apps/android format`  | Format Kotlin and Gradle files.                                                               |
| `make -C apps/android ui-test` | Build APKs and run instrumented tests on an isolated headless emulator (or `ANDROID_SERIAL`). |

The launcher builds before booting and prefers an unclaimed running compatible emulator (pass `-- --headless` for a `-read-only` headless agent instance that can coexist with `make ui-test`). Pass an exact Device Manager name to select another AVD:

```sh
pnpm android:phone -- Medium_Phone
pnpm android:phone -- --headless Medium_Phone
pnpm android:tablet -- Pixel_Tablet
```

Gradle's `installDebug` installs on every connected device, other agents' emulators included: build with `assembleDebug` and install with `adb -s <serial> install -r`, or use the launcher.

Use Android Studio for Compose previews. APKs are under `app/build/`, and each module's test reports are under its own `build/`.

The Makefile shortcuts require GNU Make and a POSIX shell. On native Windows, use `.\gradlew.bat` from this directory with the tasks listed in the [Makefile](Makefile), for example `.\gradlew.bat :app:assembleRelease`.

## Emulators and builds

Several agents share one machine (Play Store AVDs use ~4.5 GB host RAM; `Zoonk_ATD_37` uses ~2 GB less). The emulator's hang detector kills one that stops responding; before blaming load, search its crash report (on macOS, `~/Library/Logs/DiagnosticReports/qemu-system-*.ips`) for `netsim::packet::GetChannel`. A thread waiting there couldn't reach the emulator's network helper, usually because macOS cleaned the temp folder that says where it is: start the emulator with the launcher, which keeps its own folder.

- Use existing AVDs (`emulator -list-avds`); don't create AVDs per task. `pnpm android:phone` and `pnpm android:tablet` build before booting, tune Apple Silicon AVD `config.ini` files to Metal host GPU and `<=2` cores (`ZOONK_EMULATOR_GPU` / `ZOONK_EMULATOR_TUNE_AVDS=0` override), and pass `-- --headless` for `-read-only` agent boots (then attach the device tool to that serial). Shut yours down when done; the sweep reclaims orphaned `zoonk-test-*` emulators and idle ones unused for 2 hours.
- Never sign an account into or set a screen lock on any AVD but `Play_Billing`: a PIN keeps every app but Android's own from starting, and the launch scripts stop on it. Play Billing checks that need the owner's license-tester Google account boot `Play_Billing` by name; its PIN is `1111` because the account's Workspace requires a screen lock.
- Boot windowed only for TalkBack gestures; on macOS, run `pnpm dev:close-device-crash-alerts` before ending that task. If an emulator exits without `~/.cache/zoonk/sweep.log` listing it, run `pnpm dev:queue` before rebooting.
- `make -C apps/android ui-test` builds APKs first, then runs `:app:connectedDebugAndroidTest` on a disposable `-read-only` headless emulator isolated via `ANDROID_SERIAL` (preferring an installed ATD AVD, or your pre-set `ANDROID_SERIAL`).
- Run at most 2 emulators and at most 2 Gradle builds at once; local builds cap `--max-workers=4` and 2 Robolectric JVMs. Never run `./gradlew --stop`.

## Local API

`pnpm dev main api` (or `pnpm start main api` for a production build) starts only main, the API and the mailbox, and writes the API URL it serves for this checkout to `local-development.properties` (ignored by Git); the next Debug build calls it. Without that file, Debug builds call `http://localhost:4000` (`pnpm dev:direct main api`). On the emulator, `localhost` names resolve to the Mac at `10.0.2.2` and keep their name, so the local proxy still routes them. Android 17 counts the Mac as the local network, so Debug builds ask for `ACCESS_LOCAL_NETWORK`: `pnpm android:phone` and `pnpm android:tablet` grant it on install; after installing another way, run `adb shell pm grant com.zoonk.debug android.permission.ACCESS_LOCAL_NETWORK`. Release builds call `https://api.zoonk.com`.

To try the web app on a physical device, open the [Vercel preview](../../.github/DEPLOYMENTS.md#preview-behavior) in its browser.

To sign a Debug build in as a persona, get a session token from the local API with the persona's email (`pnpm dev:persona <name>` prints it) and hand it to the app:

```sh
API=$(sed -n 's/^apiBaseUrl=//p' apps/android/local-development.properties)
curl -s "$API/v1/email-sign-in-codes" -H 'Content-Type: application/json' -d '{"email":"<email>"}'
# The code is in the htmlBody of the newest message to that address: curl -s <mailbox URL>/api/emails
curl -s "$API/v1/sessions/email-code" -H 'Content-Type: application/json' -d '{"email":"<email>","code":"<code>"}'
adb shell am broadcast -a com.zoonk.debug.SIGN_IN -n com.zoonk.debug/com.zoonk.android.app.DebugSignInReceiver --es token <token>
```

The broadcast replaces any account already signed in, works only after the app has run once, and logs why it failed under the `ZoonkSession` tag (`adb logcat -s ZoonkSession`). `pm clear` also revokes `ACCESS_LOCAL_NETWORK` and drops the app's language, so grant the permission again, set the language with `cmd locale set-app-locales`, and open the app before broadcasting.

To open a page, send main's URL to `MainActivity` by name; a running app takes it in place, so don't force-stop the app first:

```sh
adb shell am start -a android.intent.action.VIEW -d 'https://www.zoonk.com/<path>' -n com.zoonk.debug/com.zoonk.android.MainActivity
```

Without `-n`, a path outside the app's link filter opens the browser, and launching `com.zoonk.debug` without its activity finds two launcher activities (LeakCanary adds one) and can leave the home screen up.

With agent-device, the same launch is `open com.zoonk.debug --activity com.zoonk.debug/com.zoonk.android.MainActivity "--launch-args=-a" "--launch-args=android.intent.action.VIEW" "--launch-args=-d" "--launch-args=https://www.zoonk.com/<path>"`, without `--relaunch`: the activity as package/full class, and each launch argument in the `=` form.

## Structure

[`app/`](app) is the shell: the activity, the application, navigation between features and error reporting. Product code lives in feature modules, organized by `feature/<feature>/` packages. [`core/designsystem/`](core/designsystem) holds the theme and the shared `ui/` pieces; [`core/ui/`](core/ui) the learning pieces several features show; [`core/lesson/`](core/lesson) the lesson player, the activities, the step engine and everything that draws a lesson step; [`core/tutor/`](core/tutor) the tutor's conversation, offers and ask button; [`feature/account/`](feature/account) sign-in, account, settings, statistics and Plus; [`feature/brands/`](feature/brands) brands, a brand's page, what a learner asks a company and its jobs; [`feature/catalog/`](feature/catalog) the catalog and search; [`feature/conversation/`](feature/conversation) live calls and speaking practice; [`feature/exam/`](feature/exam) exams, mocks and essays; [`feature/onboarding/`](feature/onboarding) starting a goal or a course, the goal switcher, the setup and the Focus test; [`feature/plan/`](feature/plan) the plan, goal content, language units and mind maps; [`feature/player/`](feature/player) a learner's lesson around the shared player (its stop, its end, the buddy), explanations and pronunciation reviews; [`feature/practice/`](feature/practice) practice, checkpoints, challenges, test-outs, patterns and mistakes; [`feature/today/`](feature/today) Today, the session screen, buddy and recap; [`core/runtime/`](core/runtime) what any app of ours runs on: the read cache, sealed files, drafts, API errors, private pictures, speech and a lesson's own models; [`core/question/`](core/question) what a question or a lesson step is answered and drawn with; [`core/data/`](core/data) holds the container, the learner's session, every store and the models they return; [`core/navigation/`](core/navigation) the routes and the navigator; [`core/resources/`](core/resources) every string, translation, drawable, font and asset. [`api/`](api) generates the Kotlin client from `api/openapi.json` on build. `lint-checks/` is build-time tooling, not part of the APK.

### Zoonk School

[`schools/`](schools) is the schools' own app, `com.zoonk.schools`: [`schools/app/`](schools/app) is its shell, [`schools/core/`](schools/core) who is signed in on the phone, its stores and the pieces its screens share, [`schools/enter/`](schools/enter) the ways in, [`schools/today/`](schools/today) each person's Today, [`schools/attendance/`](schools/attendance) and [`schools/classes/`](schools/classes) a teacher’s classes, [`schools/room/`](schools/room) asking a whole class, [`schools/tests/`](schools/tests) a pile of paper tests, [`schools/writing/`](schools/writing) writing to families and meeting them, [`schools/paper/`](schools/paper) the reader of paper cards and answer sheets, which is [`packages/paper-scan`](../../packages/paper-scan/README.md) line by line and tested on its pictures, [`schools/api/`](schools/api) its generated client and [`schools/resources/`](schools/resources) its strings and pictures. A module of screens applies `zoonk.android.screens`.

- **A phone changes hands.** `SchoolSessions` is the only writer of who is signed in. A child's session ends every other one on the device, a school that ends a session closes the app at the next return to it, and `onLeft` clears each part that holds something of a person's: a new one joins it there. A person's screens are keyed by their session (`OnlyFor`).
- **The server decides who may.** A screen shows what `whoAmI` and each read answer, and never works out a permission.
- **Every request goes through `SchoolsClients.ask`**, which asks for the second step when one needs it and sends the request again.
- Nothing builds or sends it to a store yet: `apps-build.yml` and `apps-submit.yml` name `:app` alone.

Each module adds a compile, a lint run and a test JVM of its own, so a few small shared pieces go in `core/ui/` rather than in a new module.

## Design system

The theme (`ui/theme`), shared pieces (`ui/components`), formatters (`ui/format`), all in `:core:designsystem`, icons and the debug gallery follow the [design-system reference](../../.agents/skills/android-material-guidelines/references/design-system.md): what each Zoonk meaning maps to, how to regenerate the palette from `globals.css` (`pnpm palette`), add a Material Symbol (`pnpm --filter android symbol <name>`) and capture the gallery's review screenshots.

`pnpm palette` from the repository root regenerates both apps from `globals.css`, since they read the same values: here `ZoonkPalette.kt`, `ZoonkRadius.kt` and the window-color resources. This app's writer is `scripts/generate-palette.mts` (`pnpm --filter android palette` runs it alone); it shares the parser and color and radius math in [`scripts/theme/`](../../scripts/theme) with Apple. Run `pnpm test:deploy scripts/theme/` from the repository root to check generation drift and text contrast.

## Localization

Where copy goes is in [AGENTS.md](AGENTS.md#localization-contract); Android resources are explicit, never extracted from Kotlin.

Translations live with every other app's, in gettext catalogs; the [translation rules](../../.agents/guides/translations.md) say how to add and fix one. `:core:resources` generates `values-<code>/` from them as it builds (`packages/i18n/src/native/generate.ts`, run with Node, so a fresh checkout needs `pnpm install` before Gradle). To read the generated files, run `./gradlew :core:resources:generateDebugTranslations` and look in the module's `build/generated/res`. Supported locales live in [locale.ts](../../packages/utils/src/locale.ts), and the [Compose lint rule](lint-checks/src/main/kotlin/com/zoonk/lint/HardcodedComposeTextDetector.kt) defines the hardcoded-text check. Custom composables should use the text parameter names recognized by that rule; dynamic/API text still needs human review.

## Releasing to Play

[apps-build.yml](../../.github/workflows/apps-build.yml) builds a release's bundle and puts it in Play's internal testing, and [zoonk-app-release](../../.agents/skills/zoonk-app-release/SKILL.md) sends one to everyone. It runs `make release` with the release's version and build number (`VERSION=2.14.0 BUILD=2014000`) and Play's upload key. Play re-signs the app with its own key, whose SHA-256 main's `assetlinks.json` and the API's restore keys read from `ANDROID_RELEASE_CERT_FINGERPRINTS`.

The bundle carries the native libraries' debug symbols for Play's crash and ANR reports, which AGP extracts with the NDK. The workflow installs the NDK version AGP expects (the build's `--info` log names it as `android.ndkVersion`), so an AGP update that changes it changes `NDK` there; without it the bundle builds without symbols and Play warns about it.

## Builds that are too old

A release build names itself on every API request (`Zoonk-Client: android/2.14.0`), and an answer with `Zoonk-Update: required` says it's no longer supported. [`AppUpdates`](core/runtime/src/main/kotlin/com/zoonk/android/feature/update/AppUpdates.kt) keeps the latest answer and whether Play has a newer build for the device, and [`UpdateGate`](app/src/main/kotlin/com/zoonk/android/app/UpdateGate.kt) shows the update screen the next time the app opens or comes back with nothing open or unsaved. A new sheet, dialog, menu or field from the design system already counts as open; anything else that holds unsent work calls `HoldsWork`.

A page, lesson screen or practice this build can't show offers the same update with [`UpdateButton`](core/designsystem/src/main/kotlin/com/zoonk/android/ui/components/UpdateButton.kt), which asks Play as the screen appears and shows nothing until there is one.

To see the screen, run a Debug build against an API that answers with the header, and keep Play's answer for it (Play has none for `com.zoonk.debug`):

```sh
adb shell "run-as com.zoonk.debug sh -c 'mkdir -p shared_prefs && cat > shared_prefs/update.xml'" <<'XML'
<map><string name="requiredFor">0.1.0-debug</string><string name="availableFor">0.1.0-debug</string></map>
XML
```

## Values this build doesn't know

Every enum and union in an answer decodes a value newer than the build to a fallback, and each screen decides what to do with it: an unknown row is skipped, an unknown detail is left out, and only content that can't be shown says this version can't show it. A store reads what its page can't go on without, such as a run's questions, in its resource's `needs`, never the page: a value that doesn't read there fails the load as `ApiError.UpdateNeeded`, and `LoadFailedMessage` then says so on its own, from the reads its page collects with `collectShown()`. [`unknown-values.json`](unknown-values.json) lists the fields (`Schema.field`, nested fields by their path without `[]`) and unions whose new values are proven that way: a test feeds each one with `unknownValue("Schema.field")` and checks what the screen gets. Where any value shows alike, the test compares its words with `knownValue("Schema.field")`'s through `ShownWords`. The API's contract check stops asking about those for builds that have the list. Every other one is in [`unknown-values-asked.json`](unknown-values-asked.json) under the reason the check keeps asking, such as a value that decides a grade. A new enum in the contract fails `pnpm --filter android test` until it's in one of them.

## Startup profiles

Release builds ship a baseline profile and a startup profile, recorded from a launch to a visitor's Today by [`StartupProfileGenerator`](baselineprofile/src/main/kotlin/com/zoonk/android/baselineprofile/StartupProfileGenerator.kt) and committed under `app/src/release/generated/baselineProfiles/`. Play compiles the profile's code ahead of time at install, and R8 puts the classes a launch loads in the first dex, so a low-end phone doesn't draw its first screens in the interpreter. Code the profile doesn't name runs in the interpreter until Android compiles it in the background.

Regenerate them after a change to what a launch runs (the application, the container, the shell or Today) and with each Compose or AGP update. Boot one emulator or connect one phone (API 33+, or rooted), then run this from `apps/android`, with the serial so Gradle installs nowhere else:

```sh
ANDROID_SERIAL=<serial> ./gradlew :app:generateBaselineProfile
```

It builds `nonMinifiedRelease`, a debug-signed copy of the release build that calls `https://api.zoonk.com` as a visitor, and reads nothing a learner wrote. An emulator counts as Play's test robots, so the run sends nothing to Sentry or PostHog.

## Crash reports

Release builds send crashes, hangs and errors to the `zoonk-android` project in Sentry. A hang is the main thread stuck for 750 ms or more, the same bar as iOS; Sentry reports one the app recovers from only on Android 11 and later, and below that only a full ANR. Debug builds and tests don't report.

The store build uploads the bundle's R8 mapping, so crash reports show our code instead of obfuscated names. Other builds, `pnpm android:build` included, upload nothing.

## Usage analytics

Release builds send usage analytics to the Zoonk project in PostHog, named by `posthogProjectToken` and `posthogHost` in [gradle.properties](gradle.properties), and only while the learner shares usage data. Debug builds and tests never start PostHog. To see what a release build sends, build it with `-PposthogHost=<your listener's URL>` so nothing reaches the real project.

## Verification

The [Android workflow](../../.github/workflows/android.yml) checks formatting, runs the tests and runs Android Lint, and runs the Release build after a merge or when started by hand; [shared code quality](../../.github/workflows/code-quality.yml) checks translations and TypeScript tooling. Each Android job builds on top of the build `main` saved last, so it reruns only what a change reaches; `gh workflow run android.yml --ref <branch> -f clean=true` builds from scratch, and on `main` that run replaces the saved builds.

For UI changes, inspect phone and tablet layouts, resizing, large text, and TalkBack. Instrumented tests don't replace manual accessibility testing; relaunch the app afterward if instrumentation removed the Debug APK.

During TalkBack testing, use the emulator window for gestures and verify actual focus and speech output. `adb input` gestures may bypass TalkBack, while UI Automator and instrumentation can suppress accessibility services. Record the device/version and observed results, then restore changed settings. See Android's [accessibility testing guide](https://developer.android.com/guide/topics/ui/accessibility/testing).
