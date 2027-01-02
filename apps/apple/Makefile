PROJECT := Zoonk.xcodeproj
# `APP_SCHEME=ZoonkSchool` on `make build`, `simulator-app` or `ui-test` is the schools' app, which compiles ZoonkShared too.
APP_SCHEME := Zoonk
UNIT_TEST_SCHEME := ZoonkUnitTests
SWIFT_SOURCES := Zoonk ZoonkSchool ZoonkShared ZoonkAPI/Package.swift ZoonkAPI/Plugins ZoonkAPI/Sources ZoonkSchoolsAPI/Package.swift ZoonkSchoolsAPI/Sources ZoonkAPIGenerator/Package.swift ZoonkAPIGenerator/Sources ZoonkCore/Package.swift ZoonkCore/Sources ZoonkCore/Tests ZoonkTests ZoonkUITests ZoonkSchoolUITests
CONFIGURATION ?= Debug
XCODEBUILD_ARGUMENTS ?=
# The WebRTC package is a binary download; with the default Keychain credential lookup, xcodebuild
# can wait forever on a Keychain prompt in non-interactive shells. Public downloads need no login.
# Builds stay in the checkout, so removing an agent's worktree removes them too. Every checkout on
# the Mac shares the Swift packages (with-simulator.mts adds them to local test runs); CI caches them
# inside the build folder.
# Xcode puts the Metal toolchain ahead of its own and mounts it at a path that differs on every CI
# runner. The path lands in each link command, so a build restored from another runner would link
# every package again. Nothing here compiles Metal, so CI builds with Xcode's own toolchain alone.
CI_TOOLCHAIN := $(if $(CI),TOOLCHAINS=com.apple.dt.toolchain.XcodeDefault)
BUILD_FOLDER := DerivedData/Make
XCODEBUILD_COMMAND = xcodebuild -quiet -skipPackagePluginValidation -packageAuthorizationProvider netrc -derivedDataPath $(BUILD_FOLDER) $(XCODEBUILD_ARGUMENTS) $(CI_TOOLCHAIN) -project "$(PROJECT)"
XCODEBUILD = ZOONK_API_CLIENT_READY=1 $(if $(CI),,node ../../scripts/dev/queue.mts node scripts/xcodebuild-args.mts --derived-data $(BUILD_FOLDER) --configuration "$(CONFIGURATION)") $(XCODEBUILD_COMMAND)
# A Swift warning in our targets fails these builds, the ones checks and CI run, as a Kotlin warning
# fails Android's. The project, ZoonkAPI's and ZoonkCore's manifests read this switch, so other Swift packages,
# which Xcode builds with their warnings suppressed, keep building; Xcode's own build and
# `pnpm iphone` leave it a warning. Swift passes -Werror on to the Clang modules a target imports,
# and the SDK's own StoreKitTest header uses a type StoreKit deprecates, so ZoonkTests and
# ZoonkUITests keep deprecations in imported C and Objective-C headers warnings.
export ZOONK_WARNINGS_AS_ERRORS := YES
WARNINGS_AS_ERRORS := ZOONK_WARNINGS_AS_ERRORS=YES
BUILD_FLAGS = -configuration "$(CONFIGURATION)" CODE_SIGNING_ALLOWED=NO $(WARNINGS_AS_ERRORS)
# A unit test still running after 3 minutes is stuck: Xcode stops it, fails it by name and runs the
# rest. One that needs longer sets its own `executionTimeAllowance`.
UNIT_TEST_LIMITS := -test-timeouts-enabled YES -default-test-execution-time-allowance 180
MAC_TEST_LIMITS = $(UNIT_TEST_LIMITS) -parallel-testing-enabled NO -only-testing:"$(ONLY_TESTING)"

.PHONY: build build-ios simulator-app oldest-ios store-app store-sources archive ipa api-client test test-core test-mac build-mac-tests run-mac-tests build-iphone-tests run-iphone-tests ui-test format format-check strings-check formatting-check check

build: build-ios

api-client:
	node scripts/api-client.mts

build-ios: api-client
	$(XCODEBUILD) -scheme "$(APP_SCHEME)" $(BUILD_FLAGS) -destination "generic/platform=iOS" build

# The app `pnpm iphone` opens, built for a simulator you install it on yourself. Prints where it is.
simulator-app:
	@APP_SCHEME="$(APP_SCHEME)" node scripts/simulator-build.mts

# Installs the iOS `make test` runs on.
oldest-ios:
	@node scripts/install-oldest-ios.mts

