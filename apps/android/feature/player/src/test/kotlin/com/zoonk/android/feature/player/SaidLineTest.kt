package com.zoonk.android.feature.player

import androidx.activity.ComponentActivity
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.feature.audio.GradeOutcome
import com.zoonk.android.feature.audio.TakeRefusal
import com.zoonk.android.feature.audio.VoiceRecording
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.toLessonAnswer
import com.zoonk.android.ui.testing.appString
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

/** A line nobody could listen to: it's done, with no verdict, and the learner's own ear is the judge. */
@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp")
class SaidLineTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    @get:Rule
    val folder = TemporaryFolder()

    private val harness = LessonPlayerHarness(rule) { folder.newFolder() }
    private val state get() = requireNotNull(harness.viewModel.state.value)

    private fun say() = runBlocking { harness.viewModel.gradeSpoken(SAY, VoiceRecording(byteArrayOf(4, 2), 1_200)) }

    private fun assertSaidWithNoVerdict() {
        rule.onNodeWithContentDescription(appString(R.string.audio_say_again)).assertExists()
        listOf(R.string.player_verdict_unchecked, R.string.player_verdict_sample_answer, R.string.player_verdict_incorrect).forEach {
            rule.onNodeWithText(appString(it)).assertDoesNotExist()
        }
    }

    @Test
    fun aTakeNobodyCouldHearIsSavedOnceAsSaidAndCountsNeitherWay() {
        harness.play(listOf(spokenStep(SAY), checkStep(QUIZ), summaryStep("end"))) {
            spokenGrade = { throw ApiException(ApiError.Unavailable, TakeRefusal.UNHEARD, status = 409) }
        }

        assertEquals(GradeOutcome.Unheard, say())
        rule.waitForIdle()
        assertSaidWithNoVerdict()
        assertEquals(GradeOutcome.Obsolete, say())
        rule.waitUntil { harness.api.checks.isNotEmpty() }
        rule.waitForIdle()

        assertEquals(1, harness.api.openedRuns.size)
        assertEquals(
            listOf(SAY to LessonAnswer.Said),
            harness.api.checks.map { (stepId, input) -> stepId to input.answer.toLessonAnswer() },
        )
        assertFalse(SAY in state.firstVerdicts)

        rule.onNodeWithText(appString(R.string.player_action_continue)).performClick()
        rule.waitForIdle()
        assertEquals(QUIZ, state.currentStep?.id)
    }

    @Test
    fun aSaidLineIsNotAskedAgainWhenTheLessonComesBack() {
        harness.play(listOf(spokenStep(SAY), checkStep(QUIZ), summaryStep("end"))) {
            runAnswers = "[${runAnswerJson(SAY, isCorrect = false, answer = """{"kind":"said"}""", checked = false)}]"
        }

        assertEquals(QUIZ, state.currentStep?.id)
        assertEquals(listOf(SAY, QUIZ, "end"), state.queue)

        rule.onNodeWithContentDescription(appString(R.string.player_previous_screen)).performClick()
        rule.onNodeWithText("Tengo hambre").assertExists()
        assertSaidWithNoVerdict()
        rule.onNodeWithContentDescription(appString(R.string.listening_play)).assertDoesNotExist()
        rule.onNodeWithText(appString(R.string.audio_record)).assertDoesNotExist()
    }

    private companion object {
        const val SAY = "00000000-0000-4000-8000-000000000141"
        const val QUIZ = "00000000-0000-4000-8000-000000000142"
    }
}
