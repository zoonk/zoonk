package com.zoonk.android.feature.onboarding

import com.zoonk.android.feature.profile.profileQuestion
import com.zoonk.api.models.PathOnboardingStep
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ProfileSetupLeftTest {
    @Test
    fun optionalProfileStepsNeverLeaveSetupOwed() {
        val view = setupView(listOf("plan"))
        val profile = PathOnboardingStep.entries.filter { it.profileQuestion != null }
        assertFalse(view.copy(steps = profile + PathOnboardingStep.PLAN).questionsLeft)
        profile.forEach { assertFalse(view.copy(steps = listOf(it, PathOnboardingStep.PLAN)).questionsLeft) }
        assertTrue(view.copy(steps = profile + PathOnboardingStep.PURPOSE + PathOnboardingStep.PLAN).questionsLeft)
    }

    @Test
    fun aTestHalfDoneOwesItsQuestionsEvenWhenThePlanIsAlreadyMade() {
        assertEquals(OnboardingLeft.Questions, setupView(listOf("placement", "plan"), planReady = true).left())
        assertEquals(OnboardingLeft.Reveal, setupView(listOf("plan"), planReady = true).left())
        assertNull(setupView(listOf("plan"), planReady = true, planRevealed = true).left())
        assertNull(setupView(listOf("plan"), planReady = false).left())
    }
}
