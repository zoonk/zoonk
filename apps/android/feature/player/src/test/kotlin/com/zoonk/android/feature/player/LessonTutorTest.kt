package com.zoonk.android.feature.player

import com.zoonk.android.feature.player.engine.LessonAction
import com.zoonk.android.feature.player.engine.LessonPlayerState
import com.zoonk.android.feature.player.engine.reduce
import com.zoonk.android.feature.player.engine.screen
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.toApi
import com.zoonk.android.feature.tutor.TutorQuote
import com.zoonk.android.feature.tutor.TutorScope
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class LessonTutorTest {
    private fun play(
        steps: List<LessonStep>,
        vararg actions: LessonAction,
    ): LessonPlayerState = actions.fold(LessonPlayerState.initial("lesson", steps, now = 0)) { state, action -> reduce(state, action, 0) }

    @Test
    fun aMissedAnswerIsWhatTheBuddyIsAskedAboutAndWordsTheAsk() {
        val wrong = LessonAnswer.Check("wrong")
        val state =
            play(
                listOf(explanationStep("intro"), checkStep("quiz")),
                LessonAction.Continue,
                LessonAction.SelectAnswer("quiz", wrong),
                LessonAction.CheckResolved("quiz", stepResult(false), counts = true),
            )

        assertEquals(TutorScope.Answer("lesson", "quiz", 2, wrong.toApi()!!), state.tutorScope(state.screen()))
        assertEquals(TutorQuote("What is a cloud made of?", WRONG_OPTION), state.tutorContext(state.screen()).quote)
        assertTrue(state.showsMiss(state.screen()))
    }

    @Test
    fun aHooksWrongGuessIsNoMiss() {
        val state =
            play(
                listOf(hookGuessStep("hook"), explanationStep("next")),
                LessonAction.SelectAnswer("hook", LessonAnswer.Hook("yes")),
                LessonAction.CheckResolved("hook", stepResult(false), counts = false),
            )

        assertEquals(TutorScope.Step("lesson", "hook", 1), state.tutorScope(state.screen()))
        assertEquals(TutorQuote("Guess?"), state.tutorContext(state.screen()).quote)
        assertFalse(state.showsMiss(state.screen()))
    }

    @Test
    fun theQuoteUsesTheCheckedWordsOnlyWhileFeedbackShows() {
        val picked = play(listOf(typedAnswerStep("step")), LessonAction.SelectAnswer("step", LessonAnswer.Typed("draft")))
        assertEquals(TutorQuote("Why a cloud?"), picked.tutorContext(picked.screen()).quote)
        val checked = reduce(picked, LessonAction.CheckResolved("step", stepResult(false).copy(answerText = "**cloud**"), counts = true), 0)
        assertEquals(TutorQuote("Why a cloud?", "**cloud**", written = true), checked.tutorContext(checked.screen()).quote)
    }

    @Test
    fun aRecordingQuotesItsTranscriptEvenWithoutATypedAnswer() {
        val transcript = "Tengo `hambre`"
        val checked =
            play(
                listOf(spokenStep("step")),
                LessonAction.CheckResolved("step", stepResult(true).copy(answerText = transcript), counts = true),
            )
        assertEquals(TutorQuote("Say that you're hungry", transcript, written = true), checked.tutorContext(checked.screen()).quote)
    }
}
