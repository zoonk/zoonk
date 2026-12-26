# Apple setup and commands

The toolchain, the commands, the API client, StoreKit testing, local sign-in, localization, crash reports and analytics, behind [AGENTS.md](AGENTS.md)'s rules.

## Requirements

- macOS with Xcode 27 or newer
- Xcode command-line tools selected with `xcode-select`
- An installed iOS simulator for the full iPhone unit suite and UI tests (an older iOS: `xcodebuild -downloadPlatform iOS -buildVersion <version>`)

## Commands

Build and run the Debug app from the repository root:

| Command                        | Purpose                                                                 |
| ------------------------------ | ----------------------------------------------------------------------- |
| `pnpm iphone`                  | Build, install, and launch the app on an iPhone simulator.              |
| `pnpm ipad`                    | Build, install, and launch the app on an iPad simulator.                |
| `pnpm iphone:hold <simulator>` | Keep test runs and `pnpm iphone` off an iPhone simulator while it runs. |

Run commands from this directory:

| Command              | Purpose                                                             |
| -------------------- | ------------------------------------------------------------------- |
| `make api-client`    | Sync or regenerate the cached `ZoonkAPI` Swift client.              |
| `make build`         | Build the iPhone and iPad app in Debug configuration.               |
| `make build-ios`     | Build the iPhone and iPad app in Debug configuration.               |
| `make archive`       | Archive the store build, unsigned unless given a profile.           |
| `make test`          | Run the hosted unit tests on a free iPhone simulator.               |
| `make test-core`     | Run the native `ZoonkCore` unit tests via `swift test` (~seconds).  |
| `make test-mac`      | Run the Mac-compatible hosted unit tests without a simulator.       |
| `make ui-test`       | Run the UI tests on a free iPhone simulator.                        |
| `make format`        | Format Swift source files in place.                                 |
| `make format-check`  | Check Swift formatting without changing files.                      |
| `make strings-check` | Check that built strings are in their catalogs.                     |
| `make check`         | Check formatting, purity, strings, `ZoonkCore`, and Mac unit tests. |

From the repository root, add `-C apps/apple`, for example `make -C apps/apple check`. The local command `pnpm apple:check` also validates translations.

To check a Release build, run `make build CONFIGURATION=Release`. For the schools' app add `APP_SCHEME=ZoonkSchool`, which `make build`, `ui-test` and `strings-check` take.

`make test` and `make ui-test` compile against `generic/platform=iOS Simulator` before leasing a slimmed `Zoonk Lease Test` simulator, then run `test-without-building`, on CI too. Local Debug builds share an Xcode compilation cache in `~/.cache/zoonk/xcode-cas` (`ZOONK_XCODE_CAS=0` to disable, `ZOONK_XCODE_CAS_LIMIT_MB` to resize), disable CLI index-store writes, and cap compiler `-jobs` (`ZOONK_XCODE_JOBS` to override). Cold simulator boots disable 164 non-essential background daemons while keeping StoreKit, Sign in with Apple, push notifications, Universal Links, accessibility, Photos, and Keychain intact (`ZOONK_SLIM_SIMULATOR=0` restores stock; `node scripts/slim-simulator.mts status|apply|restore [udid]` manages shut-down simulators directly). To test on a specific simulator, close its agent-device session or release its manual hold first, then pass its UDID:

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

Main's Apple jobs build on top of the build main saved last (`.github/actions/apple-last-build`), so Xcode compiles only what changed since. Xcode reuses a restored file only when its size and its modification time, to the nanosecond, are the ones it recorded. So the saved archive keeps exact times (`tar --format=pax`), `scripts/reuse-build.mts` gives the checkout's files and folders times derived from their content, and the Makefile builds with Xcode's own toolchain on CI.

Each job's summary says how many files Xcode compiled on top of the restored build. When a small change compiles everything, ask Xcode why before changing anything else: after `defaults write com.apple.dt.XCBuild EnableBuildDebugging -bool YES` (and the same for `org.swift.swift-build`), a build writes `completed-build.trace` under `DerivedData/Make/Build/Intermediates.noindex/XCBuildData/buildDebugging-*`. Its `rule-needs-to-run` lines give each task's reason: `invalid-value` for a file that looks changed, `signature-changed` for a command that changed. For the Swift compiler's own reasons, add `-driver-show-incremental` to the target's `OTHER_SWIFT_FLAGS`.

## Design tokens

