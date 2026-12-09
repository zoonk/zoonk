package com.zoonk.android.feature.plan

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PlanPhasesTest {
    private val plan = learnPlan()

    @Test
    fun thePathWalksOnlyPhasesWithLessonsOrAChallenge() {
        val empty = phase(4, "Taken out", "upcoming", "2027-02-01", "2027-02-10", 0, 0)
        val walked = plan(""""phases":[${phase(0, "One", "current", "2026-10-01", "2026-10-31", 0, 5)},$empty]""").walkedPhases
        assertEquals(listOf(0L), walked.map { it.index })
    }

    @Test
    fun thePlanIsReadAgainOnlyWhileTheCurrentPhaseIsBeingWritten() {
        assertTrue(plan.isPhaseBeingWritten)
        assertFalse(
            plan(
                """
                "phases":[${phase(
                    0,
                    "One",
                    "current",
                    "2026-10-01",
                    "2026-10-31",
                    0,
                    5,
                    listOf(chapter(null, "Far", "upcoming", 0, 0, writing = true, far = true)),
                )}]
                """.trimIndent(),
            ).isPhaseBeingWritten,
        )
    }

    @Test
    fun partsShareWhatsLeftAfterTheirMinimumByWeight() {
        assertEquals(listOf(30f, 50f), weightedWidths(listOf(1f, 3f), total = 82f, minimums = listOf(20f, 20f), gap = 2f))
    }
}