# The app as the stores get it, except its version and its signature. Main compiles it after each merge (apple.yml), so
# a release only packages it.
STORE_APP := DerivedData/StoreApp
STORE_PRODUCTS := DerivedData/Make/Build/Products/Release-iphoneos
store-app: CONFIGURATION := Release
store-app: api-client
	$(XCODEBUILD) -xcconfig Configuration/Store.xcconfig -scheme "$(APP_SCHEME)" $(BUILD_FLAGS) -destination "generic/platform=iOS" build
	rm -rf "$(STORE_APP)" && mkdir -p "$(STORE_APP)"
	cp -Rc "$(STORE_PRODUCTS)/Zoonk.app" "$(STORE_PRODUCTS)/Zoonk.app.dSYM" "$(STORE_APP)"

# The Swift code Sentry shows beside a crash. Only the build has all of it: the packages' and the generated API client's
# aren't in the repository.
store-sources:
	sentry-cli debug-files bundle-sources --output "$(STORE_APP)" "$(STORE_APP)/Zoonk.app.dSYM/Contents/Resources/DWARF/Zoonk"

# Packages the store app with a release's VERSION and BUILD numbers (apps-build.yml). PROFILE is the installed store
# profile's UUID (scripts/store-signing.sh); without one the archive is unsigned.
ARCHIVE := DerivedData/Zoonk.xcarchive
ARCHIVE_SIGNING = $(if $(PROFILE),CODE_SIGN_STYLE=Manual CODE_SIGN_IDENTITY="Apple Distribution" DEVELOPMENT_TEAM=CGXYKAQUT9 PROVISIONING_PROFILE_SPECIFIER="$(PROFILE)",CODE_SIGNING_ALLOWED=NO)

archive:
	sh scripts/archive-app.sh "$(STORE_APP)" "$(ARCHIVE)" "$(VERSION)" "$(BUILD)" $(ARCHIVE_SIGNING)

ipa:
	sh scripts/export-ipa.sh "$(ARCHIVE)" "$(PROFILE)" DerivedData/Export

# A lesson's taps close the app only on the oldest iOS, so that UI test runs with the suite too.
IPHONE_SUITE := ZoonkTests ZoonkUITests/ZoonkUITests/aLessonStaysOpenAsItsAnswersAreTapped()
test: SCHEME := $(APP_SCHEME)
test: ONLY_TESTING ?= $(IPHONE_SUITE)
test: TEST_LIMITS := $(UNIT_TEST_LIMITS)
ui-test: SCHEME := $(APP_SCHEME)
ui-test: ONLY_TESTING ?= $(APP_SCHEME)UITests
ui-test: ON_IOS := --newest
# Xcode signs Zoonk on its own. Zoonk School's test reads back from the Keychain who was signed in, which an app needs
# a signature for, on a Mac without our team too.
ui-test: SIMULATOR_SIGNING = $(if $(filter ZoonkSchool,$(APP_SCHEME)),CODE_SIGN_STYLE=Manual CODE_SIGN_IDENTITY=- DEVELOPMENT_TEAM=)
# `pnpm iphone` opens the app these test, so locally both build it into one folder with the same settings: one that
# differs, such as the signature or warnings as errors, makes each command compile the app again and store it twice.
# The test targets always fail on a warning, and so does the app in `make check` and CI. The app needs no debug-symbol
# file beside the objects it was linked from.
test ui-test: BUILD_FOLDER := DerivedData/Simulator
ifndef CI
simulator-app test ui-test: ZOONK_WARNINGS_AS_ERRORS :=
test ui-test: WARNINGS_AS_ERRORS :=
endif
test ui-test: api-client
	node scripts/with-simulator.mts $(ON_IOS) $(if $(TEST_DESTINATION),--destination "$(TEST_DESTINATION)") $(XCODEBUILD_COMMAND) -scheme "$(SCHEME)" $(SIMULATOR_SIGNING) DEBUG_INFORMATION_FORMAT=dwarf $(WARNINGS_AS_ERRORS) $(TEST_LIMITS) -parallel-testing-enabled NO $(ONLY_THESE) test

# Each name in ONLY_TESTING, which a space separates.
ONLY_THESE = $(foreach name,$(ONLY_TESTING),-only-testing:"$(name)")

test-core:
	$(if $(CI),,node ../../scripts/dev/queue.mts )swift test $(if $(CI),,-j "$$(node -e 'import("./scripts/xcodebuild-args.mts").then(({computeXcodeJobs})=>process.stdout.write(String(computeXcodeJobs())))')" )--package-path ZoonkCore $(if $(ONLY_TESTING),--filter "$(ONLY_TESTING)")

