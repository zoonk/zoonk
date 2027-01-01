package com.zoonk.android.ui.code

import org.junit.Assert.assertEquals
import org.junit.Test

class CodeFoldsTest {
    @Test
    fun `keeps a step's lines and what's around them, and folds the rest of a long file`() {
        assertEquals(listOf(5..16, 28..55), listFolds(count = 55, marked = listOf(1..1, 20..24)))
    }

    @Test
    fun `folds nothing of a short file, of one about all of it, or to hide a line or two`() {
        assertEquals(emptyList<IntRange>(), listFolds(count = 18, marked = listOf(1..1)))
        assertEquals(emptyList<IntRange>(), listFolds(count = 55, marked = emptyList()))
        assertEquals(emptyList<IntRange>(), listFolds(count = 30, marked = listOf(6..25)))
    }
}
