GRADLEW := $(if $(CI),,node ../../scripts/dev/queue.mts) ./gradlew
# A whole suite (its task list and arguments not overridden) goes to GitHub's android.yml when the machine is busy.
SUITE = $(if $(CI),,node ../../scripts/dev/queue.mts $(if $(filter-out file,$(origin $(1)) $(origin GRADLE_ARGUMENTS)),,--github android.yml)) ./gradlew
GRADLE_ARGUMENTS ?= --console=plain
LOCAL_GRADLE_WORKERS := $(if $(CI),,$(if $(findstring --max-workers,$(GRADLE_ARGUMENTS)),,--max-workers=4))
# A deprecated Gradle API, ours or a plugin's, fails the build, so a dependency update can't bring one in unnoticed.
# It stays out of gradle.properties so an IDE sync isn't failed by the IDE's own scripts.
GRADLE_FLAGS := $(GRADLE_ARGUMENTS) --warning-mode=fail $(LOCAL_GRADLE_WORKERS)
DEFAULT_ANDROID_SDK := $(firstword $(wildcard $(HOME)/Library/Android/sdk $(HOME)/Android/Sdk))
ANDROID_HOME ?= $(DEFAULT_ANDROID_SDK)
export ANDROID_HOME

# The app's lint report merges every module's cached analysis, so unused resources are judged across modules.
LINT_TASKS := spotlessCheck :app:lintRelease :lint-checks:test
TEST_TASKS := testDebugUnitTest :api:test
BUILD_TASKS := :app:assembleRelease

.PHONY: build release test ui-test lint format check

build:
	$(call SUITE,BUILD_TASKS) $(GRADLE_FLAGS) $(BUILD_TASKS)

# The release's version and build number (`VERSION_NAME=2.14.0 VERSION_CODE=2014000`), signed with Play's upload key, its
# password from UPLOAD_STORE_PASSWORD or the macOS Keychain.
UPLOAD_STORE ?= $(HOME)/.android/zoonk-upload.jks

release:
	@test -n "$(VERSION_NAME)" -a -n "$(VERSION_CODE)" || { echo "error: name the release: VERSION_NAME=2.14.0 VERSION_CODE=2014000." >&2; exit 1; }
	@password="$${UPLOAD_STORE_PASSWORD:-$$(security find-generic-password -s com.zoonk.android.upload-keystore -a zoonk-upload -w)}" || exit 1; \
	ORG_GRADLE_PROJECT_uploadStorePassword="$$password" $(GRADLEW) $(GRADLE_FLAGS) -PsentryUploadMapping=true \
		-PuploadStoreFile=$(UPLOAD_STORE) -PuploadKeyAlias=zoonk-upload \
		-Pzoonk.versionName=$(VERSION_NAME) -Pzoonk.versionCode=$(VERSION_CODE) :app:bundleRelease

test:
	$(call SUITE,TEST_TASKS) $(GRADLE_FLAGS) $(TEST_TASKS)

ui-test:
	node scripts/with-emulator.mts $(GRADLE_FLAGS)

lint:
	$(call SUITE,LINT_TASKS) $(GRADLE_FLAGS) $(LINT_TASKS)

format:
	$(GRADLEW) $(GRADLE_FLAGS) spotlessApply

check:
	$(call SUITE,TEST_TASKS) $(GRADLE_FLAGS) spotlessCheck $(TEST_TASKS)
