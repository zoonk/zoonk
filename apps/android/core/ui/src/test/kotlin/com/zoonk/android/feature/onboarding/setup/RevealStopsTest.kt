package com.zoonk.android.feature.onboarding.setup

import com.zoonk.android.feature.session.GoalNextView
import com.zoonk.android.feature.session.onSet
import org.junit.Assert.assertEquals
import org.junit.Assert.assertSame
import org.junit.Test

/** Main's `reveal-stops.test.ts`: the reveal's rows never change in number while the learner looks at them. */
class RevealStopsTest {
    @Test
    fun keepsTheStopsFirstShownAndTakesEachOnesLatestState() {
        val full = onSet("lesson-under-way")
        val (first, second) = full.set.stops
        val shown = full.copy(set = full.set.copy(stops = listOf(first, second.copy(writing = true))))

        val kept = keepShownStops(shown, full) as GoalNextView.OnSet

        assertEquals(listOf(first, second), kept.set.stops)
    }

    @Test
    fun showsTheFirstSetOnceOneArrivesAndKeepsItOverAReadWithoutOne() {
        val set = onSet("lesson-under-way")
        val preparing = GoalNextView.Preparing(writing = false)

        assertSame(set, keepShownStops(preparing, set))
        assertSame(set, keepShownStops(set, preparing))
    }
}
