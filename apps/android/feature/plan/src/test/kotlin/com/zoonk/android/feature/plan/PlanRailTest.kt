package com.zoonk.android.feature.plan

import com.zoonk.api.models.PathChapter
import com.zoonk.api.models.PlanPathStage
import org.junit.Assert.assertEquals
import org.junit.Test

class PlanRailTest {
    private val plan = learnPlan()
    private val current = plan.stages.first { it.state == PlanPathStage.State.CURRENT }
    private val next = plan.stages.first { it.state == PlanPathStage.State.UPCOMING }

    private fun PlanPathStage.withChapters(vararg states: PathChapter.State) =
        copy(chapters = chapters.take(1).let { only -> states.map { only.first().copy(state = it) } })

    @Test
    fun thePlaceHoldsAtTheStageBeingWorkedThroughWhenTheNextChapterIsInALaterOne() {
        val stages =
            listOf(
                current.withChapters(PathChapter.State.DONE),
                next.withChapters(PathChapter.State.CURRENT),
            )

        assertEquals(current.number, findPlaceStage(stages))
    }
}
