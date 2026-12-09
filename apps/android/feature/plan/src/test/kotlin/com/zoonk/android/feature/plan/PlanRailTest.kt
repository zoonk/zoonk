package com.zoonk.android.feature.plan

import com.zoonk.api.models.PlanPhase
import com.zoonk.api.models.PlanPhaseChaptersInner
import org.junit.Assert.assertEquals
import org.junit.Test

class PlanRailTest {
    private val plan = learnPlan()
    private val current = plan.phases.first { it.state == PlanPhase.State.CURRENT }
    private val next = plan.phases.first { it.state == PlanPhase.State.UPCOMING }

    private fun PlanPhase.withChapters(vararg states: PlanPhaseChaptersInner.State) =
        copy(chapters = chapters.take(1).let { only -> states.map { only.first().copy(state = it) } })

    @Test
    fun thePlaceHoldsAtThePhaseBeingWorkedThroughWhenTheNextChapterIsInALaterOne() {
        val phases =
            listOf(
                current.withChapters(PlanPhaseChaptersInner.State.DONE),
                next.withChapters(PlanPhaseChaptersInner.State.CURRENT),
            )

        assertEquals(current.index, findPlacePhase(phases))
    }
}
