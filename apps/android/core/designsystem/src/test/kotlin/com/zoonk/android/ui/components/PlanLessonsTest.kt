package com.zoonk.android.ui.components

import org.junit.Assert.assertEquals
import org.junit.Test
import java.util.UUID

class PlanLessonsTest {
    private fun lesson(plan: LessonPlan) = ListedLesson(UUID.randomUUID(), "Lesson", 5, done = false, next = false, plan = plan)

    @Test
    fun theCountsDescribeThePlansLessons() {
        val planned = lesson(LessonPlan.Planned)
        val setAside = lesson(LessonPlan.SetAside)

        assertEquals(listOf(planned, setAside), listOf(planned, lesson(LessonPlan.NotPlanned), setAside).planLessons())
    }

    @Test
    fun aChapterThePlanLeavesOutCountsAllItsLessons() {
        val lessons = listOf(lesson(LessonPlan.NotPlanned), lesson(LessonPlan.NotPlanned))

        assertEquals(lessons, lessons.planLessons())
    }
}
