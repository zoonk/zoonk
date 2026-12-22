package com.zoonk.android.feature.player

import androidx.activity.ComponentActivity
import androidx.compose.ui.test.assertTextContains
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.window.testing.layout.WindowLayoutInfoPublisherRule
import com.zoonk.android.R
import com.zoonk.android.feature.tutor.TutorScope
import com.zoonk.android.ui.scaffold.closeBook
import com.zoonk.android.ui.scaffold.unfoldBook
import com.zoonk.android.ui.testing.appString
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp")
class LessonHelpTest {
    @get:Rule(order = 0)
    val folds = WindowLayoutInfoPublisherRule()

    @get:Rule(order = 1)
    val rule = createAndroidComposeRule<ComponentActivity>()

    @get:Rule(order = 2)
    val folder = TemporaryFolder()
    private val harness = LessonPlayerHarness(rule) { folder.newFolder() }
    private val steps = listOf(explanationStep("idea"), checkStep("quiz"))
    private val api get() = harness.tutorApi

    @Test
    fun askingForASimplerExplanationSendsOnceThroughRecreation() {
        val restore = StateRestorationTester(rule)
        harness.play(steps, restoration = restore, withTutor = true)
        harness.tap(appString(R.string.player_didnt_get_it))
        rule.waitForIdle()
        restore.emulateSavedInstanceStateRestore()
        rule.waitForIdle()
        rule.onNode(hasSetTextAction()).assertExists()
        assertEquals(listOf("simpler"), api.asked.map { it.suggestion })
        assertEquals(TutorScope.Step(LESSON_ID, "idea", 1), api.asked.single().scope)
    }

    @Test
    fun aSecondMissOffersASimplerDraftAboutTheCheckedAnswer() {
        harness.play(listOf(explanationStep("e", "s"), checkStep("q1", "s"), checkStep("q2", "s")), withTutor = true) {
            grade = { _, _ -> checkResult(isCorrect = false) }
        }
        repeat(2) {
            harness.tap(appString(R.string.player_action_continue))
            harness.tap(WRONG_OPTION)
            harness.tap(appString(R.string.player_action_check))
            rule.waitForIdle()
        }
        rule.onNodeWithContentDescription(appString(R.string.tutor_ask_answer, "Sam")).performClick()
        rule.onNode(hasSetTextAction()).assertTextContains("Explain it more simply")
        assertEquals(0, api.asked.size)
        rule.onNodeWithText(appString(R.string.tutor_suggest_walk_through)).assertExists()
        rule.onNodeWithContentDescription(appString(R.string.tutor_send)).performClick()
        rule.waitForIdle()
        assertEquals("simpler", api.asked.single().suggestion)
        assertEquals("q2", (api.asked.single().scope as TutorScope.Answer).stepId)
    }

    @Test
    fun acceptingAPauseOfferFillsTheDraftWithoutSending() {
        harness.play(steps, targetLanguage = "es", withTutor = true)
        rule.mainClock.advanceTimeBy(60000)
        harness.tap(appString(R.string.tutor_ask, "Sam"))
        rule.waitForIdle()
        rule.onNode(hasSetTextAction()).assertTextContains("Explain it more simply")
        assertEquals(0, api.asked.size)
    }

    @Test
    @Config(qualifiers = "w760dp-h890dp")
    fun foldingKeepsTheDraftAndOneConversation() {
        harness.play(steps, withTutor = true)
        rule.unfoldBook(folds)
        rule.onNode(hasSetTextAction()).performTextInput("Clouds?")
        rule.closeBook(folds)
        rule.onNode(hasSetTextAction()).assertDoesNotExist()
        rule.onNodeWithContentDescription(appString(R.string.tutor_ask_screen, "Sam")).performClick()
        rule.onNode(hasSetTextAction()).assertTextContains("Clouds?")
        rule.unfoldBook(folds)
        rule.onNode(hasSetTextAction()).assertTextContains("Clouds?")
        rule.closeBook(folds)
        rule.onNode(hasSetTextAction()).assertTextContains("Clouds?")
        harness.tap("Give me another example")
        rule.waitForIdle()
        assertEquals(listOf("example"), api.asked.map { it.suggestion })
        assertEquals(1, api.threadReads)
    }
}
