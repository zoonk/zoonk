# Apple setup and commands

The toolchain, the commands, the API client, StoreKit testing, local sign-in, localization, crash reports and analytics, behind [AGENTS.md](AGENTS.md)'s rules.

## Requirements

- macOS with Xcode 27 or newer
- Xcode command-line tools selected with `xcode-select`
- The oldest iOS the app supports, as a simulator, for the full iPhone unit suite: `make -C apps/apple oldest-ios`

## Commands

Build and run the Debug app from the repository root:

| Command                        | Purpose                                                                 |
| ------------------------------ | ----------------------------------------------------------------------- |
| `pnpm iphone`                  | Build, install, and launch the app on an iPhone simulator.              |
| `pnpm ipad`                    | Build, install, and launch the app on an iPad simulator.                |
| `pnpm iphone:hold <simulator>` | Keep test runs and `pnpm iphone` off an iPhone simulator while it runs. |

Run commands from this directory:

| Command              | Purpose                                                              |
| -------------------- | -------------------------------------------------------------------- |
| `make api-client`    | Sync or regenerate the cached `ZoonkAPI` Swift client.               |
| `make build`         | Build the iPhone and iPad app in Debug configuration.                |
| `make build-ios`     | Build the iPhone and iPad app in Debug configuration.                |
| `make simulator-app` | Build the app `pnpm iphone` opens and print where it is.             |
| `make oldest-ios`    | Install the iOS `make test` runs on.                                 |
| `make store-app`     | Compile the app as the stores get it, without a version.             |
| `make archive`       | Package that app as one release's, unsigned unless given a profile.  |
| `make test`          | Run the unit tests and a tapped lesson on the oldest iOS we support. |
| `make test-core`     | Run the native `ZoonkCore` unit tests via `swift test`.              |
| `make test-mac`      | Run the Mac-compatible hosted unit tests without a simulator.        |
| `make ui-test`       | Run the UI tests on the newest iOS.                                  |
| `make format`        | Format Swift source files in place.                                  |
| `make format-check`  | Check Swift formatting without changing files.                       |
| `make strings-check` | Check that built strings are in their catalogs.                      |
| `make check`         | Check formatting, purity, strings, `ZoonkCore`, and Mac unit tests.  |

From the repository root, add `-C apps/apple`, for example `make -C apps/apple check`. The local command `pnpm apple:check` also validates translations.

To check a Release build, run `make store-app`. The schools' app isn't in a store: `make build APP_SCHEME=ZoonkSchool CONFIGURATION=Release` builds it, and `ui-test` and `strings-check` take `APP_SCHEME` too.

`make test` and `make ui-test` compile against `generic/platform=iOS Simulator` before leasing a slimmed `Zoonk Lease Test` simulator, then run `test-without-building`. CI does the two halves on two Macs (`make build-iphone-tests`, `make run-iphone-tests`). They share `pnpm iphone`'s build, and one waits while the other builds. Local Debug builds share an Xcode compilation cache in `~/.cache/zoonk/xcode-cas` (`ZOONK_XCODE_CAS=0` to disable, `ZOONK_XCODE_CAS_LIMIT_MB` to resize) and cap compiler `-jobs` (`ZOONK_XCODE_JOBS` to override). Cold simulator boots disable non-essential background daemons (`ZOONK_SLIM_SIMULATOR=0` restores stock; `node scripts/slim-simulator.mts status|apply|restore [udid]` manages shut-down simulators directly). To test on a specific simulator, close its agent-device session or release its manual hold first, then pass its UDID:

```sh
make test TEST_DESTINATION='platform=iOS Simulator,id=<udid>'
```

