package com.zoonk.android.feature.onboarding.setup

import com.zoonk.android.data.GenerationRun
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ScheduleRulesTest {
    @Test
    fun findKeepsTheWeekendsOwnTimeEvenWhenItEqualsTheWeekdayPick() {
        assertEquals(StudyWeek(EVERY_DAY, 60), findWeek(EVERY_DAY, 60))
        assertEquals(StudyWeek(EVERY_DAY), studyWeek(EVERY_DAY, 60, 60))
        assertEquals(StudyWeek(listOf(1, 6), 60), studyWeek(listOf(1, 6), 30, 60))
    }

    private val building = GenerationRun(GenerationRun.Status.Following)
    private val done = GenerationRun(GenerationRun.Status.Ready)

    @Test
    fun beforeThePlansFirstAnswerTheViewDecidesEvenOnceTheRunIsDone() {
        assertTrue(waitsForPlan(PlanGate(ready = false, readingNotice = false), answered = false, run = done))
        assertFalse(waitsForPlan(PlanGate(ready = true, readingNotice = false), answered = false, run = building))
    }

    @Test
    fun afterItARunThatsDoneLeavesTheQuestionToSayThePlanIsStillWorkingTheTimeOut() {
        val notReady = PlanGate(ready = false, readingNotice = false)

        assertTrue(waitsForPlan(notReady, answered = true, run = building))
        assertFalse(waitsForPlan(notReady, answered = true, run = done))
        assertTrue(waitsForPlan(PlanGate(ready = false, readingNotice = true), answered = true, run = done))
    }
}
