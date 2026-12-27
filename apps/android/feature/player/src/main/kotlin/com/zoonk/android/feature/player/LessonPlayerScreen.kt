package com.zoonk.android.feature.player

import androidx.compose.runtime.Composable
import com.zoonk.android.feature.feedback.FeedbackSheet
import com.zoonk.android.feature.feedback.ReportProblemItem
import com.zoonk.android.feature.player.engine.LessonPlayerState
import com.zoonk.android.feature.player.model.PlayableLesson
import com.zoonk.android.feature.session.SkipStudyBlockItem
import com.zoonk.android.feature.session.StudyBlockSkipAction
import com.zoonk.android.feature.wait.WaitingGoalRead
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.api.models.LearnerSummaryBuddy

/** Where the player leads: other features' routes, over the lesson or in its place. */
interface LessonPlayerExits {
    fun close()

    fun open(route: AppRoute)

    /** Closes the lesson and opens [route] where it was. */
    fun replace(route: AppRoute)
}

/** A learner's lesson: the screens every app of ours plays, with their buddy, their plan and their subscription around them. */
@Composable
fun LessonPlayer(
    lesson: PlayableLesson,
    state: LessonPlayerState?,
    ending: LessonEnding,
    viewModel: LessonPlayerViewModel,
    exits: LessonPlayerExits,
    navigator: AppNavigator,
    tutor: LessonTutor,
    endSlot: LessonEndSlot? = null,
    /** The learner's goal this lesson was tried from, whose lesson 1 its end offers. */
    waitingGoal: WaitingGoalRead? = null,
    buddy: LearnerSummaryBuddy? = null,
    freeLessons: FreeLessons? = null,
    onReportSaveFailure: () -> Unit = {},
    bookmark: (@Composable () -> Unit)? = null,
    blockSkip: StudyBlockSkipAction = StudyBlockSkipAction(),
    stepReport: FeedbackSheet? = null,
    soundsEnabled: Boolean? = null,
) {
    LessonRunScreen(
        lesson,
        state,
        viewModel,
        onClose = exits::close,
        limits = navigator,
        slots =
            LessonSlots(
                end = { finished, result, unsaved ->
                    if (endSlot == null) {
                        val waiting = (waitingGoal as? WaitingGoalRead.Shown)?.goal
                        LessonStory(lesson, finished, result, ending, viewModel, exits, navigator, unsaved, waiting)
                    } else {
                        OwnEndStory(lesson, finished, result, endSlot, exits)
                    }
                },
                refused = { LessonAccessScreen(it, onRetry = viewModel::retryStart, buddy, freeLessons) },
                refusedBar = { lessonAccessBar(it, viewModel::retryStart, exits) },
                ownEnd = endSlot,
                helper = tutor,
                header = bookmark,
                menu =
                    LessonMenu(
                        report = stepReport?.let { sheet -> { close -> ReportProblemItem(sheet, close) } },
                        settings =
                            soundsEnabled?.let { enabled ->
                                { _ -> SoundsItem(enabled, viewModel::setSoundsEnabled, viewModel.savingSounds) }
                            },
                        leave = skipItem(blockSkip),
                    ),
                onReportSaveFailure = onReportSaveFailure,
            ),
    )
}

private fun skipItem(blockSkip: StudyBlockSkipAction): (@Composable (close: () -> Unit) -> Unit)? {
    val skip = blockSkip.skip ?: return null
    val noun = blockSkip.noun ?: return null
    return { close ->
        SkipStudyBlockItem(noun, enabled = !blockSkip.busy, onClick = {
            close()
            skip()
        })
    }
}
