package com.zoonk.android.feature.player.engine

import com.zoonk.android.feature.player.chartChallengeStep
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.stepResult
import com.zoonk.android.ui.components.TaskSegment
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ChallengeWalkTest {
    @Test
    fun takingTheShorterBranchClosesProgressAtItsLastDecision() {
        val start = LessonPlayerState.initial("lesson", listOf(chartChallengeStep("case")), 0)
        val deciding = reduce(start, LessonAction.Continue, 0)
        assertEquals(listOf(TaskSegment.Current, TaskSegment.Ahead), deciding.screen().segments)
        val picked = reduce(deciding, LessonAction.SelectAnswer("case", LessonAnswer.Challenge(listOf("park-c"))), 0)
        val result = reduce(picked, LessonAction.Continue, 0)
        assertEquals(listOf(TaskSegment.Wrong), result.screen().segments)
        assertTrue(result.screen().primary!!.isCheck)
        val ending = reduce(result, LessonAction.CheckResolved("case", stepResult(false), counts = true), 0)
        assertEquals(
            listOf("8 hours"),
            ending.challengeProgress
                ?.panels
                ?.flatMap { it.metrics }
                ?.map { it.value },
        )
    }

    @Test
    fun lookingBackKeepsThePendingPickAndLocksEarlierDecisions() {
        var state = LessonPlayerState.initial("lesson", listOf(chartChallengeStep("case")), 0)

        fun act(action: LessonAction) {
            state = reduce(state, action, 0)
        }

        act(LessonAction.Continue)
        assertFalse(state.screen().primary!!.enabled)
        act(LessonAction.SelectAnswer("case", LessonAnswer.Challenge(listOf("fine-scan"))))
        act(LessonAction.Continue)
        assertEquals(listOf(TaskSegment.Right, TaskSegment.Ahead), state.screen().segments)
        act(LessonAction.Continue)
        val pending = LessonAnswer.Challenge(listOf("fine-scan", "park-c-anyway"))
        act(LessonAction.SelectAnswer("case", pending))
        repeat(3) { act(LessonAction.GoBack) }
        assertEquals(0, state.challengeProgress?.screen)
        act(LessonAction.Continue)
        act(LessonAction.SelectAnswer("case", LessonAnswer.Challenge(listOf("park-a"))))
        assertEquals(pending, state.answers["case"])
        act(LessonAction.Continue)
        assertEquals("fine-scan", state.challengeProgress?.result?.id)
        assertTrue(state.reviewing)
        act(LessonAction.Continue)
        assertEquals("park-c-anyway", state.challengeProgress?.pick?.id)
        act(LessonAction.Continue)
        assertFalse(state.reviewing)
        assertEquals(listOf(TaskSegment.Right, TaskSegment.Almost), state.screen().segments)
        assertTrue(state.screen().primary!!.isCheck)
        act(LessonAction.CheckResolved("case", stepResult(false), counts = true))
        assertEquals("missed-peak", state.challengeProgress?.ending?.id)
        assertEquals(
            listOf("992 counts/s"),
            state.challengeProgress
                ?.panels
                ?.flatMap { it.metrics }
                ?.map { it.value },
        )
    }
}
