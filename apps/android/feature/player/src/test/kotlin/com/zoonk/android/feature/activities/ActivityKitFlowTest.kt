package com.zoonk.android.feature.activities

import androidx.activity.ComponentActivity
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performImeAction
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextReplacement
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.feature.player.LessonPlayerHarness
import com.zoonk.android.feature.player.checkResult
import com.zoonk.android.feature.player.runAnswerJson
import com.zoonk.android.ui.testing.appLocale
import com.zoonk.android.ui.testing.appPlural
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.hasAppText
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import java.text.DecimalFormatSymbols

/** Main's player tests for the kit's templates, played in the real player with core's expected end states. */
@RunWith(AndroidJUnit4::class)
class ActivityKitFlowTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    @get:Rule
    val folder = TemporaryFolder()

    private val harness = LessonPlayerHarness(rule) { folder.newFolder() }

    private fun tap(text: String) = rule.onNodeWithText(text).performScrollTo().performClick()

    private fun sort(vararg groups: String) = groups.forEach(::tap)

    @Test
    fun aPartialCanvasComesBackAfterAndroidClosesTheAppInTheBackground() {
        val restoration = StateRestorationTester(rule)
        harness.play(listOf(ActivityFixtures.step("categorize")), restoration = restoration)
        sort(SAME)

        harness.viewModel = harness.openAgain()
        restoration.emulateSavedInstanceStateRestore()

        rule.onNodeWithText(appPlural(R.plurals.activities_sorting_sorted_count, 1, 1, 3)).assertExists()
        rule.onNodeWithText(appString(R.string.player_action_check)).assertIsNotEnabled()
        sort(NEW, NEW)
        rule.onNodeWithText(appString(R.string.player_action_check)).assertIsEnabled()
    }

    @Test
    fun aCanvasInALaterRoundComesBackWholeAfterAndroidClosesTheAppInTheBackground() {
        val restoration = StateRestorationTester(rule)
        harness.play(listOf(ActivityFixtures.step("categorize", id = ACTIVITY)), restoration = restoration) {
            grade = { _, _ -> checkResult(false, expected = ActivityFixtures.expected("categorize")) }
        }
        sort(SAME, NEW, NEW)
        harness.tap(appString(R.string.player_action_check))
        harness.tap(appString(R.string.player_action_continue))
        sort(SAME)

        // The server has the missed check, so the run it resumes is rebuilt from it.
        harness.api.runAnswers = "[${runAnswerJson(ACTIVITY, isCorrect = false)}]"
        harness.viewModel = harness.openAgain()
        restoration.emulateSavedInstanceStateRestore()

        rule.onNodeWithText(appPlural(R.plurals.activities_sorting_sorted_count, 1, 1, 3)).assertExists()
        rule.onNodeWithText(appString(R.string.player_action_check)).assertIsNotEnabled()
        sort(NEW, NEW)
        rule.onNodeWithText(appString(R.string.player_action_check)).assertIsEnabled()
    }

    @Test
    fun aMissedChecksRetryStartsOverAfterAndroidClosesTheAppOnItsFeedback() {
        val restoration = StateRestorationTester(rule)
        harness.play(listOf(ActivityFixtures.step("categorize", id = ACTIVITY)), restoration = restoration) {
            grade = { _, _ -> checkResult(false, expected = ActivityFixtures.expected("categorize")) }
        }
        sort(SAME, NEW, NEW)
        harness.tap(appString(R.string.player_action_check))

        harness.api.runAnswers = "[${runAnswerJson(ACTIVITY, isCorrect = false)}]"
        harness.viewModel = harness.openAgain()
        restoration.emulateSavedInstanceStateRestore()

        rule.onNodeWithText(appPlural(R.plurals.activities_sorting_sorted_count, 0, 0, 3)).assertExists()
        rule.onNodeWithText(appString(R.string.player_action_check)).assertIsNotEnabled()
    }

    @Test
    fun theKeyboardsDoneChecksANumericAnswerAsMainsEnterDoes() {
        val calculator = "formulaModel.calculator"
        harness.play(listOf(ActivityFixtures.step(calculator))) {
            grade = { _, _ -> checkResult(false, expected = ActivityFixtures.expected(calculator), correctAnswer = "252") }
        }

        rule.onNode(hasSetTextAction()).performTextReplacement(decimalAnswer)
        rule.onNode(hasSetTextAction()).performImeAction()

        rule.onNodeWithText(decimalAnswer).assertExists()
        rule.onNode(hasAppText(R.string.questions_right_answer, "252")).assertExists()
    }

    private companion object {
        const val ACTIVITY = "00000000-0000-4000-8000-000000000201"
        const val NEW = "New substance"
        const val SAME = "Same substance"
    }
}

/** 251.6 as the learner types it, with their language's decimal separator. */
private val decimalAnswer get() = "251${DecimalFormatSymbols.getInstance(appLocale()).decimalSeparator}6"
