package com.zoonk.android.feature.plan

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PlanStagesTest {
    private val plan = learnPlan()

    @Test
    fun aStageMarkSaysHowFarItsOwnLessonsHaveCome() {
        val leftWithLessonsDone = stage(1, "upcoming", 3, 6)
        val untouched = stage(2, "upcoming", 0, 5)
        val thePlace = stage(3, "current", 0, 4)
        val done = stage(4, "done", 5, 5)
        val stages = plan(""""stages":[$leftWithLessonsDone,$untouched,$thePlace,$done]""").stages

        assertEquals(
            listOf(PlanStageProgress.Started, PlanStageProgress.NotStarted, PlanStageProgress.Started, PlanStageProgress.Finished),
            stages.map { it.progress },
        )
    }

    @Test
    fun thePlanIsReadAgainOnlyWhileTheCurrentStageIsBeingWritten() {
        val far = chapter(null, "Far", "upcoming", 0, 0, writing = true, far = true)

        assertTrue(plan.isStageBeingWritten)
        assertFalse(plan(""""stages":[${stage(1, "current", 0, 5, listOf(far))}]""").isStageBeingWritten)
    }
}
