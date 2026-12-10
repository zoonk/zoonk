package com.zoonk.android.feature.plan

import com.zoonk.api.models.PathChapter
import com.zoonk.api.models.PathPhase
import org.junit.Assert.assertEquals
import org.junit.Test

class PlanRailTest {
    private val plan = learnPlan()
    private val current = plan.phases.first { it.state == PathPhase.State.CURRENT }
    private val next = plan.phases.first { it.state == PathPhase.State.UPCOMING }

    private fun PathPhase.withChapters(vararg states: PathChapter.State) =
        copy(chapters = chapters.take(1).let { only -> states.map { only.first().copy(state = it) } })

    @Test
    fun thePlaceHoldsAtThePhaseBeingWorkedThroughWhenTheNextChapterIsInALaterOne() {
        val phases =
            listOf(
                current.withChapters(PathChapter.State.DONE),
                next.withChapters(PathChapter.State.CURRENT),
            )

        assertEquals(current.index, findPlacePhase(phases))
    }
}
