package com.zoonk.android.feature.player.drawing

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class EndingsPlayTest {
    private val homes = listOf("ana" to "steep", "beto" to "flat", "carla" to "steep")

    private fun after(vararg taps: String) =
        taps.fold(EndingsPlay(homes, BoardProgress.NothingTapped)) { play, tap -> play.tap(tap) ?: play }

    @Test
    fun theLessonCountsWhereEachWasTappedFirst() {
        val done = after("steep", "steep", "flat", "steep")

        assertTrue(done.isDone)
        assertEquals(mapOf("ana" to "steep", "beto" to "steep", "carla" to "steep"), done.made.firstTaps)
        assertEquals(listOf(0, 2), done.landedOn("steep"))
    }

    @Test
    fun aMissStaysMarkedUntilTheItemLands() {
        assertEquals(listOf("flat"), after("flat").missed)
        assertNull(after("flat").tap("flat"))
        assertEquals(emptyList<String>(), after("flat", "steep").missed)
        assertEquals(1, after("flat", "steep").landed)
    }

    @Test
    fun aBoardThatsDoneTakesNoMoreTaps() {
        assertNull(EndingsPlay.done(homes).tap("flat"))
    }
}