Run `pnpm palette` from the repository root to regenerate both apps from `globals.css`, since they read the same values: here the Display P3 colorsets, `AccentColor` tint and `ZoonkShared/DesignSystem/Radius.swift`. This app's writer is `scripts/generate-palette.mts` (`pnpm --filter apple palette` runs it alone); it shares the parser and color and radius math in [`scripts/theme/`](../../scripts/theme) with Android. Run `pnpm test:deploy scripts/theme/` to check generation drift and text contrast.

The type roles live in `ZoonkShared/DesignSystem/Typography.swift` (Geist and Geist Mono from `ZoonkShared/Resources/Fonts`). What each of main's roles and pieces maps to is in the [design-system mapping](../../.agents/skills/apple-human-interface-guidelines/references/design-system.md); a Debug build launched with `ZOONK_DEBUG_GALLERY=1` shows them all.

## API client

The local `ZoonkCore` Swift package holds the hand-written wire models (`ZoonkWire`, including `code-languages.json`) and framework-independent domain logic, parsers, lesson engine, session/data cache, and pure stores (`ZoonkCore`) with zero external dependencies, so `make test-core` runs `ZoonkCoreTests` natively via `swift test`. The local `ZoonkAPI` Swift package contains the generated public Swift API client against `ZoonkWire`'s type overrides, isolating it from app recompilation. Generated Swift files live in gitignored `ZoonkAPI/Generated/` and are not committed. `ZoonkSchoolsAPI` is the same for the schools' contract, and only the schools' app links it, beside `ZoonkAPI`: its `typeOverrides` point every type a lesson reads or sends at the learners' one, so the shared player has one type for each. In a file that imports both, write `ZoonkSchoolsAPI.Client` in full.

`scripts/api-client.mts` builds the standalone `ZoonkAPIGenerator` package once per toolchain in release mode (`~/.cache/zoonk/api-client-tool`) and caches the generated Swift sources by content hash of the API contract, `openapi-generator-config.yaml`, and `ZoonkAPIGenerator` (`~/.cache/zoonk/api-client`). `make`, `pnpm iphone`, `pnpm ipad`, worktree setup, and the Xcode schemes run it automatically, so fresh worktrees copy the cached Swift files in milliseconds without compiling or running `swift-openapi-generator` during `xcodebuild`. Run `make -C apps/apple api-client` to populate or refresh them directly.

Xcode lists a package's source files when it opens the project, before a scheme's pre-action runs, so files the pre-action writes into an empty `Generated/` would compile only on the next build. `ZoonkAPI`'s `GeneratedClient` build plugin therefore copies `Generated/*.swift` into the build folder when Xcode plans the build, after the pre-action, and the first build of a fresh checkout or `DerivedData` compiles the client. Xcode asks once to trust the plugin; command-line builds pass `-skipPackagePluginValidation`.

The committed `apps/api/contract/openapi.json` file is an OpenAPI 3.0 version of the public OpenAPI 3.1 contract, generated from the same schemas, and Android's client is generated from it too. `apps/api/contract/project.mts` adds the hints each client's generator needs as the app builds. It must not be edited by hand. After changing the contract, run one command from the repository root:

```sh
pnpm openapi:generate
```

CI checks the file byte-for-byte against the source contract, so a stale artifact cannot merge. Feature code should continue to call small hand-written clients such as `AccountAPIClient`; generated transport types stay behind those feature boundaries, while `APIClientFactory` owns shared transport and middleware configuration.

The generator only builds the operations listed under `filter` in `ZoonkAPI/Sources/ZoonkAPI/openapi-generator-config.yaml`, plus the schemas they use, so endpoints the app doesn't call can't break its build. Add an operation there when a feature starts calling it.

The standalone `ZoonkAPIGenerator` package runs `swift-openapi-generator` and then spreads its three largest files over a fixed set of smaller ones (`GenerateSplitSources`). The generated API is the same. The compiler holds a whole file in memory at once, so smaller files compile in parallel within the memory CI's runner has, and a declaration's file depends only on its name, so a contract change recompiles only the files it touches instead of the whole client. Raise the splitter's file counts if those files grow large again. Once swift-openapi-generator can split its own output directly ([SOAR-0017](https://github.com/apple/swift-openapi-generator/pull/973)), use that and delete `GenerateSplitSources`.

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

Real live calls on an iOS simulator can abort the app while its audio starts (`AURemoteIO::Initialize` RPC timeout). Check live calls on a physical iPhone, and screen states with a faked call.

## Localization

Write user-facing English literals with a localizable SwiftUI or Foundation API, a translator comment, and the feature's String Catalog table. For example:

