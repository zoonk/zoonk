package com.zoonk.android.feature.language

import org.junit.Assert.assertEquals
import org.junit.Test

class ChangedWordsTest {
    @Test
    fun marksOnlyTheWordsThatDiffer() {
        val cases =
            listOf(
                Triple(
                    "I live here",
                    "I've lived here",
                    listOf(ChangedPart("I live", true), ChangedPart(" here", false)) to
                        listOf(ChangedPart("I've lived", true), ChangedPart(" here", false)),
                ),
                Triple(
                    "Ich anrufe dich morgen",
                    "Ich rufe dich morgen an",
                    listOf(ChangedPart("Ich ", false), ChangedPart("anrufe", true), ChangedPart(" dich morgen", false)) to
                        listOf(
                            ChangedPart("Ich ", false),
                            ChangedPart("rufe", true),
                            ChangedPart(" dich morgen ", false),
                            ChangedPart("an", true),
                        ),
                ),
                Triple(
                    "Could you to help me?",
                    "Could you help me?",
                    listOf(ChangedPart("Could you ", false), ChangedPart("to", true), ChangedPart(" help me?", false)) to
                        listOf(ChangedPart("Could you help me?", false)),
                ),
                Triple(
                    "我吃饭了",
                    "我吃了饭",
                    listOf(ChangedPart("我吃饭", false), ChangedPart("了", true)) to
                        listOf(ChangedPart("我吃", false), ChangedPart("了", true), ChangedPart("饭", false)),
                ),
            )

        cases.forEach { (answer, correct, expected) -> assertEquals(answer, expected, changedWords(answer, correct)) }
    }
}
