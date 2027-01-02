package com.zoonk.android.feature.onboarding

import org.junit.Assert.assertEquals
import org.junit.Test

class PastedMaterialTest {
    @Test
    fun aShortPasteThatFitsStaysWords() {
        assertEquals(PastedMaterial.Inline, pastedMaterial("for my bio exam", selectionLength = 0, wordsLength = 40))
    }

    @Test
    fun aPasteOfAThousandCharactersIsText() {
        val pasted = "a".repeat(PASTE_AS_MATERIAL_LENGTH)
        assertEquals(PastedMaterial.Text(pasted), pastedMaterial(pasted, selectionLength = 0, wordsLength = 0))
        assertEquals(PastedMaterial.Inline, pastedMaterial(pasted.drop(1), selectionLength = 0, wordsLength = 0))
    }

    @Test
    fun aPasteThatWouldTakeTheWordsPastTheLimitIsTextUnlessItReplacesEnough() {
        val pasted = "b".repeat(500)
        assertEquals(PastedMaterial.Text(pasted), pastedMaterial(pasted, selectionLength = 0, wordsLength = MAX_GOAL_LENGTH - 499))
        assertEquals(PastedMaterial.Inline, pastedMaterial(pasted, selectionLength = 1, wordsLength = MAX_GOAL_LENGTH - 499))
    }

    @Test
    fun aLoneWebAddressIsALinkKeptWhole() {
        val url = "https://openstax.org/books/biology-2e/pages/1-introduction?utm=x#top"
        assertEquals(PastedMaterial.Link(url), pastedMaterial("  $url\n", selectionLength = 0, wordsLength = 0))
    }

    @Test
    fun aLinkSaysWhetherItFitsTheWordsWhole() {
        val url = "https://openstax.org/books/biology-2e"
        assertEquals(
            PastedMaterial.Link(url, fits = true),
            pastedMaterial(
                url,
                selectionLength = 0,
                wordsLength =
                    MAX_GOAL_LENGTH - url.length,
            ),
        )
        assertEquals(PastedMaterial.Link(url, fits = false), pastedMaterial(url, selectionLength = 0, wordsLength = MAX_GOAL_LENGTH - 2))
    }

    @Test
    fun anAddressInASentenceOrNotOnTheWebStaysWords() {
        assertEquals(PastedMaterial.Inline, pastedMaterial("read https://openstax.org first", selectionLength = 0, wordsLength = 0))
        assertEquals(PastedMaterial.Inline, pastedMaterial("ftp://files.example.com/notes", selectionLength = 0, wordsLength = 0))
        assertEquals(PastedMaterial.Inline, pastedMaterial("mailto:ana@example.com", selectionLength = 0, wordsLength = 0))
    }

    @Test
    fun blankSpaceIsNeverMaterial() {
        assertEquals(PastedMaterial.Inline, pastedMaterial(" ".repeat(1500), selectionLength = 0, wordsLength = 0))
    }

    @Test
    fun aPastedTextIsNamedByItsFirstLineWithWords() {
        assertEquals("BIO 110 — Introductory Biology", pastedTitle("\n  \n  BIO 110 — Introductory Biology \nWeek 1"))
    }

    @Test
    fun aPastedTextIsNamedByItsFirstLineWhateverEndsIt() {
        val title = "BIO 110 — Introductory Biology"
        listOf("\r\n", "\r", "\u2028", "\u2029", "\u0085", "\u000B").forEach { end ->
            assertEquals("ended by ${end.last().code}", title, pastedTitle("$title${end}Final exam: May 12$end Week 1"))
        }
    }

    @Test
    fun aLongFirstLineIsCutAtAWord() {
        val line = "Week one ".repeat(20).trim()
        val title = pastedTitle(line)
        assertEquals(true, title.length <= MAX_PASTED_TITLE_LENGTH)
        assertEquals(true, title.endsWith("one…"))
    }
}
