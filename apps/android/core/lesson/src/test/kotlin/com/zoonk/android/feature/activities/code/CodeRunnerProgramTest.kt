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
    fun alignsNormalizedRowsIncludingABlankLineAndMarksEachDifferingSpanInUtf16() {
        val rows = outputRows(expected = " 3  \n\n🍎5x\n8\n9", output = "3\n\n🍎12x\n18\n")

        assertEquals(listOf(true, true, false, false, false), rows.map(OutputRow::matches))
        assertEquals(OutputDifference(expected = 2 until 3, output = 2 until 4), rows[2].difference)
        assertEquals(OutputDifference(expected = null, output = 0 until 1), rows[3].difference)
        assertEquals("9", rows[4].expected)
        assertNull(rows[4].output)
    }

    @Test
    fun tellsNoRunFromNothingPrintedAndKeepsExtraOutput() {
        assertNull(outputRows(expected = "a", output = null)[0].difference)
        assertEquals(0 until 1, outputRows(expected = "a", output = "")[0].difference?.expected)

        val extra = outputRows(expected = "a", output = "a\nb")[1]
        assertNull(extra.expected)
        assertFalse(extra.matches)
        assertEquals("b", extra.output)
    }

    @Test
    fun marksSupplementaryCharactersWithoutSplittingASurrogatePair() {
        assertEquals(OutputDifference(expected = 1..2, output = 1..2), outputRows(expected = "a😁b", output = "a😀b")[0].difference)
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
