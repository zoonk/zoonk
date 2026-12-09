GRADLEW := $(if $(CI),,node ../../scripts/dev/queue.mts) ./gradlew
GRADLE_ARGUMENTS ?= --console=plain $(if $(CI),,--max-workers=4)
DEFAULT_ANDROID_SDK := $(firstword $(wildcard $(HOME)/Library/Android/sdk $(HOME)/Android/Sdk))
ANDROID_HOME ?= $(DEFAULT_ANDROID_SDK)
export ANDROID_HOME

# The app's lint report merges every module's cached analysis, so unused resources are judged across modules.
LINT_TASKS := spotlessCheck :app:lintRelease :lint-checks:test
TEST_TASKS := testDebugUnitTest :api:test
BUILD_TASKS := :app:assembleRelease

.PHONY: build release test ui-test lint format check

build:
	$(GRADLEW) $(GRADLE_ARGUMENTS) $(BUILD_TASKS)

release:
	$(GRADLEW) $(GRADLE_ARGUMENTS) -PsentryUploadMapping=true :app:bundleRelease

test:
	$(GRADLEW) $(GRADLE_ARGUMENTS) $(TEST_TASKS)

ui-test:
	node scripts/with-emulator.mts $(GRADLE_ARGUMENTS)

lint:
	$(GRADLEW) $(GRADLE_ARGUMENTS) $(LINT_TASKS)

format:
	$(GRADLEW) $(GRADLE_ARGUMENTS) spotlessApply

check:
	$(GRADLEW) $(GRADLE_ARGUMENTS) spotlessCheck $(TEST_TASKS)
