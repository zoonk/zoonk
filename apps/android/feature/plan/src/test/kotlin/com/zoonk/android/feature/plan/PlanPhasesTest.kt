package com.zoonk.android.feature.plan

import com.zoonk.api.models.LearnerSummaryGoal
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate
import java.util.Locale

class PlanPhasesTest {
    private val plan = learnPlan()

    @Test
    fun aPhaseIsWeighedByItsDaysCountingBothEnds() {
        assertEquals(14f, plan.phases[0].weight())
        assertEquals(27f, plan.phases[1].weight())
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

    @Test
    fun studyDaysReadAsEveryDayARunOrAList() {
        assertEquals("every", studyDaysText(List(7) { 20 }, Locale.ENGLISH, everyDay = "every"))
        assertEquals("Mon – Fri", studyDaysText(listOf(0, 20, 20, 20, 20, 20, 0), Locale.ENGLISH))
        assertEquals("Mon, Wed, Sun", studyDaysText(listOf(20, 20, 0, 20, 0, 0, 0), Locale.ENGLISH))
    }
}
