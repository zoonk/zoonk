package com.zoonk.android.feature.stages

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PlanStagesTest {
    private val plan = learnPlan()

    @Test
    fun finishedRunsFoldWhereTheySitALoneFinishedStageKeepsItsRowAndFarStagesFoldBehindTheirCount() {
        val over = { stage: Int -> StageOver.Done.takeIf { stage in setOf(1, 2, 5) } }
        val rows = listPathStageRows((1..10).toList(), over)

        assertEquals(
            listOf(
                PathStageRow.Finished(StageOver.Done, listOf(1, 2)),
                PathStageRow.Stage(3),
                PathStageRow.Stage(4),
                PathStageRow.Stage(5),
                PathStageRow.Stage(6),
                PathStageRow.Far((7..10).toList()),
            ),
            rows,
        )
    }

    @Test
    fun fewerThanThreeFarStagesKeepTheirOwnRows() {
        val rows = listPathStageRows((1..5).toList()) { null }

        assertEquals((1..5).map { PathStageRow.Stage(it) }, rows)
    }

    @Test
    fun stagesATestFoundKnownFoldApartFromTheOnesTheLearnerStudied() {
        val over = mapOf(1 to StageOver.Done, 2 to StageOver.Known, 4 to StageOver.Known, 5 to StageOver.Known)
        val rows = listPathStageRows((1..6).toList()) { over[it] }

        assertEquals(
            listOf(
                PathStageRow.Stage(1),
                PathStageRow.Stage(2),
                PathStageRow.Stage(3),
                PathStageRow.Finished(StageOver.Known, listOf(4, 5)),
                PathStageRow.Stage(6),
            ),
            rows,
        )
    }

    @Test
    fun thePlanIsReadAgainOnlyWhileTheCurrentStageIsBeingWritten() {
        val far = chapter(null, "Far", "upcoming", 0, 0, writing = true, far = true)

        assertTrue(plan.isStageBeingWritten)
        assertFalse(plan(""""stages":[${stage(1, "current", 0, 5, listOf(far))}]""").isStageBeingWritten)
    }
}
