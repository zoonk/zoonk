package com.zoonk.android.feature.session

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
import com.zoonk.android.feature.writing.toName
import com.zoonk.android.feature.writing.writingTaskTitle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.api.models.StudyBlock
import com.zoonk.api.models.StudyCheckpoint
import com.zoonk.api.models.StudyCheckpointMockUnitCall

/** A checkpoint's facts whichever of its two shapes the API sent (with or without a mock's identity). */
private class Checkpoint(
    val weekly: Boolean,
    val trickster: Boolean,
    val mock: Boolean,
    val rematch: Boolean,
    val call: Boolean,
    val unitCall: StudyCheckpointMockUnitCall?,
)

private val StudyBlock.checkpointFacts: Checkpoint?
    get() =
        when (val checkpoint = checkpoint) {
            is StudyCheckpoint.StudyCheckpointMockValue -> {
                with(
                    checkpoint.value,
                ) { Checkpoint(kind.value == WEEKLY, weeklyActivity?.value == "trickster", mock, rematch, call, unitCall) }
            }

            is StudyCheckpoint.StudyCheckpointLessonValue -> {
                with(
                    checkpoint.value,
                ) { Checkpoint(kind.value == WEEKLY, weeklyActivity?.value == "trickster", mock, rematch, call, unitCall) }
            }

            null -> {
                null
            }
        }

private const val WEEKLY = "weekly"

/**
 * A day's mistakes block whose questions were all fixed elsewhere before it opened: it still opens,
 * says so and completes. A finished one keeps the count it recorded.
 */
private val StudyBlock.alreadyFixed: Boolean
    get() =
        screen == StudyBlock.Screen.MISTAKES_PRACTICE &&
            status != StudyBlock.Status.COMPLETED &&
            status != StudyBlock.Status.SKIPPED &&
            questions == 0L

private val StudyBlock.hasCapsules: Boolean
    get() = kind == StudyBlock.Kind.REVIEW && capsules.isNotEmpty()

/** A block's name, as its own screen heads it. */
@Composable
fun blockTitle(block: StudyBlock): String {
    val checkpoint = block.checkpointFacts
    val unitCall = checkpoint?.unitCall

    return when {
        block.maps != null -> {
            stringResource(R.string.navigation_mind_maps)
        }

        checkpoint != null -> {
            when {
                checkpoint.weekly && checkpoint.mock -> stringResource(R.string.session_block_mock_exam)
                unitCall != null -> unitCallName(unitCall.characterName, unitCall.scenarioTitle).title
                checkpoint.weekly && checkpoint.call -> stringResource(R.string.session_block_conversation)
                checkpoint.call -> stringResource(R.string.session_block_call)
                checkpoint.weekly && !checkpoint.trickster -> stringResource(R.string.checkpoint_weekly)
                checkpoint.rematch -> stringResource(R.string.session_block_rematch)
                else -> stringResource(R.string.checkpoint_trickster)
            }
        }

        block.kind == StudyBlock.Kind.REVIEW && !block.hasCapsules -> {
            stringResource(R.string.session_block_what_you_know)
        }

        block.kind == StudyBlock.Kind.REVIEW -> {
            stringResource(R.string.session_block_review)
        }

        block.kind == StudyBlock.Kind.LEARN -> {
            block.title ?: stringResource(R.string.session_block_new_lesson)
        }

        block.kind == StudyBlock.Kind.PRODUCE -> {
            writingTaskTitle(
                drill = block.writingUnit == StudyBlock.WritingUnit.DRILL,
                task = block.writingTask?.toName(),
                fallback = block.title,
            )
        }

        block.alreadyFixed -> {
            stringResource(R.string.mistakes_practice_already_fixed)
        }

        block.screen == StudyBlock.Screen.MISTAKES_PRACTICE -> {
            pluralStringResource(R.plurals.session_block_fix_mistakes, block.questions.toInt(), block.questions.toInt())
        }

        block.screen == StudyBlock.Screen.PATTERN -> {
            stringResource(R.string.session_block_practice_pattern, block.title.orEmpty())
        }

        block.fullReview -> {
            stringResource(R.string.session_block_review)
        }

        block.mistakesOnly -> {
            stringResource(R.string.session_block_practice_mistakes)
        }

        else -> {
            practiceTitle(block)
        }
    }
}

/** A subject's practice asks only about it; any other practice mixes topics, so none names it. */
@Composable
private fun practiceTitle(block: StudyBlock): String {
    val subject = block.title.takeIf { block.kind == StudyBlock.Kind.PRACTICE }

    return when {
        subject != null -> stringResource(R.string.session_block_practice_subject, subject)
        else -> stringResource(R.string.session_block_practice)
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

/** "2 of 4 done": a block's stops done of those still counted. */
@Composable
fun setProgressWords(stops: List<StopStatus>): String {
    val counted = stops.filter { it != StopStatus.Skipped }
    val done = counted.count { it == StopStatus.Done || it == StopStatus.Known }
    val locale = currentLocale()
    return pluralStringResource(
        R.plurals.session_day_done_caption,
        done,
        formatNumber(done.toDouble(), locale),
        formatNumber(counted.size.toDouble(), locale),
    )
}
