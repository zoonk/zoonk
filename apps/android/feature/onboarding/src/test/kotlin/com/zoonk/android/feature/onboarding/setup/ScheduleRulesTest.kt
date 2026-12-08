package com.zoonk.android.feature.onboarding.setup

import com.zoonk.android.data.GenerationRun
import com.zoonk.android.feature.onboarding.suggestionFor
import com.zoonk.api.models.PlanTimeToCover
import kotlinx.datetime.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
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

    @Test
    fun theTimeShowsAtOnceThenFollowsTheSuggestionAndKeepsTheLearnersOwn() {
        fun shown(
            first: PlanTimeToCover? = found(),
            found: PlanTimeToCover? = found(),
            picked: Int? = null,
            startsOnRecommended: Boolean = false,
        ) = shownMinutes(60, first, found, picked, startsOnRecommended)

        assertEquals(60, shown(first = null, found = null))
        assertEquals(35, shown())
        assertEquals(30, shown(found = found(recommended = 30)))
        assertEquals(35, shown(found = noSuggestion))
        assertEquals(90, shown(picked = 90))
        assertEquals(60, shown(first = noSuggestion))
        assertEquals(60, shown(startsOnRecommended = true))
    }

    @Test
    fun pickingTheSuggestionBackFollowsItAgainWhereItIsFollowed() {
        assertNull(pickedMinutes(found(), found(), 35, startsOnRecommended = false))
        assertEquals(30, pickedMinutes(found(), found(), 30, startsOnRecommended = false))
        assertEquals(35, pickedMinutes(noSuggestion, found(), 35, startsOnRecommended = false))
        assertEquals(35, pickedMinutes(found(), found(), 35, startsOnRecommended = true))
    }

    /** As the API answers: the suggestion follows from the two times. */
    private fun found(recommended: Long? = 35) =
        PlanTimeToCover(
            fittingDate = null,
            most = null,
            ready = true,
            recommendedMinutes = recommended,
            suggested = suggestionFor(recommended, null),
            targetDate = LocalDate(2028, 10, 29),
            targetDateNamedMonth = false,
        )

    private val noSuggestion = found(recommended = null)
}
