package com.zoonk.android.feature.wait

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Main's `usePressGuard`: a press meant for the controls that were there never lands on the ones that took their place. */
class PressGuardTest {
    @Test
    fun aTouchMadeAsTheStepChangedIsTheStepBeforesEvenWhenDeliveredLate() {
        val guard = PressGuard().apply { show("level", arrives = false, at = 0) }
        guard.show("purpose", arrives = false, at = 2_000)

        assertTrue(guard.ignoresTouch(downAt = 2_399))
        assertFalse(guard.ignoresTouch(downAt = 2_400))
        // A key or TalkBack is meant after a step the learner moved.
        assertFalse(guard.ignoresPress(at = 2_100))
    }

    @Test
    fun whatArrivesByItselfHoldsBackAnyPressForAMoment() {
        val guard = PressGuard().apply { show("question", arrives = false, at = 0) }
        guard.show("lesson-1", arrives = true, at = 5_000)

        assertTrue(guard.ignoresTouch(downAt = 4_900))
        assertTrue(guard.ignoresPress(at = 5_300))
        assertFalse(guard.ignoresPress(at = 5_400))
    }

    @Test
    fun theFirstShowAndTheSameControlsAgainHoldNothingBack() {
        val guard = PressGuard().apply { show("question", arrives = true, at = 1_000) }
        guard.show("question", arrives = true, at = 3_000)

        assertFalse(guard.ignoresTouch(downAt = 1_100))
        assertFalse(guard.ignoresPress(at = 3_100))
    }

    @Test
    fun aStepGuardHoldsBackOnlyTheTouchAfterATapThatMovedIt() {
        val guard = PressGuard(afterOwnPress = true).apply { show("level", arrives = false, at = 0) }
        guard.pressed()
        guard.show("purpose", arrives = false, at = 2_000)
        assertTrue(guard.ignoresTouch(downAt = 2_399))

        // A keyboard or TalkBack press moves on: no touch on the bar, so the next screen takes taps at once.
        guard.show("role", arrives = false, at = 2_050)
        assertFalse(guard.ignoresTouch(downAt = 2_100))
    }
}
