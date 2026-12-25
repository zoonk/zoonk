package com.zoonk.android.feature.activities.code

import com.zoonk.android.R
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import com.zoonk.api.models.TutorActivityCodeRunnerFieldsMistakesInner as Mistake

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

        assertEquals(RunHint.Authored("range stops before its end."), runHint("5050", "4950\n", mistakes = mistakes))
        assertEquals(
            RunHint.Message(R.string.activities_code_hint_differs, listOf(1, "4951", "5050")),
            runHint("5050", "4951\n", mistakes = mistakes),
        )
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
    fun theExercisesFeedbackWinsEvenWhenTheInputWentUnread() {
        val mistakes = listOf(Mistake(feedback = "Read the name.", output = "Botella"))
        assertEquals(RunHint.Authored("Read the name."), runHint("Producto: Botella\nBotella", "Botella\n", listOf("Botella"), 0, mistakes))
        assertNull(runHint("Botella", "Botella", listOf("Botella"), 0, mistakes))
    }

    @Test
    fun pointsOutUnreadInputBeforeComparingLines() {
        assertEquals(
            RunHint.Message(R.string.activities_code_hint_input_not_read),
            runHint("Producto: Botella\nBotella", "Botella", listOf("Botella"), 0),
        )
        assertEquals(
            RunHint.Message(R.string.activities_code_hint_input_partly_read, listOf(1, 2)),
            runHint("a\nb", "a", listOf("x", "y"), 1),
        )
        assertEquals(
            RunHint.Message(R.string.activities_code_hint_spacing, listOf(1, "Producto:Botella", "Producto: Botella")),
            runHint("Producto: Botella\nBotella", "Producto:Botella\nBotella", listOf("Botella"), 1),
        )
    }

    @Test
    fun showsTheFirstDifferentLineUsingTheGradersWhitespaceRules() {
        val expected = "3\n5\n15\n8"
        assertEquals(RunHint.Message(R.string.activities_code_hint_decimal, listOf(2, "5.0", "5")), runHint(expected, "3\n5.0\n15\n8.0"))
        assertEquals(RunHint.Message(R.string.activities_code_hint_differs, listOf(3, "4", "15")), runHint(expected, "3\n5\n4\n8"))
        assertEquals(RunHint.Message(R.string.activities_code_hint_letter_case, listOf(1, "hola", "Hola")), runHint("Hola", "hola"))
        assertNull(runHint("x", "x"))
        assertNull(runHint("x\ny", "\nx \t\ny\n"))
        assertEquals(setOf(1, 3), matchingLines(expected, "3 \n5.0\n15\n8.0"))
    }

    @Test
    fun distinguishesBlankLinesFromMissingAndExtraLines() {
        assertEquals(RunHint.Message(R.string.activities_code_hint_missing, listOf(2, "b")), runHint("a\nb", "a"))
        assertEquals(RunHint.Message(R.string.activities_code_hint_extra, listOf(2, "b")), runHint("a", "a\nb"))
        assertEquals(RunHint.Message(R.string.activities_code_hint_blank, listOf(2, "b")), runHint("a\nb\nc", "a\n\nc"))
        assertEquals(RunHint.Message(R.string.activities_code_hint_should_be_blank, listOf(2, "b")), runHint("a\n\nc", "a\nb\nc"))
        assertEquals(RunHint.Message(R.string.activities_code_hint_missing_blank, listOf(2)), runHint("a\n\nc", "a"))
        assertEquals(RunHint.Message(R.string.activities_code_hint_extra_blank, listOf(2)), runHint("a", "a\n\nc"))
    }

    @Test
    fun comparesLetterCaseLineByLineAsJavaScriptLowercasesIt() {
        assertEquals(RunHint.Message(R.string.activities_code_hint_differs, listOf(1, "i", "İ")), runHint("İ", "i"))
        assertEquals(RunHint.Message(R.string.activities_code_hint_letter_case, listOf(1, "ος", "ΟΣ")), runHint("ΟΣ", "ος"))
    }

    @Test
    fun distinguishesAWholeNumberPrintedWithDecimalsFromOtherFormats() {
        assertEquals(RunHint.Message(R.string.activities_code_hint_decimal, listOf(1, "5.00", "5")), runHint("5", "5.00"))
        assertEquals(RunHint.Message(R.string.activities_code_hint_number_format, listOf(1, "5.50", "5.5")), runHint("5.5", "5.50"))
    }

    @Test
    fun keepsInlineCodeWholeWhenItShortensALongValue() {
        val prefix = "😀".repeat(59)
        assertEquals(
            RunHint.Message(R.string.activities_code_hint_differs, listOf(1, "$prefix'…", "a'b")),
            runHint("a`b", "$prefix`more"),
        )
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
