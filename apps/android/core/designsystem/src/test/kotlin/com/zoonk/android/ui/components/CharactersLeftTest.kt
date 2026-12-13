package com.zoonk.android.ui.components

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class CharactersLeftTest {
    @Test
    fun showsFromAFifthOfTheLimitLeftUpToOneHundred() {
        mapOf(2000 to 100, 200 to 40, 120 to 24, 30 to 6, 7 to 2).forEach { (limit, from) ->
            assertEquals("$limit at $from left", from, charactersLeft(limit - from, limit))
            assertNull("$limit at ${from + 1} left", charactersLeft(limit - from - 1, limit))
        }
    }

    @Test
    fun aValueAtOrOverTheLimitHasNoneLeft() {
        assertEquals(0, charactersLeft(120, 120))
        assertEquals(0, charactersLeft(130, 120))
    }
}
