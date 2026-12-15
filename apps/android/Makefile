GRADLEW := $(if $(CI),,node ../../scripts/dev/queue.mts) ./gradlew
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
	$(GRADLEW) $(GRADLE_FLAGS) $(BUILD_TASKS)

release:
	$(GRADLEW) $(GRADLE_FLAGS) -PsentryUploadMapping=true :app:bundleRelease

test:
	$(GRADLEW) $(GRADLE_FLAGS) $(TEST_TASKS)

ui-test:
	node scripts/with-emulator.mts $(GRADLE_FLAGS)

lint:
	$(GRADLEW) $(GRADLE_FLAGS) $(LINT_TASKS)

format:
	$(GRADLEW) $(GRADLE_FLAGS) spotlessApply

check:
	$(GRADLEW) $(GRADLE_FLAGS) spotlessCheck $(TEST_TASKS)
