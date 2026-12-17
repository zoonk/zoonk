package com.zoonk.android.feature.plan

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PlanStagesTest {
    private val plan = learnPlan()

    @Test
    fun finishedRunsFoldWhereTheySitALoneFinishedStageKeepsItsRowAndFarStagesFoldBehindTheirCount() {
        val done = { stage: Int -> stage in setOf(1, 2, 5) }
        val rows = listPathStageRows((1..10).toList(), done)

        assertEquals(
            listOf(
                PathStageRow.Finished(listOf(1, 2)),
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
        val rows = listPathStageRows((1..5).toList()) { false }

        assertEquals((1..5).map { PathStageRow.Stage(it) }, rows)
    }

    @Test
    fun thePlanIsReadAgainOnlyWhileTheCurrentStageIsBeingWritten() {
        val far = chapter(null, "Far", "upcoming", 0, 0, writing = true, far = true)

        assertTrue(plan.isStageBeingWritten)
        assertFalse(plan(""""stages":[${stage(1, "current", 0, 5, listOf(far))}]""").isStageBeingWritten)
    }
}
