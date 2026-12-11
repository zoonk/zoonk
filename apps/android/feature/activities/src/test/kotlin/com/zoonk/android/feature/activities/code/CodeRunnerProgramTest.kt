package com.zoonk.android.feature.activities.code

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import com.zoonk.api.models.PlayableLibraryStepActivityContentCodeRunnerFieldsMistakesInner as Mistake

// Main's `code-runner-program.test.ts`.
class CodeRunnerProgramTest {
    @Test
    fun replacesOnlyTheEditedLines() {
        val starter = "total = 0\nfor n in range(1, 100):\n    total += n\nprint(total)"

        assertEquals(
            "total = 0\nfor n in range(1, 101):\n    total += n\nprint(total)",
            programWithEdits(starter, mapOf(2 to "for n in range(1, 101):")),
        )
    }

    @Test
    fun ignoresTrailingSpacesAndBlankLinesLikeGrading() {
        assertTrue(sameOutput("5050\n", "5050"))
        assertTrue(sameOutput("a  \nb", "a\nb"))
        assertFalse(sameOutput("5050", "4950"))
    }

    @Test
    fun normalizesOutputWithJavaScriptsWhitespace() {
        assertEquals(
            listOf("a\r\nb", "x", "x \u0085\ny", "\u001C1\u001C"),
            listOf("a \t\r\nb\u00A0\n\n", "\uFEFF x \u2028", "x \u0085 \ny\t", "\u001C1\u001C").map(::normalizeProgramOutput),
        )
    }

    @Test
    fun findsTheFeedbackForTheOutputALikelyMistakePrints() {
        val mistakes = listOf(Mistake(feedback = "range stops before its end.", output = "4950"))

        assertEquals(mistakes[0], mistakeFor("4950\n", mistakes))
        assertNull(mistakeFor("5050\n", mistakes))
    }

    @Test
    fun marksOnlyTheTypoInTheVisibleTextAfterAnIgnoredBlankPrefix() {
        val output = "\r\n  A  \r\n😀comlpete"
        val expected = "A\n😀complete"
        val difference = checkNotNull(firstOutputDifference(output, expected))
        assertEquals("lp", output.substring(checkNotNull(difference.actual)))
        assertEquals("pl", expected.substring(checkNotNull(difference.expected)))
    }

    @Test
    fun marksTheMissingLineInExpectedAndSkipsBlankActualOutput() {
        assertEquals(OutputDifference(null, 2..7), firstOutputDifference("a", "a\nsecond"))
        assertNull(firstOutputDifference("a  \n", "a"))
        assertNull(firstOutputDifference("\n  ", "a"))
    }

    @Test
    fun marksSupplementaryCharactersWithoutSplittingASurrogatePair() {
        assertEquals(OutputDifference(1..2, 1..2), firstOutputDifference("a😀b", "a😁b"))
    }

    @Test
    fun blankLinesAtTheEndLeaveTheActivitysInput() {
        val activity = listOf("tea", "3")

        assertEquals(activity, inputLines("tea\n3", activity))
        assertEquals(activity, inputLines("tea\n3\n", activity))
        assertEquals(activity, inputLines("tea\n3\n\n", activity))
        assertEquals(listOf("tea", "", "3"), inputLines("tea\n\n3", activity))
        assertEquals(listOf("", "tea", "3"), inputLines("\ntea\n3", activity))
        assertEquals(listOf("tea", "3", " "), inputLines("tea\n3\n ", activity))
        assertEquals(listOf("tea"), inputLines("tea", activity))
        assertEquals(emptyList<String>(), inputLines("tea\n", emptyList()))
    }

    @Test
    fun cutsTheInputToWhatARunMaySend() {
        val activity = listOf("tea", "3")

        assertEquals(MAX_INPUT_LINES, inputLines(List(150) { "x" }.joinToString("\n"), activity).size)
        assertEquals(listOf("x".repeat(MAX_INPUT_LINE_LENGTH)), inputLines("x".repeat(1500), activity))
    }
}
