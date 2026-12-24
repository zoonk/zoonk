package com.zoonk.schools.student.reading

import org.junit.Assert.assertEquals
import org.junit.Test

/** The schools' side answers with a word's number: counted another way, the wrong word lights up as a child reads. */
class TextWordsTest {
    @Test
    fun wordsAreCountedAcrossParagraphsAndMarksAloneAreNone() {
        val words = readParagraphs("“Olá!” — disse Ana.\nEla riu.\n\nO rio 3 subiu.")

        assertEquals(listOf(5, 4), words.map { it.size })
        assertEquals((0..8).toList(), words.flatten().map { it.index })
        assertEquals("“Olá!” — ", words[0][0].text)
        assertEquals("“Olá!” — disse Ana.\nEla riu.", words[0].joinToString("") { it.text })
    }
}
