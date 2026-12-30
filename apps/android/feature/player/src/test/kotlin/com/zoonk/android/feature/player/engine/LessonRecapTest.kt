package com.zoonk.android.feature.player.engine

import com.zoonk.android.feature.player.checkStep
import com.zoonk.android.feature.player.explanationStep
import com.zoonk.android.feature.player.model.ExplanationStepContent
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.TextHook
import com.zoonk.android.feature.player.stepResult
import com.zoonk.api.ApiJson
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class LessonRecapTest {
    private val hook =
        LessonStep(
            "hook",
            null,
            StepContent.Fact(ApiJson.decodeFromString(TextHook.serializer(), """{"text":"Guess why.","variant":"text"}""")),
        )

    private val back = listOf("hook", "quiz", "first", "second", "quiz")

    private fun stateAt(
        steps: List<LessonStep>,
        queue: List<String>,
        position: Int,
        checked: Boolean = false,
    ): LessonPlayerState {
        val state = LessonPlayerState.initial("lesson", steps, now = 0).copy(queue = queue, position = position)
        return if (checked) state.copy(phase = LessonPhase.Feedback, results = mapOf(queue[position] to stepResult(false))) else state
    }

    private fun recapOf(
        written: List<LessonStep>,
        played: List<String>,
        checked: Boolean = false,
    ): String? {
        val steps = written.mapIndexed { position, step -> step.copy(position = position) }
        return stateAt(steps, queue = played, position = played.lastIndex, checked = checked).recap()?.id
    }

    @Test
    fun aQuestionMovedAheadOfItsExplanationsRecapsTheOneItWasWrittenAfterOnceRead() {
        val written = listOf(hook, explanationStep("first"), explanationStep("second"), checkStep("quiz"))

        assertNull(recapOf(written, listOf("hook", "quiz")))
        assertNull(recapOf(written, listOf("hook", "quiz"), checked = true))
        assertEquals("second", recapOf(written, back))
    }

    @Test
    fun aQuestionWrittenBeforeItsExplanationsRecapsTheOneAfterItOnceChecked() {
        val written = listOf(hook, checkStep("quiz"), explanationStep("first"), explanationStep("second"))
        val explainedFirst = listOf("hook", "first", "second", "quiz")

        assertNull(recapOf(written, listOf("hook", "quiz"), checked = true))
        assertNull(recapOf(written, back))
        assertEquals("first", recapOf(written, back, checked = true))
        assertNull(recapOf(written, explainedFirst))
        assertEquals("first", recapOf(written, explainedFirst, checked = true))
    }

    @Test
    fun aLanguageTipsLinesStayAwayUntilTheQuestionThatAsksForThemIsChecked() {
        val content =
            """{"text":"Kafu, molim vas","title":"Ordering politely","visual":null,"exampleLineSlot":null,
               "tip":{"language":"sr","steps":[{"parts":[{"text":"Kafu, molim vas"}],
               "text":"Add molim vas to an order.","translation":"A coffee, please"}]}}"""
        val tip = LessonStep("tip", null, StepContent.Explanation(ApiJson.decodeFromString(ExplanationStepContent.serializer(), content)))
        val written = listOf(tip, checkStep("quiz"))
        val played = listOf("tip", "quiz")

        assertNull(recapOf(written, played))
        assertEquals("tip", recapOf(written, played, checked = true))
    }

    @Test
    fun explainFirstKeepsTheScreenAQuestionWasWrittenAfter() {
        val written = listOf(explanationStep("first"), checkStep("quiz"), explanationStep("second"))

        assertEquals("first", recapOf(written, listOf("first", "second", "quiz")))
    }
}
