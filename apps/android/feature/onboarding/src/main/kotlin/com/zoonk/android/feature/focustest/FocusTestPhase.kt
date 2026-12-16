package com.zoonk.android.feature.focustest

import com.zoonk.android.data.LoadState
import com.zoonk.android.data.value
import com.zoonk.android.feature.onboarding.setup.isPending
import com.zoonk.android.feature.onboarding.setup.item
import com.zoonk.api.models.FocusTest
import com.zoonk.api.models.FocusTestSitting
import com.zoonk.api.models.Placement
import com.zoonk.api.models.PlacementStatus
import com.zoonk.api.models.TrueFalseLabels

internal sealed interface FocusTestPhase {
    data object Loading : FocusTestPhase

    data object LoadFailed : FocusTestPhase

    data object Unavailable : FocusTestPhase

    /** [answered]: the learner has test answers, so leaving the wait uses them. */
    data class Waiting(
        val answered: Boolean,
    ) : FocusTestPhase

    /** The learner already asked for the test, so its offer is answered: the start they asked for is on its way. */
    data object Starting : FocusTestPhase

    /** The start the learner asked for didn't go through: the wait's failure, whose Try again starts it again. */
    data object StartFailed : FocusTestPhase

    /** [minutes]: about how long the sitting it starts takes. */
    data class Offer(
        val test: FocusTest,
        val minutes: Int,
    ) : FocusTestPhase

    data class Question(
        val item: com.zoonk.android.feature.questions.Question,
        val sitting: FocusTestSitting,
        val labels: TrueFalseLabels,
    ) : FocusTestPhase

    /** A sitting that's over and not closed yet: the learner came back to it, or closing it failed. */
    data class Ended(
        val sitting: FocusTestSitting,
    ) : FocusTestPhase

    data class Checkpoint(
        val test: FocusTest,
    ) : FocusTestPhase
}

/** The test's result, or else what it offers; null when there's neither. */
private fun resting(test: FocusTest): FocusTestPhase? {
    if (test.checkpoint != null) return FocusTestPhase.Checkpoint(test)
    return test.offer?.let { FocusTestPhase.Offer(test, it.minutes.toInt()) }
}

/**
 * An open sitting goes on at its next question. Without one, the test's result or its offer shows, even while the next
 * sitting's questions are written, until the learner [entered] one in this visit. A test [closed] in this visit shows
 * its result until the learner moves on. A test with no result and nothing to ask is unavailable. A read that never
 * came back is [FocusTestPhase.LoadFailed], never the questions' wait.
 */
internal fun focusTestPhase(
    placement: LoadState<Placement>,
    entered: Boolean,
    closed: FocusTest?,
): FocusTestPhase {
    if (closed != null) return FocusTestPhase.Checkpoint(closed)
    if (placement.isPending) return FocusTestPhase.Loading
    if (placement is LoadState.Failed) return FocusTestPhase.LoadFailed

    val read = placement.value
    if (read?.status == PlacementStatus.UNAVAILABLE) return FocusTestPhase.Unavailable
    val test = read?.focusTest

    if (read == null || (read.status != PlacementStatus.ASKING && read.status != PlacementStatus.DONE)) {
        val shown = test?.takeIf { !entered && it.sitting == null }?.let(::resting)
        return shown ?: FocusTestPhase.Waiting(answered = test?.checkpoint != null)
    }

    test ?: return FocusTestPhase.Unavailable
    val sitting = test.sitting ?: return resting(test) ?: FocusTestPhase.Unavailable
    val next = read.next ?: return FocusTestPhase.Ended(sitting)
    return FocusTestPhase.Question(next.item(), sitting, read.trueFalseLabels)
}

/** A read whose open sitting has nothing more to ask, which completion closes. */
internal fun Placement.sittingOver(): FocusTestSitting? =
    focusTest?.sitting?.takeIf { next == null && (status == PlacementStatus.ASKING || status == PlacementStatus.DONE) }
