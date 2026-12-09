package com.zoonk.android.feature.session

import com.zoonk.android.navigation.AppRoute
import com.zoonk.api.models.StudyBlockOpening

/** Where a started block opens. */
fun StudyBlockOpening.route(): AppRoute? =
    when (this) {
        is StudyBlockOpening.StudyBlockOpeningUnknownValue -> {
            null
        }

        is StudyBlockOpening.StudyBlockOpeningLessonValue -> {
            AppRoute.Lesson(value.lessonId.toString(), value.sessionId.toString(), blockId = value.blockId.toString())
        }

        is StudyBlockOpening.StudyBlockOpeningUnwrittenLessonValue -> {
            AppRoute.Session(blockId = value.blockId.toString(), sessionId = value.sessionId.toString())
        }

        is StudyBlockOpening.StudyBlockOpeningPreparingLessonValue -> {
            AppRoute.Today
        }

        is StudyBlockOpening.StudyBlockOpeningEssayValue -> {
            AppRoute.Essay(value.blockId.toString())
        }

        is StudyBlockOpening.StudyBlockOpeningCheckpointValue -> {
            AppRoute.Checkpoint(value.blockId.toString(), value.sessionId.toString())
        }

        is StudyBlockOpening.StudyBlockOpeningMockValue -> {
            AppRoute.Mock(value.blockId.toString(), value.sessionId.toString())
        }

        is StudyBlockOpening.StudyBlockOpeningChallengeValue -> {
            AppRoute.Challenge(value.planItemId.toString(), value.sessionId.toString(), blockId = value.blockId.toString())
        }

        is StudyBlockOpening.StudyBlockOpeningSessionValue -> {
            value.blockId?.let { AppRoute.QuestionBlock(value.sessionId.toString(), it.toString()) }
                ?: AppRoute.Session(sessionId = value.sessionId.toString())
        }

        is StudyBlockOpening.StudyBlockOpeningMistakesPracticeValue -> {
            AppRoute.MistakePractice(blockId = value.blockId.toString(), sessionId = value.sessionId.toString())
        }

        is StudyBlockOpening.StudyBlockOpeningPatternValue -> {
            AppRoute.Pattern(value.patternId.toString(), value.sessionId.toString(), blockId = value.blockId.toString())
        }

        is StudyBlockOpening.StudyBlockOpeningTodayValue -> {
            AppRoute.Today
        }

        is StudyBlockOpening.StudyBlockOpeningChangedValue -> {
            null
        }
    }