See the [simulator guidance](AGENTS.md#simulators) for walks, lease timeouts and signed builds.

Run one test or test class by passing an Xcode test identifier:

```sh
make ui-test ONLY_TESTING='ZoonkUITests/ZoonkUITests/<test name>()'
```

A Swift Testing test's identifier ends in `()`. Without it, no test runs and the command still passes; an XCTest name works either way.

## CI build reuse

Main's Apple jobs build on top of the build main saved last (`.github/actions/apple-last-build`), so Xcode compiles only what changed since: the `build` job the app the stores get, the `test` job a Debug app for the Mac. Xcode reuses a restored file only when its modification time is exactly the one it recorded, which `scripts/reuse-build.mts` and the saved archive's format (`tar --format=pax`) take care of.

Each job's summary says how many files Xcode compiled on top of the restored build. When a small change compiles everything, ask Xcode why before changing anything else: after `defaults write com.apple.dt.XCBuild EnableBuildDebugging -bool YES` (and the same for `org.swift.swift-build`), a build writes `completed-build.trace` under `DerivedData/Make/Build/Intermediates.noindex/XCBuildData/buildDebugging-*`. Its `rule-needs-to-run` lines give each task's reason: `invalid-value` for a file that looks changed, `signature-changed` for a command that changed. For the Swift compiler's own reasons, add `-driver-show-incremental` to the target's `OTHER_SWIFT_FLAGS`.

## Design tokens

Run `pnpm palette` from the repository root to regenerate both apps from `globals.css`, since they read the same values: here the Display P3 colorsets, `AccentColor` tint and `ZoonkShared/DesignSystem/Radius.swift`. `pnpm --filter apple palette` writes these alone. Run `pnpm test:deploy scripts/theme/` to check generation drift and text contrast.

The type roles live in `ZoonkShared/DesignSystem/Typography.swift` (Geist and Geist Mono from `ZoonkShared/Resources/Fonts`). What each of main's roles and pieces maps to is in the [design-system mapping](../../.agents/skills/apple-human-interface-guidelines/references/design-system.md); a Debug build launched with `ZOONK_DEBUG_GALLERY=1` shows them all.

## API client

The `ZoonkCore` package holds the hand-written wire models (`ZoonkWire`) and framework-independent logic, including the lesson engine, the data cache and pure stores. The `ZoonkAPI` package holds the generated client, which uses `ZoonkWire`'s types where the generator's configuration overrides them. Generated Swift files live in gitignored `ZoonkAPI/Generated/` and are not committed. `ZoonkSchoolsAPI` is the same for the schools' contract, and only the schools' app links it, beside `ZoonkAPI`: its `typeOverrides` point every type a lesson reads or sends at the learners' one, so the shared player has one type for each. In a file that imports both, write `ZoonkSchoolsAPI.Client` in full.

`make`, `pnpm iphone`, `pnpm ipad`, worktree setup and the Xcode schemes generate the client on their own, from a cache in `~/.cache/zoonk/api-client`. Run `make -C apps/apple api-client` to populate or refresh it directly.

`ZoonkAPI`'s `GeneratedClient` build plugin compiles those files into the first build. Xcode asks once to trust the plugin; command-line builds pass `-skipPackagePluginValidation`.

The committed `apps/api/contract/openapi.json` file is an OpenAPI 3.0 version of the public OpenAPI 3.1 contract, generated from the same schemas, and Android's client is generated from it too. `apps/api/contract/project.mts` adds the hints each client's generator needs as the app builds. It must not be edited by hand. After changing the contract, run one command from the repository root:

```sh
pnpm openapi:generate
```

CI checks the file byte-for-byte against the source contract, so a stale artifact cannot merge. Feature code should continue to call small hand-written clients such as `AccountAPIClient`; generated transport types stay behind those feature boundaries, while `APIClientFactory` owns shared transport and middleware configuration.

The generator only builds the operations listed under `filter` in `ZoonkAPI/Sources/ZoonkAPI/openapi-generator-config.yaml`, plus the schemas they use, so endpoints the app doesn't call can't break its build. Add an operation there when a feature starts calling it.

`ZoonkAPIGenerator` spreads `swift-openapi-generator`'s largest files over smaller ones (`GenerateSplitSources`), so the client compiles within the memory CI's runner has. Raise the splitter's file counts if those files grow large again. Once swift-openapi-generator can split its own output directly ([SOAR-0017](https://github.com/apple/swift-openapi-generator/pull/973)), use that and delete `GenerateSplitSources`.

### New values

The web ships many times between two store builds, so the API can send a value this build doesn't know. A list's row that carries one is skipped and an optional detail is left out: mark the type `OmittableAPIContent` ([`APIEnumDecoding.swift`](Zoonk/App/APIEnumDecoding.swift)). A lesson screen that needs one says this version can't show it and lets the learner go on without it, and an explanation goes without a drawing that holds one ([`ActivityRendererRegistry.playable`](Zoonk/Features/Player/Contract/ActivityRendering.swift)): read an activity's `fields` with `fields(as:)`, which fails on any new value, and never decode one as a value the app knows. Without a mark, the whole read fails as `APIError.updateNeeded` and its page says this version can't show it, so leave it unmarked only where dropping the value would mislead or lose work (a grade, a status, what a tap does).

`UnknownValueTests` puts a new value in every field the app reads, through the code that reads it ([`contractReaders`](ZoonkTests/ContractReaders.swift)), and fails for one nobody decided about or no reader reaches. Add it to `unknown-values.json` once the app leaves it out, which tells the store check to stop asking, or say why it must keep asking in `unknown-values-asked.json`. A value that reaches its screen as one the app doesn't know also needs a check of what the screen draws, in [`UnknownValueScreens`](ZoonkTests/UnknownValueScreens.swift). `TEST_RUNNER_ZOONK_UNKNOWN_VALUES_REPORT=<file>` writes what each field becomes.

## StoreKit testing

The shared `Zoonk` scheme activates `Zoonk/Resources/StoreKit/Subscriptions.storekit` when the app runs from Xcode. This test-only file contains the Plus monthly and yearly products and is excluded from the app bundle. The `pnpm iphone` and `pnpm ipad` launchers install the built app directly and therefore do not attach the scheme's StoreKit configuration; use Xcode Run when local product data is required. To see the store with those products without Xcode, write its pictures: `TEST_RUNNER_ZOONK_SHOTS=<folder> make -C apps/apple test ONLY_TESTING=ZoonkTests/SubscriptionStoreShots` (add `TEST_DESTINATION='platform=iOS Simulator,id=<udid>'` for an iPad or iPhone Duo).

Set `APPLE_IAP_ALLOW_XCODE_TRANSACTIONS=true` in `apps/api/.env.local` before testing an end-to-end purchase from Xcode. This opt-in is accepted only outside production, and the Xcode transaction verifier defaults to the Debug bundle identifier `com.zoonk.dev`.

Production product availability, storefront prices, currencies, and localized App Store metadata remain owned by App Store Connect. The app loads the matching products (`PlusPlans`), shows StoreKit's localized prices on its own plan rows and buys with SwiftUI's `purchase` action, because StoreKit's `SubscriptionStoreView` takes Subscribe out of the bottom bar at accessibility text sizes; never copy prices from the local configuration into SwiftUI.

The API uses [Apple's official App Store Server library](https://github.com/apple/app-store-server-library-node) to validate signed transactions and notifications. Its committed G2 and G3 root certificates are public trust anchors from [Apple PKI](https://www.apple.com/certificateauthority/), not private credentials.

Production and sandbox synchronization require `APPLE_IAP_APP_ID`, `APPLE_IAP_ISSUER_ID`, `APPLE_IAP_KEY_ID`, and `APPLE_IAP_PRIVATE_KEY` on the API so every transaction is reconciled against Apple's current subscription chain. Find the numeric Apple ID and bundle ID under [App Information](https://developer.apple.com/help/app-store-connect/reference/app-information/app-information), then [generate a separate In-App Purchase key](https://developer.apple.com/help/app-store-connect/configure-in-app-purchase-settings/generate-keys-for-in-app-purchases/) under Users and Access > Integrations > In-App Purchase. Keep `APPLE_IAP_ALLOW_XCODE_TRANSACTIONS` disabled, and register `/v1/subscriptions/apple/notifications` as the App Store Server Notifications V2 URL.

## Local authentication

Start the repository with `pnpm dev`. The development launcher writes the printed clone-specific API URL to an ignored Xcode configuration file, so the next Debug build connects to the correct local API automatically. To try the web app on a physical device, open the [Vercel preview](../../.github/DEPLOYMENTS.md#preview-behavior) in its browser. Open the printed Mailbox URL after requesting an email code to read the local OTP. Debug builds fall back to `http://localhost:4000` when no generated configuration exists, which matches `pnpm dev:direct`; `ZOONK_API_BASE_URL` remains available as a one-off Xcode scheme override.

A passkey needs a public address that names the app: [real passkeys on a local build](../../.agents/guides/real-passkeys.md).

Real live calls on an iOS simulator can abort the app while its audio starts (`AURemoteIO::Initialize` RPC timeout). Check live calls on a physical iPhone, and screen states with a faked call.

## Localization

How to write, extract and sync strings is in [AGENTS.md](AGENTS.md#localization).

The "Add Translations" build phase (`scripts/add-translations.mts`) compiles the other languages' tables into the app before Xcode signs it, so a fresh checkout needs `pnpm install` before building. Fix translations through the [translation rules](../../.agents/guides/translations.md).

To change a simulator's language, boot it, run `xcrun simctl spawn <udid> defaults write -g AppleLanguages -array <code>` (and `AppleLocale`), then reboot it. Running `defaults write` on the simulator's `.GlobalPreferences.plist` path changes the Mac's own language instead.

## Crash reports

Release builds send crashes, hangs and errors to the `zoonk-ios` project in Sentry. A hang is the main thread stuck for 750 ms or more, the same bar as Android. Debug builds and tests don't report. On a simulator the environment is `release-test`; on every device, TestFlight's copy on a Mac included, it's `production`. App Review's phones run Apple's internal iOS (a `DEVELOPMENT` kernel), where a first launch takes seconds, so they report crashes, errors and hangs that end the app, but no slow launches or hangs the app recovers from. Some are in Guided Access, where Apple's sign-in sheet, Google's page and the passkey sheet don't open: the app says so and reports nothing. When iOS kills the app, for a watchdog or its memory limit, Sentry's report of it gets the stack trace and Apple's reason from MetricKit when MetricKit's diagnostic arrives within 30 seconds of the next launch; one that comes later is its own event. MetricKit also reports CPU and disk overuse and slow launches. The app links Sentry's source-built `SentrySPM` product (`import SentrySwift`): the prebuilt `Sentry` binary is built with an older Xcode and can't receive iOS 27's memory diagnostics. Simulators get no MetricKit reports: on an iPhone, Xcode's Debug > Simulate MetricKit Payloads sends a sample.

## Store builds

A store build is compiled once, on main, and only packaged at a release:

1. After a merge that changes the app, [apple.yml](../../.github/workflows/apple.yml) runs `make store-app store-sources`. It compiles the app with no version and no signature, and saves it with its debug symbols and the source Sentry shows beside a crash.
2. [apps-build.yml](../../.github/workflows/apps-build.yml) runs on the release's tag. It takes the app main compiled from exactly the same files (`scripts/build-inputs.sh`) with the same Xcode, or compiles what changed since main's last build when there's none. `make archive ipa` then puts the release's numbers in, signs it and exports it, and the job sends the symbols to Sentry and the app to TestFlight. Beside it, [apple-tests.yml](../../.github/workflows/apple-tests.yml) runs the iPhone suite on the oldest and the newest iOS, which has to pass before the app can be submitted.

[zoonk-app-release](../../.agents/skills/zoonk-app-release/SKILL.md) sends one to everyone.

- **A file the build starts reading goes in `scripts/build-inputs.sh`,** or a release can ship an app made from an older version of it.
- **The app and its API client compile file by file** (`Configuration/Store.xcconfig`), so a small change compiles little. Compiled as one unit, any change to either compiles all of it again. The other packages, which rarely change, stay whole.
- **`StorePackage.xcodeproj` only copies the compiled app in,** for Xcode to sign and archive with a release's settings. `Zoonk.xcodeproj` can't: `xcodebuild archive` compiles every file again, even on top of a finished build.

`make store-app archive VERSION=2.14.0 BUILD=2014000` makes the same archive unsigned.

## Asking for an update

Release builds send their version on every API request (`Zoonk-Client: ios/2.14.0`); Debug builds send none. When an answer says `Zoonk-Update: required`, the app asks the App Store whether this device can install a newer version and keeps both facts (`AppUpdate`). The next time the app opens or returns with nothing open, it shows `UpdateScreen`, with the buddy the app saved last. TestFlight and Xcode builds never show it, since the App Store has no update for them. A page, lesson screen or practice this version can't show offers the same update with `UpdateOffer`, which asks the App Store as the screen appears and shows nothing until there is one. To see the screen, launch a Debug build with `-ZOONK_DEBUG_STORE_UPDATE 1` twice against an API that sends the header: the first opening hears it, the second shows it.

## Usage analytics

Release builds send usage analytics to the "Zoonk" project in PostHog, the one the web uses, only while the learner's summary says they share usage data (`analytics.usageDataSharing`). Debug builds and tests name no project, so they never start PostHog. Neither does a release build on a simulator, and it sends `Zoonk-Automated-Test`, so the API keeps the accounts it makes out of stats. To check what the app sends, add `ZoonkPostHogProjectToken` and `ZoonkPostHogHost` (a local listener's address) to `Zoonk/Info-Debug.plist` for one build, and don't commit them.
