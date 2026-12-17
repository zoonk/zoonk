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
    fun aPhaseMarkSaysHowFarItsOwnLessonsHaveCome() {
        val phases =
            plan(
                """
                "phases":[
                  ${phase(0, "Left with lessons done", "upcoming", "2026-10-01", "2026-10-14", 3, 6)},
                  ${phase(1, "Untouched", "upcoming", "2026-10-15", "2026-10-31", 0, 5)},
                  ${phase(2, "The place, nothing done yet", "current", "2026-11-01", "2026-11-14", 0, 4)},
                  ${phase(3, "Done", "done", "2026-11-15", "2026-11-30", 5, 5)}
                ]
                """.trimIndent(),
            ).phases

        assertEquals(
            listOf(PhaseProgress.Started, PhaseProgress.NotStarted, PhaseProgress.Started, PhaseProgress.Finished),
            phases.map { it.progress },
        )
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
}
