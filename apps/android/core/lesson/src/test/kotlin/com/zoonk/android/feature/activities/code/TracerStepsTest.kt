package com.zoonk.android.feature.activities.code

import com.zoonk.android.feature.activities.assignmentAnswer
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import com.zoonk.api.models.PlayableLibraryStepActivityContentCodeTracerFieldsPausesInner as Pause
import com.zoonk.api.models.PlayableLibraryStepActivityContentCodeTracerFieldsTraceInner as TraceStep
import com.zoonk.api.models.PlayableLibraryStepActivityContentCodeTracerFieldsTraceInnerValuesInner as Traced
import com.zoonk.api.models.PlayableLibraryStepActivityContentCodeTracerFieldsTraceInnerValuesInnerValue as TraceValue

// Main's `tracer-steps.test.ts`.
class TracerStepsTest {
    private fun step(
        line: Long,
        vararg values: Pair<String, Double>,
    ) = TraceStep(line, values.map { (name, value) -> Traced(name, TraceValue.DoubleValue(value)) })

    private val trace =
        listOf(
            step(1, "lo" to 0.0, "hi" to 7.0),
            step(3, "lo" to 0.0, "mid" to 3.0),
            step(3, "lo" to 4.0, "mid" to 5.0),
            step(3, "lo" to 6.0, "mid" to 6.0),
        )

    private fun pause(step: Long) = Pause(options = emptyList(), question = "?", step = step, variable = "mid")

    @Test
    fun carriesAValueForwardUntilAStepChangesItAndMarksTheChange() {
        assertEquals(
            listOf(
                WatchedValue("lo", value = "4", previous = "0", changed = true),
                WatchedValue("hi", value = "7", previous = "7", changed = false),
                WatchedValue("mid", value = "5", previous = "3", changed = true),
            ),
            watchedValues(2, trace, listOf("lo", "hi", "mid")),
        )
    }

    @Test
    fun hasNoValuesBeforeTheFirstStepAndNothingChangedOnIt() {
        assertEquals(listOf(WatchedValue("lo", null, null, changed = false)), watchedValues(-1, trace, listOf("lo")))
        assertEquals(listOf(WatchedValue("mid", null, null, changed = false)), watchedValues(0, trace, listOf("mid")))
    }

    @Test
    fun stopsSteppingIntoAPausedStepUntilTheresAPrediction() {
        val pauses = listOf(pause(3))

        assertEquals(IndexedValue(0, pauses[0]), blockingPause(pauses, emptyMap(), 2))
        assertNull(blockingPause(pauses, mapOf("0" to "b"), 2))
        assertNull(blockingPause(pauses, emptyMap(), 1))
    }

    @Test
    fun startsBeforeTheFirstLineWhenTheFirstLineItselfIsAPause() {
        assertEquals(0, firstStep(listOf(pause(3)), input = emptyList(), readByStep = listOf(0, 0)))
        assertEquals(-1, firstStep(listOf(pause(0)), input = emptyList(), readByStep = listOf(0, 0)))
    }

    @Test
    fun startsBeforeTheFirstLineWhenThatLineReadsInputSoTheReadShows() {
        val input = listOf("tea", "3")

        assertEquals(-1, firstStep(listOf(pause(2)), input, readByStep = listOf(1, 2, 2)))
        assertEquals(0, firstStep(listOf(pause(2)), input = emptyList(), readByStep = listOf(1, 2, 2)))
        assertEquals(0, firstStep(listOf(pause(2)), input, readByStep = listOf(0, 1, 2)))
    }

    @Test
    fun answersOnceEveryPauseHasAPrediction() {
        val pauses = listOf(pause(1), pause(3))

        assertNull(tracerAnswer(pauses, mapOf("0" to "a")))
        assertEquals(assignmentAnswer(mapOf("0" to "a", "1" to "c")), tracerAnswer(pauses, mapOf("0" to "a", "1" to "c")))
    }

    @Test
    fun countsTheLinesEachStepReadAsCoreDoes() {
        val python = "name = input(\"Name: \")\nx = int(input ())\ny = obj.input()\nmyinput(1); a, b = input(), input()"
        assertEquals(listOf(1, 2, 2, 4, 5), inputReadByStep(python, "python", listOf(1, 2, 3, 4, 1), 9))

        val javascript = "const a = prompt();\nconst b = \$prompt() + window.prompt();\nconst c = prompt\u00A0()"
        assertEquals(listOf(1, 1, 2), inputReadByStep(javascript, "javascript", listOf(1, 2, 3), 9))

        val written = "name = input(\"Name: \")  # input() returns text\nprint(\"Call input() to read\")"
        assertEquals(listOf(1, 1), inputReadByStep(written, "python", listOf(1, 2), 9))
        assertEquals(listOf(1), inputReadByStep("const a = prompt(\"prompt() asks\"); // prompt()", "javascript", listOf(1), 9))
        // A prompt() past the last line returns null and reads nothing.
        assertEquals(listOf(1, 1), inputReadByStep("a = prompt()\nb = prompt()", "javascript", listOf(1, 2), 1))
    }

    @Test
    fun marksTheLinesReadBeforeAndAtTheStepOnScreen() {
        val read = InputLineState.Read
        val now = InputLineState.ReadNow
        val ahead = InputLineState.Unread
        val readByStep = listOf(1, 2, 2)

        assertEquals(listOf(ahead, ahead), inputLineStates(2, readByStep, step = -1))
        assertEquals(listOf(now, ahead), inputLineStates(2, readByStep, step = 0))
        assertEquals(listOf(read, now), inputLineStates(2, readByStep, step = 1))
        assertEquals(listOf(read, read), inputLineStates(2, readByStep, step = 2))
        // Stepping back takes the marks back with it.
        assertEquals(listOf(now, ahead), inputLineStates(2, readByStep, step = 0))
    }
}
