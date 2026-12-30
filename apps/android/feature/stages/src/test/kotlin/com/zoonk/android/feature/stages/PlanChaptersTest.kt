package com.zoonk.android.feature.stages

import com.zoonk.api.models.PathChapter
import org.junit.Assert.assertEquals
import org.junit.Test

class PlanChaptersTest {
    @Test
    fun aChapterSplitBetweenStagesOpensOnceAndCountsBothParts() {
        val first = stage(1, "done", 2, 2, listOf(chapter(GOAL, "Light", "done", 2, 2)))
        val second = stage(2, "current", 1, 3, listOf(chapter(GOAL, "Light", "current", 1, 3)))
        val plan = plan(""""stages":[$first,$second]""")
        val row = planChapters(plan.stages.flatMap { it.chapters }).single()

        assertEquals(GOAL, row.chapterId.toString())
        assertEquals(PathChapter.State.CURRENT, row.state)
        assertEquals(3L, row.lessonsDone)
        assertEquals(5L, row.lessonsTotal)
    }
}
