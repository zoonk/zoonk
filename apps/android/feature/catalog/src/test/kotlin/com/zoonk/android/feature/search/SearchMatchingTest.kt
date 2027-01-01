package com.zoonk.android.feature.search

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class SearchMatchingTest {
    @Test
    fun matchingIgnoresAccentsAndCase() {
        assertTrue(matchesSearch("ESTATISTICA", "Estatística"))
        assertFalse(matchesSearch("ば", "は"))
        assertFalse(matchesSearch("한구", "한국어"))
        assertTrue(matchesSearch("  ", "anything"))
        assertFalse(matchesSearch("plan", "Today"))
    }
}
