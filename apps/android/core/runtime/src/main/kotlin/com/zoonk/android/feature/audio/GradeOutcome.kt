package com.zoonk.android.feature.audio

import com.zoonk.android.data.MutationResult
import com.zoonk.android.ui.components.Limit

sealed interface GradeOutcome<out T> {
    data class Graded<T>(
        val value: T,
    ) : GradeOutcome<T>

    data object NoSpeech : GradeOutcome<Nothing>

    data object MissedStart : GradeOutcome<Nothing>

    /** Nobody may listen, or nobody could: the learner compares the take with the line by ear. */
    data object Unheard : GradeOutcome<Nothing>

    data class Limited(
        val limit: Limit,
    ) : GradeOutcome<Nothing>

    data object Failed : GradeOutcome<Nothing>

    data object Obsolete : GradeOutcome<Nothing>
}

/** Turns a grading write's result into what the recorder says. */
fun <T> MutationResult<T>.toGradeOutcome(): GradeOutcome<T> =
    when (this) {
        is MutationResult.Done -> {
            GradeOutcome.Graded(value)
        }

        is MutationResult.Failed -> {
            val limit = Limit.of(this)
            when {
                code == TakeRefusal.NO_SPEECH -> GradeOutcome.NoSpeech
                code == TakeRefusal.MISSED_START -> GradeOutcome.MissedStart
                code == TakeRefusal.UNHEARD -> GradeOutcome.Unheard
                limit != null -> GradeOutcome.Limited(limit)
                else -> GradeOutcome.Failed
            }
        }

        MutationResult.Obsolete -> {
            GradeOutcome.Obsolete
        }
    }

/** What the screen says on its own (no words heard, the start missed, nobody to listen), so a grading write doesn't report it. */
val MutationResult.Failed.isRecordingProblem: Boolean
    get() = code == TakeRefusal.NO_SPEECH || code == TakeRefusal.MISSED_START || code == TakeRefusal.UNHEARD

/** The codes a take comes back ungraded with. */
object TakeRefusal {
    const val NO_SPEECH = "NO_SPEECH"
    const val MISSED_START = "MISSED_START"
    const val UNHEARD = "UNHEARD"
}
