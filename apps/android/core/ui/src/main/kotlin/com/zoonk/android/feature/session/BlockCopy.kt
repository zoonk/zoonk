package com.zoonk.android.feature.session

import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import com.zoonk.android.R
import com.zoonk.android.feature.writing.writingTaskTitle
import com.zoonk.android.ui.characters.Trickster
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.KindMark
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.components.MarkStatus
import com.zoonk.android.ui.components.StatusMark
import com.zoonk.android.ui.components.markSize
import com.zoonk.api.models.StudyBlock
import com.zoonk.api.models.StudyCheckpointMockUnitCall

/** Main's `getBlockKind`: practice that only fixes mistakes is the notebook's kind. */
val DayStep.learnKind: LearnKind
    get() {
        val checkpoint = checkpointFacts

        return when {
            maps != null -> {
                LearnKind.MindMap
            }

            checkpoint?.mock == true -> {
                LearnKind.Mock
            }

            checkpoint != null -> {
                if (checkpoint.call) LearnKind.Conversation else LearnKind.Challenge
            }

            mistakesOnly || fromMistakes -> {
                LearnKind.Mistakes
            }

            else -> {
                when (kind) {
                    StudyBlock.Kind.CHECKPOINT -> LearnKind.Challenge
                    StudyBlock.Kind.LEARN -> LearnKind.Lesson
                    StudyBlock.Kind.PRACTICE, StudyBlock.Kind.UNKNOWN_DEFAULT_OPEN_API -> LearnKind.Practice
                    StudyBlock.Kind.PRODUCE -> LearnKind.Essay
                    StudyBlock.Kind.REVIEW -> LearnKind.Review
                }
            }
        }
    }

/** The short call after a unit, which an older app plays as a weekly call. */
private val DayStep.unitCall: StudyCheckpointMockUnitCall?
    get() = checkpointFacts?.unitCall

/** The day's own work on the learner's mistakes: their missed questions, or a pattern in them. */
private val DayStep.fromMistakes: Boolean
    get() = screen == StudyBlock.Screen.MISTAKES_PRACTICE || screen == StudyBlock.Screen.PATTERN

/**
 * A day's mistakes block whose questions were all fixed elsewhere before it opened: it still opens,
 * says so and completes. A finished one keeps the count it recorded.
 */
private val DayStep.alreadyFixed: Boolean
    get() = screen == StudyBlock.Screen.MISTAKES_PRACTICE && !isFinished && questions == 0L

private val DayStep.hasCapsules: Boolean
    get() = kind == StudyBlock.Kind.REVIEW && capsules.isNotEmpty()

@Composable
fun blockTitle(step: DayStep): String {
    val checkpoint = step.checkpointFacts

    return when {
        step.maps != null -> {
            stringResource(R.string.navigation_mind_maps)
        }

        checkpoint != null -> {
            when {
                checkpoint.kind == CheckpointFacts.Kind.Weekly && checkpoint.mock -> stringResource(R.string.session_block_mock_exam)
                step.unitCall != null -> unitCallName(step.unitCall?.characterName, step.unitCall?.scenarioTitle).title
                checkpoint.kind == CheckpointFacts.Kind.Weekly && checkpoint.call -> stringResource(R.string.session_block_conversation)
                checkpoint.call -> stringResource(R.string.session_block_call)
                checkpoint.rematch -> stringResource(R.string.session_block_rematch)
                else -> stringResource(R.string.checkpoint_trickster)
            }
        }

        step.kind == StudyBlock.Kind.REVIEW && !step.hasCapsules -> {
            stringResource(R.string.session_block_what_you_know)
        }

        step.kind == StudyBlock.Kind.REVIEW -> {
            stringResource(R.string.session_block_review)
        }

        step.kind == StudyBlock.Kind.LEARN -> {
            step.title ?: stringResource(R.string.session_block_new_lesson)
        }

        step.kind == StudyBlock.Kind.PRODUCE -> {
            writingTaskTitle(drill = step.drill, task = step.writingTask, fallback = step.title)
        }

        step.alreadyFixed -> {
            stringResource(R.string.mistakes_practice_already_fixed)
        }

        step.screen == StudyBlock.Screen.MISTAKES_PRACTICE -> {
            pluralStringResource(R.plurals.session_block_fix_mistakes, step.questions.toInt(), step.questions.toInt())
        }

        step.screen == StudyBlock.Screen.PATTERN -> {
            stringResource(R.string.session_block_practice_pattern, step.title.orEmpty())
        }

        step.fullReview -> {
            stringResource(R.string.session_block_review)
        }

        step.mistakesOnly -> {
            stringResource(R.string.session_block_practice_mistakes)
        }

        else -> {
            practiceTitle(step)
        }
    }
}

/** A subject's practice asks only about it; any other practice mixes topics, so none names it. */
@Composable
private fun practiceTitle(step: DayStep): String {
    val subject = step.title.takeIf { step.kind == StudyBlock.Kind.PRACTICE }
    val number = step.practiceNumber

    return when {
        subject != null -> stringResource(R.string.session_block_practice_subject, subject)
        number != null -> stringResource(R.string.session_block_practice_number, number)
        else -> stringResource(R.string.session_block_practice)
    }
}

/** A call or a mock wears its kind's mark; every other checkpoint is a fight with the Trickster. */
@Composable
fun BlockMark(step: DayStep) {
    val checkpoint = step.checkpointFacts

    when {
        step.status == StudyBlock.Status.COMPLETED -> DoneMark()
        step.status == StudyBlock.Status.SKIPPED -> StatusMark(MarkStatus.SkippedBlock)
        checkpoint != null && !checkpoint.mock && !checkpoint.call -> Trickster(Modifier.size(markSize()))
        else -> KindMark(step.learnKind)
    }
}

/** Under the title of a row whose tap couldn't open its block. */
@Composable
fun StepOpenFailed() {
    Text(
        text = stringResource(R.string.today_step_open_failed),
        modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
        color = MaterialTheme.colorScheme.error,
        style = MaterialTheme.typography.bodySmall,
    )
}