# A caller that names its own result bundle, as CI does, reads the failures from it.
MAC_RESULTS := $(if $(findstring -resultBundlePath,$(XCODEBUILD_ARGUMENTS)),,DerivedData/Make/Logs/Test/mac-$(shell uuidgen).xcresult)
MAC_RESULT_ARGUMENTS := $(if $(MAC_RESULTS),-resultBundlePath $(MAC_RESULTS))
OR_PRINT_FAILURES := $(if $(MAC_RESULTS),|| { node scripts/test-failures.mts $(MAC_RESULTS); exit 1; })
MAC_DESTINATION := -destination "platform=macOS,variant=Mac Catalyst"
test-mac: MAC_TEST_ACTION := $(MAC_RESULT_ARGUMENTS) test $(OR_PRINT_FAILURES)
build-mac-tests: MAC_TEST_ACTION := build-for-testing
test-mac build-mac-tests run-mac-tests: ONLY_TESTING ?= ZoonkTests
test-mac build-mac-tests: api-client
	$(XCODEBUILD) -scheme "$(UNIT_TEST_SCHEME)" $(MAC_DESTINATION) \
		CODE_SIGN_IDENTITY=- CODE_SIGN_ENTITLEMENTS= DEVELOPMENT_TEAM= MACOSX_DEPLOYMENT_TARGET=26.0 $(WARNINGS_AS_ERRORS) \
		$(MAC_TEST_LIMITS) $(MAC_TEST_ACTION)

# Runs what `build-mac-tests` compiled from the list Xcode wrote of it. Given the project instead,
# xcodebuild resolves every package again before the first test.
run-mac-tests:
	xcodebuild -quiet test-without-building -xctestrun $(wildcard DerivedData/Make/Build/Products/$(UNIT_TEST_SCHEME)*.xctestrun) \
		$(MAC_DESTINATION) $(MAC_TEST_LIMITS) $(MAC_RESULT_ARGUMENTS) $(XCODEBUILD_ARGUMENTS) $(OR_PRINT_FAILURES)

# The iPhone suite in two halves, for apple-tests.yml: GitHub's Macs with this Xcode have no iOS as old as the app
# supports, and lose one they download in the middle of a run (actions/runner-images#15374). So one compiles the tests
# and a Mac that comes with that iOS runs them. Its older Xcode has older test libraries, so this Xcode's go along.
IPHONE_TESTS := DerivedData/IPhoneTests.xctestproducts
TEST_LIBRARIES = $(shell xcrun --sdk iphonesimulator --show-sdk-platform-path)/Developer
IOS = $(shell sed -n 's/^export const OLDEST_IOS = "\(.*\)";$$/\1/p' scripts/simulators.mts)
build-iphone-tests: api-client
	$(XCODEBUILD) -scheme "$(APP_SCHEME)" -destination "generic/platform=iOS Simulator" ARCHS=arm64 ONLY_ACTIVE_ARCH=YES \
		$(BUILD_FLAGS) -testProductsPath $(IPHONE_TESTS) build-for-testing
	cp -R "$(TEST_LIBRARIES)"/Library/*Frameworks/*.framework "$(TEST_LIBRARIES)"/usr/lib/*.dylib \
		$(IPHONE_TESTS)/Binaries/0/Debug-iphonesimulator

run-iphone-tests: ONLY_TESTING ?= $(IPHONE_SUITE)
run-iphone-tests:
	xcodebuild test-without-building -testProductsPath $(IPHONE_TESTS) \
		-destination "platform=iOS Simulator,name=iPhone 17,OS=$(IOS)" $(UNIT_TEST_LIMITS) \
		-parallel-testing-enabled NO $(ONLY_THESE) $(XCODEBUILD_ARGUMENTS)

SWIFT_FORMAT := xcrun swift-format

format:
	$(SWIFT_FORMAT) format --recursive --in-place $(SWIFT_SOURCES)

format-check:
	$(SWIFT_FORMAT) lint --recursive --parallel --strict $(SWIFT_SOURCES)

strings-check:
	node scripts/check-strings.mts --app $(APP_SCHEME)

formatting-check:
	node scripts/check-swift-filenames.mts $(filter-out ZoonkSchool%,$(SWIFT_SOURCES))
	node scripts/check-swift-filenames.mts $(filter-out Zoonk ZoonkTests ZoonkUITests,$(SWIFT_SOURCES))
	node scripts/check-formatting.mts

check: format-check formatting-check test-core test-mac
	$(MAKE) strings-check