```swift
LocalizedStringResource(
  "Home",
  table: "Navigation",
  comment: "Navigation title for the app's primary home section.")
```

Build the Debug app after changing Swift copy so Xcode extracts the source strings, then run `pnpm --filter apple i18n:sync` from the repository root to write them and their comments to the catalogs (`node scripts/check-strings.mts --app ZoonkSchool --write` here for the schools' app), and `pnpm --filter @zoonk/i18n i18n` to translate what is missing.

Keep catalogs together in `Zoonk/Resources/Localization`, named by feature or app surface. Xcode resolves each one from its table basename. The "Add Translations" build phase (`scripts/add-translations.mts`) compiles the other languages' tables into the app before Xcode signs it, so a fresh checkout needs `pnpm install` before building. Fix translations through the [translation rules](../../.agents/guides/translations.md), and don't add manual extraction state for ordinary source-driven strings.

To change a simulator's language, boot it, run `xcrun simctl spawn <udid> defaults write -g AppleLanguages -array <code>` (and `AppleLocale`), then reboot it. Running `defaults write` on the simulator's `.GlobalPreferences.plist` path changes the Mac's own language instead.

## Crash reports

Release builds send crashes, hangs and errors to the `zoonk-ios` project in Sentry. A hang is the main thread stuck for 750 ms or more, the same bar as Android. Debug builds and tests don't report. App Review's phones run Apple's internal iOS (a `DEVELOPMENT` kernel), where a first launch takes seconds, so they report crashes, errors and hangs that end the app, but no slow launches or hangs the app recovers from. When iOS kills the app, for a watchdog or its memory limit, Sentry's report of it gets the stack trace and Apple's reason from MetricKit when MetricKit's diagnostic arrives within 30 seconds of the next launch; one that comes later is its own event. MetricKit also reports CPU and disk overuse and slow launches. The app links Sentry's source-built `SentrySPM` product (`import SentrySwift`): the prebuilt `Sentry` binary is built with an older Xcode and can't receive iOS 27's memory diagnostics. Simulators get no MetricKit reports: on an iPhone, Xcode's Debug > Simulate MetricKit Payloads sends a sample.

## Store builds

[apps-build.yml](../../.github/workflows/apps-build.yml) archives a release's app, uploads its debug symbols to Sentry, so crash reports show our code instead of memory addresses, and puts it in TestFlight. [zoonk-app-release](../../.agents/skills/zoonk-app-release/SKILL.md) sends one to everyone. It runs `make archive ipa` with the release's version and build number and the store profile's UUID. `make archive CONFIGURATION=Release VERSION=2.14.0 BUILD=2014000` makes the same archive unsigned, to check that it builds.

## Asking for an update

Release builds send their version on every API request (`Zoonk-Client: ios/2.14.0`); Debug builds send none. When an answer says `Zoonk-Update: required`, the app asks the App Store whether this device can install a newer version and keeps both facts (`AppUpdate`). The next time the app opens or returns with nothing open, it shows `UpdateScreen`, with the buddy the app saved last. TestFlight and Xcode builds never show it, since the App Store has no update for them. A page, lesson screen or practice this version can't show offers the same update with `UpdateOffer`, which asks the App Store as the screen appears and shows nothing until there is one. To see the screen, launch a Debug build with `-ZOONK_DEBUG_STORE_UPDATE 1` twice against an API that sends the header: the first opening hears it, the second shows it.

## Usage analytics

Release builds send usage analytics to the "Zoonk" project in PostHog, the one the web uses, only while the learner's summary says they share usage data (`analytics.usageDataSharing`). Debug builds and tests name no project, so they never start PostHog. To check what the app sends, add `ZoonkPostHogProjectToken` and `ZoonkPostHogHost` (a local listener's address) to `Zoonk/Info-Debug.plist` for one build, and don't commit them.

## Continuous Integration

On a pull request that changes the Apple app, GitHub Actions checks Swift formatting and `ZoonkCore` purity, and runs `make -C apps/apple test-core` when `ZoonkCore` or a file its tests read changed; run `pnpm apple:check` locally for the hosted Mac unit tests, translations and String Catalogs. After merge, it builds the iPhone and iPad app, checks the String Catalogs and runs the hosted Mac unit tests. The tests that need an iPhone run only when you run them: `make test ONLY_TESTING=ZoonkTests/<Suite>` for the ones a change affects, or the Apple Unit Tests workflow (`gh workflow run apple-tests.yml --ref <branch>`) for the full iPhone suite. Run UI tests locally with `make ui-test`.
