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
import com.zoonk.android.feature.audio.DisputeAnswer
import com.zoonk.android.feature.audio.VoiceRecording
import com.zoonk.android.feature.player.engine.hyperdriveStreak
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.ui.testing.appString
import com.zoonk.api.ApiJson
import com.zoonk.api.models.SpokenAnswerGrade
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

/**
 * "I said it right" on a lesson's wrong spoken verdict takes the miss back (its first verdict, the miss that ends a streak), keeps
 * the graded bytes only for its one ask, and the lesson's end waits for it; a take that already counted keeps its verdict.
 */
@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp")
class SpokenDisputeTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    @get:Rule
    val folder = TemporaryFolder()

    private val harness = LessonPlayerHarness(rule) { folder.newFolder() }
    private val viewModel get() = harness.viewModel
    private val state get() = requireNotNull(viewModel.state.value)
    private val audio = byteArrayOf(4, 2)

    private fun tap(text: String) = rule.onNodeWithText(text).performClick()

    private fun sayWrong(
        disputeId: String? = TAKE,
        steps: List<LessonStep> = listOf(spokenStep("say"), checkStep("quiz"), summaryStep("end")),
    ) {
        harness.play(steps) { spokenGrade = { wrongTake(disputeId) } }
        runBlocking { viewModel.gradeSpoken("say", VoiceRecording(audio, 1_200)) }
        rule.waitForIdle()
    }

    @Test
    fun sayingItWasRightTakesTheMissBackAndSendsTheGradedRecording() {
        sayWrong()
        assertEquals(false, state.firstVerdicts["say"])
        assertEquals(listOf("say"), state.misses.map { it.stepId })

        tap("I said it right")
        rule.waitUntil { state.results["say"]?.disputed == true }

        rule.onNodeWithText(appString(R.string.audio_not_counted)).assertExists()
        rule.onNodeWithText(appString(R.string.player_what_we_heard)).assertDoesNotExist()
        assertFalse("say" in state.firstVerdicts)
        assertTrue(state.misses.isEmpty())

        tap(appString(R.string.audio_send_recording))
        rule.onNodeWithText(appString(R.string.audio_recording_sent)).assertExists()
        assertEquals(listOf(java.util.UUID.fromString(TAKE)), harness.takesApi.disputes)
        assertArrayEquals(
            audio,
            harness.takesApi.recordings
                .single()
                .second,
        )

        tap(appString(R.string.player_action_continue))
        rule.waitForIdle()
        assertNull(viewModel.disputeFor("say"))
    }

    @Test
    fun aTakeThatAlreadyCountedKeepsItsVerdict() {
        harness.takesApi.dispute = { DisputeAnswer.Counted }
        sayWrong()

        tap("I said it right")
        rule.waitUntil { harness.takesApi.disputes.isNotEmpty() }
        rule.waitForIdle()

        rule.onNodeWithText("I said it right").assertDoesNotExist()
        rule.onNodeWithText(appString(R.string.player_verdict_almost)).assertExists()
        assertEquals(false, state.firstVerdicts["say"])
        assertFalse(state.results.getValue("say").disputed)
    }

    @Test
    fun aDisputeThatDidNotGetThroughGivesTheActionBack() {
        harness.takesApi.dispute = { throw ApiException(ApiError.Network) }
        sayWrong()

        tap("I said it right")
        rule.waitUntil { harness.takesApi.disputes.isNotEmpty() }
        rule.waitForIdle()

        rule.onNodeWithText("I said it right").assertExists()
        assertEquals(false, state.firstVerdicts["say"])
    }

    @Test
    fun aTakeWithNothingToDisputeOffersNoAction() {
        sayWrong(disputeId = null)

        rule.onNodeWithText(appString(R.string.player_verdict_almost)).assertExists()
        rule.onNodeWithText("I said it right").assertDoesNotExist()
    }

    @Test
    fun theLessonsEndWaitsForTheDispute() {
        val gate = CompletableDeferred<Unit>()
        harness.takesApi.dispute = {
            gate.await()
            DisputeAnswer.Disputed(recordingWanted = true)
        }
        sayWrong(steps = listOf(spokenStep("say"), summaryStep("end")))

        tap("I said it right")
        tap(appString(R.string.player_action_continue))
        tap(appString(R.string.player_action_continue))
        rule.waitForIdle()
        assertTrue(harness.api.completions.isEmpty())

        gate.complete(Unit)
        rule.waitUntil { harness.api.completions.isNotEmpty() }
        assertTrue(state.results.getValue("say").disputed)
        assertFalse("say" in state.firstVerdicts)
    }

    @Test
    fun theNextAnswerShowsItsVerdictBeforeTheDisputeSettlesButSavesAfterIt() {
        val gate = CompletableDeferred<Unit>()
        harness.takesApi.dispute = {
            gate.await()
            DisputeAnswer.Disputed(recordingWanted = false)
        }
        sayWrong()

        try {
            tap("I said it right")
            tap(appString(R.string.player_action_continue))
            tap(RIGHT_OPTION)
            tap(appString(R.string.player_action_check))
            rule.waitForIdle()
            assertTrue(state.results.getValue("quiz").isCorrect)
            assertTrue("The next answer must not count the disputed take", harness.api.checks.isEmpty())
        } finally {
            gate.complete(Unit)
        }

        rule.waitUntil { harness.api.checks.isNotEmpty() }
        assertEquals(
            "quiz",
            harness.api.checks
                .single()
                .first,
        )
        assertTrue(state.results.getValue("say").disputed)
    }

    @Test
    fun aTakeDisputedInAnEarlierSittingComesBackNotCountedAndBreaksNoStreak() {
        val first = "00000000-0000-4000-8000-000000000131"
        val second = "00000000-0000-4000-8000-000000000132"
        val say = "00000000-0000-4000-8000-000000000133"
        val last = "00000000-0000-4000-8000-000000000134"
        harness.play(listOf(checkStep(first), checkStep(second), spokenStep(say), checkStep(last), summaryStep("end"))) {
            runAnswers =
                listOf(
                    runAnswerJson(first, isCorrect = true, answer = """{"kind":"check","optionId":"right"}"""),
                    runAnswerJson(second, isCorrect = true, answer = """{"kind":"check","optionId":"right"}"""),
                    runAnswerJson(say, isCorrect = false, answerText = "Tengo ambre", disputed = true),
                ).joinToString(",", "[", "]")
        }

        assertFalse(say in state.firstVerdicts)
        assertTrue(state.results.getValue(say).disputed)

        tap(RIGHT_OPTION)
        tap(appString(R.string.player_action_check))
        rule.waitUntil { state.results.containsKey(last) }
        assertEquals(3, state.hyperdriveStreak(last))

        rule.onNodeWithContentDescription(appString(R.string.player_previous_screen)).performClick()
        rule.onNodeWithText(appString(R.string.audio_not_counted)).assertExists()
        rule.onNodeWithText("Tengo ambre").assertDoesNotExist()
        rule.onNodeWithText("I said it right").assertDoesNotExist()
    }

    private fun wrongTake(disputeId: String?): SpokenAnswerGrade =
        ApiJson.decodeFromString(
            SpokenAnswerGrade.serializer(),
            """
            {"attemptId":"$TAKE","disputeId":${disputeId?.let { "\"$it\"" } ?: "null"},"explanation":"Keep the h silent.",
             "isCorrect":false,"score":0.5,"transcript":"Tengo ambre","words":[],"wordsToPractice":[]}
            """.trimIndent(),
        )

    private companion object {
        const val TAKE = "00000000-0000-4000-8000-000000000042"
    }
}
