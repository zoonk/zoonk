package com.zoonk.android.feature.pattern

import org.junit.Assert.assertEquals
import org.junit.Test

class ChangedWordsTest {
    @Test
    fun marksTheWordsBetweenWhatTheSentencesShareAtEachEnd() {
        assertEquals(
            ChangedWords("", "I live ", "here since 2020.") to ChangedWords("", "I've lived ", "here since 2020."),
            changedWords("I live here since 2020.", "I've lived here since 2020."),
        )
    }

    @Test
    fun keepsASharedStartAndEndAroundAOneWordChange() {
        assertEquals(
            ChangedWords("Eu comi dois ", "pão", "") to ChangedWords("Eu comi dois ", "pães", ""),
            changedWords("Eu comi dois pão", "Eu comi dois pães"),
        )
    }

    @Test
    fun comparesByCharacterWhenNeitherSentenceHasASpace() {
        assertEquals(
            ChangedWords("我吃", "", "饭") to ChangedWords("我吃", "了", "饭"),
            changedWords("我吃饭", "我吃了饭"),
        )
    }

    @Test
    fun keepsComparingByWordWhenOneSentenceHasASpace() {
        assertEquals(
            ChangedWords("", "我吃饭", "") to ChangedWords("", "我 吃了饭", ""),
            changedWords("我吃饭", "我 吃了饭"),
        )
    }
}
