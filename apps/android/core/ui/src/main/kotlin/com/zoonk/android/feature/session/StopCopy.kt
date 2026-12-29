package com.zoonk.android.feature.session

import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.ui.characters.Trickster
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.KindMark
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.components.LineStop
import com.zoonk.android.ui.components.MarkStatus
import com.zoonk.android.ui.components.StatusMark
import com.zoonk.android.ui.components.isBlankWords
import com.zoonk.android.ui.components.rowMarkSize
import com.zoonk.android.ui.format.factsLine

val StopKind.learnKind: LearnKind
    get() =
        when (this) {
            StopKind.Lesson -> LearnKind.Lesson
            StopKind.Practice -> LearnKind.Practice
            StopKind.Trickster -> LearnKind.Challenge
            StopKind.Call -> LearnKind.Conversation
            StopKind.Mock -> LearnKind.Mock
            StopKind.Test -> LearnKind.Test
            StopKind.Essay -> LearnKind.Essay
            StopKind.Review -> LearnKind.Review
            StopKind.Mistakes -> LearnKind.Mistakes
        }

val PathStop.lineStop: LineStop get() = lineStop(kind, status)

internal fun lineStop(
    kind: StopKind,
    status: StopStatus,
): LineStop =
    LineStop(
        kind.learnKind,
        when (status) {
            StopStatus.Done -> LineStop.State.Done
            StopStatus.Known -> LineStop.State.Known
            StopStatus.Skipped -> LineStop.State.Skipped
            StopStatus.Later, StopStatus.Todo, StopStatus.Active -> LineStop.State.Later
        },
    )

/** What a kind of stop is called where it has no title of its own. */
@Composable
fun stopKindName(kind: StopKind): String =
    stringResource(
        when (kind) {
            StopKind.Lesson -> R.string.session_block_new_lesson
            StopKind.Practice -> R.string.session_block_practice
            StopKind.Trickster -> R.string.checkpoint_trickster
            StopKind.Call -> R.string.session_block_call
            StopKind.Mock -> R.string.session_block_mock_exam
            StopKind.Essay -> R.string.story_kind_writing
            StopKind.Test -> R.string.session_stop_test_every_topic
            StopKind.Review -> R.string.session_block_review
            StopKind.Mistakes -> R.string.story_kind_mistakes
        },
    )

/** A call goes by who the learner calls once that's written, as the Plan names it. */
@Composable
fun stopTitle(stop: PathStop): String =
    if (stop.title == null && stop.kind == StopKind.Call) {
        unitCallName(stop.characterName, scenarioTitle = null).title
    } else {
        stopTitle(stop.kind, stop.title, stop.number, stop.easier)
    }

/** A stop's own title, or the name Today's row gives a stop that has none (Review, Practice, the Trickster, a mock). */
@Composable
fun stopTitle(
    kind: StopKind,
    title: String?,
    number: Int?,
    easier: Boolean = false,
): String =
    when {
        title != null -> title
        easier -> stringResource(R.string.session_stop_easier_round)
        kind == StopKind.Mock && number != null -> stringResource(R.string.session_stop_mock_number, number)
        else -> stopKindName(kind)
    }

/** A long task, whose size shows before it starts. */
val StopKind.isLong: Boolean get() = this == StopKind.Mock || this == StopKind.Essay || this == StopKind.Test

/** A stop's one quiet line: what a lesson teaches, or how many questions the others ask. */
@Composable
fun stopLine(stop: PathStop): String? =
    listOfNotNull(
        stopQuestionCount(stop),
        stop.summary?.takeUnless(::isBlankWords),
    ).factsLine().ifBlank { null }

@Composable
fun StopMark(stop: PathStop) {
    when {
        stop.status == StopStatus.Done || stop.status == StopStatus.Known -> DoneMark()
        stop.status == StopStatus.Skipped -> StatusMark(MarkStatus.SkippedBlock)
        stop.kind == StopKind.Trickster -> Trickster(Modifier.size(rowMarkSize()), face = true)
        else -> KindMark(stop.kind.learnKind)
    }
}

val StopKind.skipNoun: SkipNoun
    get() =
        when (this) {
            StopKind.Lesson -> SkipNoun.Lesson
            StopKind.Practice, StopKind.Mistakes -> SkipNoun.Practice
            StopKind.Trickster -> SkipNoun.Challenge
            StopKind.Mock -> SkipNoun.Mock
            StopKind.Test -> SkipNoun.Test
            StopKind.Call -> SkipNoun.Call
            StopKind.Essay -> SkipNoun.Writing
            StopKind.Review -> SkipNoun.Review
        }

@Composable
fun stopQuestionCount(stop: PathStop): String? {
    val count = stop.questions ?: return null
    val id = if (stop.kind == StopKind.Mock) R.plurals.exam_questions else R.plurals.session_block_questions
    return pluralStringResource(id, count, count)
}
