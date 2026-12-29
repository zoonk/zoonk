package com.zoonk.android.ui.richtext

import org.junit.Assert.assertEquals
import org.junit.Test

class SpacedWordsTest {
    @Test
    fun breaksASpacedJapaneseLineBetweenItsWordsAndOtherTextAsBefore() {
        assertEquals("わ|た|し|は ア|ン|ナ|で|す", keepWordsWhole("わたしは アンナです").replace("\u2060", "|"))
        assertEquals("こ|ん|に|ち|は (konnichiwa)", keepWordsWhole("こんにちは (konnichiwa)").replace("\u2060", "|"))

        listOf("わたしはアンナです", "Kako ste?", "커피 한 잔").forEach { assertEquals(it, keepWordsWhole(it)) }
    }
}
