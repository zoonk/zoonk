package com.zoonk.schools.attendance

import org.junit.Assert.assertEquals
import org.junit.Test

class RollMarksTest {
    @Test
    fun `a newer roll shows under the taps, and each tap says what the screen showed then`() {
        val old = mapOf("cai" to "ill")
        val first = emptyMap<String, Tap>().toSay(old + ("ana" to "away"), old)
        val taps = first.toSay(mapOf("ana" to "late"), old)

        // Meanwhile the office said that Bo is ill, and so is Ana.
        val newer = mapOf("ana" to "ill", "bo" to "ill", "cai" to "ill")
        assertEquals(mapOf("ana" to "late", "bo" to "ill"), newer.with(taps, Tap::now))
        assertEquals(mapOf("bo" to "ill", "cai" to "ill"), newer.with(taps, Tap::was))
    }
}
