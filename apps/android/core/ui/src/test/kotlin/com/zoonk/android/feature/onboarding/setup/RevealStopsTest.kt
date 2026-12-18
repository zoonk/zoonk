package com.zoonk.android.feature.onboarding.setup

import com.zoonk.android.feature.session.GoalNextView
import com.zoonk.android.feature.session.studyNext
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Test

/** Main's `reveal-stops.test.ts`: the reveal's rows never change in number while the learner looks at them. */
class RevealStopsTest {
    @Test
    fun keepsTheStopsFirstShownAndTakesEachOnesLatestState() {
        val full = studyNext("lesson-under-way")
        val (first, second) = full.block.stops
        val shown = full.copy(block = full.block.copy(stops = listOf(first, second.copy(writing = true))))

        val kept = keepShownStops(shown, full) as GoalNextView.Study

        assertEquals(listOf(first, second), kept.block.stops)
    }

    @Test
    fun startsTheLatestNextStopAmongTheShownOnesAndNoneOnceTheyreAllDone() {
        val full = studyNext("lesson-under-way")
        val (first, second) = full.block.stops
        val shown = full.copy(nextKey = first.key, block = full.block.copy(stops = listOf(first, second)))

        val moved = keepShownStops(shown, full.copy(nextKey = second.key))

        assertEquals(second.key, firstSet(moved)?.stop?.key)
        assertEquals(listOf(first.key, second.key), (moved as GoalNextView.Study).block.stops.map { it.key })
        assertNull(firstSet(keepShownStops(shown, full.copy(nextKey = null))))
    }

    @Test
    fun showsTheFirstBlockOnceOneArrivesAndKeepsItOverAReadWithoutOne() {
        val block = studyNext("lesson-under-way")
        val preparing = GoalNextView.Preparing(writing = false)

        assertSame(block, keepShownStops(preparing, block))
        assertSame(block, keepShownStops(block, preparing))
    }
}
