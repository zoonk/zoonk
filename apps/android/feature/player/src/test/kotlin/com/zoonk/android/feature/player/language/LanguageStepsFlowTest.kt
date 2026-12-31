package com.zoonk.android.feature.player.language

import androidx.activity.ComponentActivity
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.feature.audio.GradeOutcome
import com.zoonk.android.feature.audio.VoiceRecording
import com.zoonk.android.feature.audio.previewSpeech
import com.zoonk.android.feature.player.LessonPlayerHarness
import com.zoonk.android.feature.player.LocalLessonSpeech
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.steps.StepActions
import com.zoonk.android.feature.player.steps.StepPart
import com.zoonk.android.feature.player.summaryStep
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.ApiJson
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith

/** A learner answering each language screen, through the real player and what it sends to check. */
@RunWith(AndroidJUnit4::class)
class LanguageStepsFlowTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    @get:Rule
    val folder = TemporaryFolder()

    private val speech by lazy { AppContainer.preview(rule.activity).speech }
    private val harness = LessonPlayerHarness(rule) { folder.newFolder() }

    private fun play(steps: List<LessonStep>) = harness.play(steps, targetLanguage = "es", speech = speech)

    private fun tap(text: String) =
        rule
            .onAllNodesWithText(text)
            .onFirst()
            .performClick()

    private fun turnListeningOff() {
        rule.onNodeWithContentDescription(appString(R.string.player_screen_options)).performClick()
        tap(appString(R.string.player_cant_listen_now))
    }

    /** A card on the board, scrolled to as a learner would, since the board can reach under the bar. */
    private fun tapCard(text: String) =
        rule
            .onAllNodesWithText(text)
            .onFirst()
            .performScrollTo()
            .performClick()

    /** What the player sent for [stepId], as the API reads it. */
    private fun sent(stepId: String): JsonElement {
        rule.waitForIdle()
        val input =
            harness.api.checks
                .last { it.first == stepId }
                .second
        return Json.parseToJsonElement(ApiJson.encodeToString(input)).jsonObject.getValue("answer")
    }

    @Test
    fun aWrongPairCountsAndTheLastPairSendsEveryPairWithTheMistakesThenNamesTheMiss() {
        play(listOf(matchColumns("pairs"), summaryStep("end")))

        rule.onNodeWithText(appString(R.string.player_language_match_the_pairs)).assertIsDisplayed()
        tapCard("hola")
        tapCard("cat")
        // The first word stays picked after a miss, so its partner is one tap away, even while the miss still shows.
        tapCard("hello")
        tapCard("gato")
        tapCard("cat")

        assertEquals(
            Json.parseToJsonElement(
                """{"kind":"matchColumns","mistakes":1,"userPairs":[{"left":"hola","right":"hello"},{"left":"gato","right":"cat"}]}""",
            ),
            sent("pairs"),
        )
        tap(appString(R.string.verdict_explain))
        rule.onNodeWithText(appString(R.string.questions_match_first_tries)).assertExists()
        rule.onNodeWithText("hola → cat").assertExists()
    }

    @Test
    fun aSentenceThatIsItsOwnAnswerIsLeftOutOnceTheLearnerCantListen() {
        play(listOf(dictation("dictation"), listening("listening", "https://audio.zoonk.test/sentence.mp3")))
        rule.onNodeWithText(appString(R.string.player_language_what_do_you_hear)).assertExists()

        turnListeningOff()
        rule.waitForIdle()

        rule.onNodeWithContentDescription("Yo veo un gato.", substring = true).assertExists()
        rule.onNodeWithText("I see a cat.").assertDoesNotExist()
    }

    @Test
    fun turningListeningOffKeepsReadingTilesQuiet() {
        play(listOf(dictation("dictation"), reading("read", audioUrl = "https://audio.zoonk.test/un.mp3")))
        turnListeningOff()
        tap("un")
        rule.runOnIdle { assertNull(speech.playback.value) }
    }

    @Test
    fun turningListeningOffKeepsTranslationChoicesQuiet() {
        play(listOf(dictation("dictation"), translation("translate", audioUrl = "https://audio.zoonk.test/perro.mp3")))
        turnListeningOff()
        tap("perro")
        rule.runOnIdle { assertNull(speech.playback.value) }
    }

    @Test
    fun aSentenceCanBeCheckedFromItsFirstWord() {
        val read = reading("read", tileWords = mapOf("Yo" to "yo"))
        play(listOf(read, summaryStep("end")))

        tap("yo")
        tap(appString(R.string.player_action_check))

        assertEquals(Json.parseToJsonElement("""{"arrangedWords":["Yo"],"kind":"reading"}"""), sent("read"))
    }

    @Test
    fun aConversationsReplyIsSentAsAReply() {
        val turn = ReplyFixtures.steps("italian").first()
        play(listOf(turn, summaryStep("end")))

        tapCard("un")
        tapCard("biglietto")
        tap(appString(R.string.player_action_send))

        assertEquals(Json.parseToJsonElement("""{"arrangedWords":["Un","biglietto"],"kind":"reply"}"""), sent(turn.id))
    }

    @Test
    fun aSentenceBuiltBeforeTheAppClosedIsAnsweredAgainWhenItComesBack() {
        val restoration = StateRestorationTester(rule)
        var current by mutableStateOf<LessonAnswer?>(null)
        val actions =
            object : StepActions {
                override fun select(answer: LessonAnswer?) {
                    current = answer
                }

                override fun runPrimary() = Unit

                override fun dontKnow(stepId: String) = Unit

                override fun explainFirst() = Unit

                override val cantTalk = false

                override fun setCantTalk(chosen: Boolean) = Unit

                override val cantListen = false

                override fun setCantListen(chosen: Boolean) = Unit

                override suspend fun gradeSpoken(
                    stepId: String,
                    recording: VoiceRecording,
                ) = GradeOutcome.Failed

                override fun exampleLine(stepId: String) = null
            }
        val content = reading("read").content as StepContent.Language
        restoration.setContent {
            ZoonkTheme {
                CompositionLocalProvider(LocalLessonSpeech provides previewSpeech()) {
                    val language = rememberLessonLanguage("en", "es")
                    LanguageStepView(
                        content,
                        current,
                        result = null,
                        locked = false,
                        language = language,
                        actions = actions,
                        part = StepPart.Whole,
                    )
                }
            }
        }
        listOf("Yo", "veo", "un", "gato.").forEach(::tap)
        assertEquals(LessonAnswer.Reading(listOf("Yo", "veo", "un", "gato.")), current)

        // The process ends: the screen's saved words come back, the player's answer doesn't.
        current = null
        restoration.emulateSavedInstanceStateRestore()

        rule.waitForIdle()
        assertEquals(LessonAnswer.Reading(listOf("Yo", "veo", "un", "gato.")), current)
    }
}
