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

# Each app's lint report merges its modules' cached analysis, so unused resources are judged across modules.
LINT_TASKS := spotlessCheck :app:lintRelease :schools:app:lintRelease :lint-checks:test
TEST_TASKS := testDebugUnitTest :api:test
BUILD_TASKS := :app:assembleRelease :schools:app:assembleRelease

.PHONY: build release test ui-test lint format check

build:
	$(call SUITE,BUILD_TASKS) $(GRADLE_FLAGS) $(BUILD_TASKS)

# What Play gets, built by apps-build.yml with the release's VERSION and BUILD numbers, signed with the upload key at
# UPLOAD_STORE, whose password is in UPLOAD_STORE_PASSWORD. SENTRY_AUTH_TOKEN uploads the R8 mapping.
release:
	@ORG_GRADLE_PROJECT_uploadStorePassword="$$UPLOAD_STORE_PASSWORD" $(GRADLEW) $(GRADLE_FLAGS) \
		$(if $(SENTRY_AUTH_TOKEN),-PsentryUploadMapping=true) -PuploadStoreFile="$(UPLOAD_STORE)" -PuploadKeyAlias=zoonk-upload \
		-Pzoonk.versionName="$(VERSION)" -Pzoonk.versionCode="$(BUILD)" :app:bundleRelease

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
