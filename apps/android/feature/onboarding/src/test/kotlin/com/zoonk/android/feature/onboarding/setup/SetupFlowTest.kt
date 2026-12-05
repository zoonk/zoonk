package com.zoonk.android.feature.onboarding.setup

import com.zoonk.api.models.OnboardingStep.BUDDY
import com.zoonk.api.models.OnboardingStep.FOLLOW_UPS
import com.zoonk.api.models.OnboardingStep.LEVEL
import com.zoonk.api.models.OnboardingStep.PURPOSE
import com.zoonk.api.models.OnboardingStep.REASON
import com.zoonk.api.models.OnboardingStep.SCHEDULE
import com.zoonk.api.models.OnboardingStep.TARGET_DATE
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class SetupFlowTest {
    private val onTime = SetupFlow(GOAL, SCHEDULE, listOf(PURPOSE, LEVEL, TARGET_DATE))

    @Test
    fun theDateOpenedFromTheTimeAndAnsweredComesBackWithBackGoingWhereItWentBefore() {
        val onDate = onTime.opening(TARGET_DATE)
        assertEquals(SetupFlow(GOAL, TARGET_DATE, listOf(PURPOSE, LEVEL, TARGET_DATE, SCHEDULE)), onDate)

        assertEquals(onTime, onDate.arriving(GOAL, TARGET_DATE, SCHEDULE))
    }

    @Test
    fun aQuestionTheNewDateRaisesComesFirstAndTheTimeAfterItKeepsItsBack() {
        val onFollowUps = onTime.opening(TARGET_DATE).arriving(GOAL, TARGET_DATE, FOLLOW_UPS)
        assertEquals(SetupFlow(GOAL, FOLLOW_UPS, listOf(PURPOSE, LEVEL, TARGET_DATE, SCHEDULE, TARGET_DATE)), onFollowUps)

        assertEquals(onTime, onFollowUps.arriving(GOAL, FOLLOW_UPS, SCHEDULE))
    }

    @Test
    fun aDateTheLearnerNeverSawOpensFromTheTimeAndAddsNothingToBack() {
        val noticeDated = SetupFlow(GOAL, SCHEDULE, listOf(LEVEL))

        assertEquals(noticeDated, noticeDated.opening(TARGET_DATE).arriving(GOAL, TARGET_DATE, SCHEDULE))
    }

    @Test
    fun answersThatMoveOnKeepEveryScreenBehind() {
        assertEquals(SetupFlow(GOAL, BUDDY, listOf(PURPOSE, LEVEL, TARGET_DATE, SCHEDULE)), onTime.arriving(GOAL, SCHEDULE, BUDDY))
    }

    @Test
    fun aMovedGoalDoesNotKeepTheLanguageQuestionInBack() {
        val language = SetupFlow(GOAL, com.zoonk.api.models.OnboardingStep.REASON)
        assertEquals(SetupFlow("exam", LEVEL), language.arriving("exam", com.zoonk.api.models.OnboardingStep.REASON, LEVEL))
    }

    @Test
    fun backReturnsToThePreviousProfileAnswer() {
        val work = com.zoonk.api.models.OnboardingStep.WORK
        val watch = com.zoonk.api.models.OnboardingStep.WATCH
        val support = com.zoonk.api.models.OnboardingStep.LEARNING_SUPPORT
        assertEquals(
            SetupFlow(GOAL, support, listOf(PURPOSE, LEVEL, work, watch)),
            SetupFlow(GOAL, SCHEDULE, listOf(PURPOSE, LEVEL, work, watch, support)).goingBack(),
        )
        assertEquals(SetupFlow(GOAL, work, listOf(PURPOSE, LEVEL)), SetupFlow(GOAL, watch, listOf(PURPOSE, LEVEL, work)).goingBack())
        assertEquals(SetupFlow(GOAL, work), SetupFlow(GOAL, watch, listOf(work)).goingBack())
        assertNull(SetupFlow(GOAL, work).goingBack())
    }

    private companion object {
        const val GOAL = "goal-1"
    }
}
