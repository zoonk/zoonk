package com.zoonk.android.feature.player

import com.zoonk.android.feature.activities.ActivityFixtures
import com.zoonk.android.feature.activities.assignmentAnswer
import com.zoonk.android.feature.activities.linksAnswer
import com.zoonk.android.feature.player.engine.LessonPhase
import com.zoonk.android.feature.player.engine.LessonPlayerState
import com.zoonk.android.feature.player.language.ReplyFixtures
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.ui.components.VerdictReasonText
import com.zoonk.android.ui.components.verdictReason
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class LessonVerdictTest {
    @Test
    fun explainKeepsAcceptedRepliesAndFallsBackToTheLessonForAMissedOrUnknownTurn() {
        val (first, second) = ReplyFixtures.steps("japanese")
        val turns =
            listOf(
                ReplyFixtures.withAlternative(first, "コーヒー", "ください。"),
                ReplyFixtures.withAlternative(second, "アイス", "で。"),
            )
        val state =
            LessonPlayerState.initial("lesson", turns, now = 0).copy(
                position = 1,
                phase = LessonPhase.Feedback,
                answers = mapOf(first.id to LessonAnswer.Reply(listOf("コーヒーください")), second.id to LessonAnswer.Reply(listOf("アイス", "で"))),
                results = mapOf(first.id to stepResult(true), second.id to stepResult(true)),
            )
        val lines = checkNotNull(state.shownVerdict(false, false)).conversation
        assertEquals("コーヒーください。", lines[1].text)
        assertNull(lines[1].romanization)
        assertEquals("アイスで。", lines.last().text)

        val missed = state.copy(answers = state.answers - first.id, results = state.results + (second.id to stepResult(false)))
        val fallback = checkNotNull(missed.shownVerdict(false, false)).conversation
        assertEquals("コーヒーをください。", fallback[1].text)
        assertEquals("アイスでお願いします。", fallback.last().text)
    }

    @Test
    fun aRepeatedMissCountsItsCardOnceBeforeAndAfterReload() {
        val answers = listOf("a" to "a", "b" to "b", "c" to "c")
        val tried = linksAnswer(listOf("a" to "b", "a" to "c") + answers)
        val shown =
            ShownVerdict(
                ActivityFixtures.step("matchPairs"),
                LessonAnswer.Activity(tried),
                stepResult(false).copy(expected = ActivityFixtures.expected("matchPairs")),
                fixing = false,
            )
        val restored = assignmentAnswer(mapOf("a" to "b", "b" to "b", "c" to "c"))
        assertEquals(2 to 3, shown.verdictCount())
        assertEquals(shown.verdictCount(), shown.copy(answer = LessonAnswer.Activity(restored)).verdictCount())
        assertNull(shown.copy(result = shown.result.copy(isCorrect = true)).verdictCount())
    }

    @Test
    fun takesTheFirstSentenceOfALongReasonAndLeavesTheRestToExplain() {
        val feedback =
            "A photon's energy grows as its wavelength shrinks. " + "Violet has the shortest waves of these four colors. ".repeat(4)

        assertEquals(
            VerdictReasonText(more = true, reason = "A photon's energy grows as its wavelength shrinks."),
            verdictReason(feedback, "en"),
        )
    }

    @Test
    fun neverCutsASentenceInsideMathAndLeavesAListToExplain() {
        val math = "Since \$E = h \\cdot f. ${"x".repeat(200)}\$ holds, the energy grows."

        assertEquals(VerdictReasonText(more = true, reason = null), verdictReason(math, "en"))
        assertEquals(VerdictReasonText(more = true, reason = null), verdictReason("- one\n- two", "en"))
        assertEquals(VerdictReasonText(more = false, reason = null), verdictReason(null, "en"))
    }
}
