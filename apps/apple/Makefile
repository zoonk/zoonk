PROJECT := Zoonk.xcodeproj
# `make build APP_SCHEME=ZoonkSchool` builds the schools' app, which compiles ZoonkShared too.
APP_SCHEME := Zoonk
UNIT_TEST_SCHEME := ZoonkUnitTests
SWIFT_SOURCES := Zoonk ZoonkSchool ZoonkShared ZoonkAPI/Package.swift ZoonkAPI/Plugins ZoonkAPI/Sources ZoonkSchoolsAPI/Package.swift ZoonkSchoolsAPI/Plugins ZoonkSchoolsAPI/Sources ZoonkAPIGenerator/Package.swift ZoonkAPIGenerator/Sources ZoonkCore/Package.swift ZoonkCore/Sources ZoonkCore/Tests ZoonkTests ZoonkUITests ZoonkSchoolUITests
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
XCODEBUILD_COMMAND := xcodebuild -quiet -skipPackagePluginValidation -packageAuthorizationProvider netrc -derivedDataPath DerivedData/Make $(XCODEBUILD_ARGUMENTS) $(CI_TOOLCHAIN) -project "$(PROJECT)"
XCODEBUILD := ZOONK_API_CLIENT_READY=1 $(if $(CI),,node ../../scripts/dev/queue.mts node scripts/xcodebuild-args.mts --derived-data DerivedData/Make --configuration "$(CONFIGURATION)") $(XCODEBUILD_COMMAND)
# A Swift warning in our targets fails these builds, the ones checks and CI run, as a Kotlin warning
# fails Android's. The project, ZoonkAPI's and ZoonkCore's manifests read this switch, so other Swift packages,
# which Xcode builds with their warnings suppressed, keep building; Xcode's own build and
# `pnpm iphone` leave it a warning. Swift passes -Werror on to the Clang modules a target imports,
# and the SDK's own StoreKitTest header uses a type StoreKit deprecates, so ZoonkTests and
# ZoonkUITests keep deprecations in imported C and Objective-C headers warnings.
export ZOONK_WARNINGS_AS_ERRORS := YES
WARNINGS_AS_ERRORS := ZOONK_WARNINGS_AS_ERRORS=YES
BUILD_FLAGS := -configuration "$(CONFIGURATION)" CODE_SIGNING_ALLOWED=NO $(WARNINGS_AS_ERRORS)
# A unit test still running after 3 minutes is stuck: Xcode stops it, fails it by name and runs the
# rest. One that needs longer sets its own `executionTimeAllowance`.
UNIT_TEST_LIMITS := -test-timeouts-enabled YES -default-test-execution-time-allowance 180
MAC_TEST_LIMITS = $(UNIT_TEST_LIMITS) -parallel-testing-enabled NO -only-testing:"$(ONLY_TESTING)"

.PHONY: build build-ios archive ipa api-client test test-core test-mac build-mac-tests run-mac-tests ui-test format format-check strings-check formatting-check check

build: build-ios

api-client:
	node scripts/api-client.mts

build-ios: api-client
	$(XCODEBUILD) -scheme "$(APP_SCHEME)" $(BUILD_FLAGS) -destination "generic/platform=iOS" build

# What the App Store gets, built by apps-build.yml with the release's VERSION and BUILD numbers. PROFILE is the installed
# store profile's UUID (scripts/store-signing.sh); without one the archive is unsigned, to check that it builds.
ARCHIVE := DerivedData/Zoonk.xcarchive
ARCHIVE_SIGNING = $(if $(PROFILE),CODE_SIGN_STYLE=Manual CODE_SIGN_IDENTITY="Apple Distribution" DEVELOPMENT_TEAM=CGXYKAQUT9 ZOONK_STORE_PROFILE="$(PROFILE)",CODE_SIGNING_ALLOWED=NO)

archive: api-client
	$(XCODEBUILD) -scheme "$(APP_SCHEME)" -configuration Release -destination "generic/platform=iOS" -archivePath "$(ARCHIVE)" \
		MARKETING_VERSION="$(VERSION)" CURRENT_PROJECT_VERSION="$(BUILD)" $(ARCHIVE_SIGNING) $(WARNINGS_AS_ERRORS) archive

ipa:
	sh scripts/export-ipa.sh "$(ARCHIVE)" "$(PROFILE)" DerivedData/Export

test: SCHEME := $(UNIT_TEST_SCHEME)
test: ONLY_TESTING ?= ZoonkTests
test: TEST_LIMITS := $(UNIT_TEST_LIMITS)
ui-test: SCHEME := $(APP_SCHEME)
ui-test: ONLY_TESTING ?= $(APP_SCHEME)UITests
# An unsigned app can't open the simulator's Keychain, where Zoonk School's test reads back who was signed in.
SIMULATOR_SIGNING := CODE_SIGNING_ALLOWED=NO
ui-test: SIMULATOR_SIGNING = $(if $(filter ZoonkSchool,$(APP_SCHEME)),CODE_SIGN_STYLE=Manual CODE_SIGN_IDENTITY=- DEVELOPMENT_TEAM=,CODE_SIGNING_ALLOWED=NO)
test ui-test: api-client
	node scripts/with-simulator.mts $(if $(TEST_DESTINATION),--destination "$(TEST_DESTINATION)") $(XCODEBUILD_COMMAND) -scheme "$(SCHEME)" $(SIMULATOR_SIGNING) $(WARNINGS_AS_ERRORS) $(TEST_LIMITS) -parallel-testing-enabled NO -only-testing:"$(ONLY_TESTING)" test

test-core:
	$(if $(CI),,node ../../scripts/dev/queue.mts )swift test $(if $(CI),,-j "$$(node -e 'import("./scripts/xcodebuild-args.mts").then(({computeXcodeJobs})=>process.stdout.write(String(computeXcodeJobs())))')" )--package-path ZoonkCore $(if $(ONLY_TESTING),--filter "$(ONLY_TESTING)")

MAC_DESTINATION := -destination "platform=macOS,variant=Mac Catalyst"
test-mac: MAC_TEST_ACTION := test
build-mac-tests: MAC_TEST_ACTION := build-for-testing
test-mac build-mac-tests run-mac-tests: ONLY_TESTING ?= ZoonkTests
test-mac build-mac-tests: api-client
	$(XCODEBUILD) -scheme "$(UNIT_TEST_SCHEME)" $(MAC_DESTINATION) \
		CODE_SIGN_IDENTITY=- CODE_SIGN_ENTITLEMENTS= DEVELOPMENT_TEAM= MACOSX_DEPLOYMENT_TARGET=26.0 $(WARNINGS_AS_ERRORS) \
		$(MAC_TEST_LIMITS) $(MAC_TEST_ACTION)

# Runs what `build-mac-tests` compiled from the list Xcode wrote of it. Given the project instead,
# xcodebuild resolves every package again before the first test, half a minute on a CI runner.
run-mac-tests:
	xcodebuild -quiet test-without-building -xctestrun $(wildcard DerivedData/Make/Build/Products/$(UNIT_TEST_SCHEME)*.xctestrun) \
		$(MAC_DESTINATION) $(MAC_TEST_LIMITS) $(XCODEBUILD_ARGUMENTS)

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
