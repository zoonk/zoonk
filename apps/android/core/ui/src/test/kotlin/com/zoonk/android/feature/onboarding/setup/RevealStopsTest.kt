package com.zoonk.android.feature.onboarding.setup

import com.zoonk.android.feature.session.GoalNextView
import com.zoonk.android.feature.session.onSet
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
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
    fun startsTheLatestNextStopAmongTheShownOnesAndNoneOnceTheyreAllDone() {
        val full = onSet("lesson-under-way")
        val (first, second) = full.set.stops
        val shown = full.copy(nextKey = first.key, set = full.set.copy(stops = listOf(first, second)))

        val moved = keepShownStops(shown, full.copy(nextKey = second.key))

        assertEquals(second.key, firstSet(moved)?.stop?.key)
        assertEquals(listOf(first.key, second.key), (moved as GoalNextView.OnSet).set.stops.map { it.key })
        assertNull(firstSet(keepShownStops(shown, full.copy(nextKey = null))))
    }

    @Test
    fun showsTheFirstSetOnceOneArrivesAndKeepsItOverAReadWithoutOne() {
        val set = onSet("lesson-under-way")
        val preparing = GoalNextView.Preparing(writing = false)

        assertSame(set, keepShownStops(preparing, set))
        assertSame(set, keepShownStops(set, preparing))
    }
}
