package com.zoonk.android.feature.pattern

import org.junit.Assert.assertEquals
import org.junit.Test

class ChangedWordsTest {
    @Test
    fun marksASwappedWordOnBothSides() {
        assertEquals(
            listOf(ChangedPart("I live", true), ChangedPart(" here", false)) to
                listOf(ChangedPart("I've lived", true), ChangedPart(" here", false)),
            changedWords("I live here", "I've lived here"),
        )
    }

    @Test
    fun marksOnlyTheWordsAReorderMoved() {
        assertEquals(
            listOf(ChangedPart("Ich ", false), ChangedPart("anrufe", true), ChangedPart(" dich morgen", false)) to
                listOf(
                    ChangedPart("Ich ", false),
                    ChangedPart("rufe", true),
                    ChangedPart(" dich morgen ", false),
                    ChangedPart("an", true),
                ),
            changedWords("Ich anrufe dich morgen", "Ich rufe dich morgen an"),
        )
    }

    @Test
    fun marksAnAddedWordOnItsSideAlone() {
        assertEquals(
            listOf(ChangedPart("Could you ", false), ChangedPart("to", true), ChangedPart(" help me?", false)) to
                listOf(ChangedPart("Could you help me?", false)),
            changedWords("Could you to help me?", "Could you help me?"),
        )
    }

    @Test
    fun comparesByCharacterWhenNeitherSentenceHasASpace() {
        assertEquals(
            listOf(ChangedPart("我吃饭", false), ChangedPart("了", true)) to
                listOf(ChangedPart("我吃", false), ChangedPart("了", true), ChangedPart("饭", false)),
            changedWords("我吃饭了", "我吃了饭"),
        )
    }

    @Test
    fun marksNothingInIdenticalSentences() {
        assertEquals(
            listOf(ChangedPart("Ich bin hier", false)) to listOf(ChangedPart("Ich bin hier", false)),
            changedWords("Ich bin hier", "Ich bin hier"),
        )
    }
}
