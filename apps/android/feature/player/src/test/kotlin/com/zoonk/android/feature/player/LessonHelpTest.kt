package com.zoonk.android.feature.player

import androidx.activity.ComponentActivity
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.assertTextContains
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasStateDescription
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
    private val offersHelp get() = hasStateDescription(appString(R.string.tutor_offer_simpler, "Sam"))

    @Test
    fun aSecondMissOffersHelpAndOneTapAsksAboutTheCheckedAnswer() {
        harness.play(listOf(explanationStep("e", "s"), checkStep("q1", "s"), checkStep("q2", "s")), withTutor = true) {
            grade = { _, _ -> checkResult(isCorrect = false) }
        }
        repeat(2) {
            harness.tap(appString(R.string.player_action_continue))
            harness.tap(WRONG_OPTION)
            harness.tap(appString(R.string.player_action_check))
            rule.waitForIdle()
        }
        val ask = rule.onNodeWithContentDescription(appString(R.string.tutor_ask_answer, "Sam"))
        ask.assert(offersHelp)
        ask.performClick()
        rule.onNodeWithText(appString(R.string.tutor_suggest_walk_through)).assertExists()
        assertEquals(0, api.asked.size)
        harness.tap("Explain it more simply")
        rule.waitForIdle()
        assertEquals("simpler", api.asked.single().suggestion)
        assertEquals("q2", (api.asked.single().scope as TutorScope.Answer).stepId)
    }

    @Test
    fun aLongPauseOnAnyTeachingScreenOffersHelp() {
        harness.play(steps, withTutor = true)
        val ask = rule.onNodeWithContentDescription(appString(R.string.tutor_ask_screen, "Sam"))
        ask.assert(!offersHelp)
        rule.mainClock.advanceTimeBy(60000)
        ask.assert(offersHelp)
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
