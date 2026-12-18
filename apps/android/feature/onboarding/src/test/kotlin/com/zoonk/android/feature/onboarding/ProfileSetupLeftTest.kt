package com.zoonk.android.feature.onboarding

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ProfileSetupLeftTest {
    @Test
    fun questionsAheadNeverHoldTodayOrThePlan() {
        assertEquals(OnboardingLeft.Reveal, setupView(listOf("purpose", "level", "plan"), planReady = true).left())
        assertNull(setupView(listOf("purpose", "level", "plan"), planReady = false).left())
        assertNull(setupView(listOf("plan"), planReady = true, planRevealed = true).left())
    }
}
