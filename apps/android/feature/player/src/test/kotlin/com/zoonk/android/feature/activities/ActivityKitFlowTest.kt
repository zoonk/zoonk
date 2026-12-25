package com.zoonk.android.feature.activities

import androidx.activity.ComponentActivity
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.assertHasClickAction
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performImeAction
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performSemanticsAction
import androidx.compose.ui.test.performTextReplacement
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.feature.player.LessonPlayerHarness
import com.zoonk.android.feature.player.checkResult
import com.zoonk.android.feature.player.runAnswerJson
import com.zoonk.android.ui.testing.appLocale
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.hasAppText
import com.zoonk.api.models.LessonStepAnswer
import com.zoonk.api.models.LessonStepAnswer.LessonStepAnswerActivityValue
import com.zoonk.api.models.LessonStepAnswerActivityAnswer.LessonStepAnswerActivityAnswerNumericValue
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject
import org.junit.Assert.assertEquals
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

    private fun shows(text: String) = rule.onNodeWithText(text, substring = true).performScrollTo().assertIsDisplayed()

    @Test
    fun aRhythmStartsFromTheBarUntilThereIsSomethingToCheck() {
        harness.play(listOf(ActivityFixtures.step("rhythmTapper")))
        rule.onNodeWithText(appString(R.string.activities_music_sound_check_start)).assertIsEnabled()

        tap(appString(R.string.activities_music_skip_for_now))

        rule.onNodeWithText(appString(R.string.activities_music_start_tapping)).assertIsEnabled()
        rule.onNodeWithText(appString(R.string.player_action_check)).assertDoesNotExist()
    }

    @Test
    fun aPartialCanvasComesBackAfterAndroidClosesTheAppInTheBackground() {
        val restoration = StateRestorationTester(rule)
        harness.play(listOf(ActivityFixtures.step("stepSolver")), restoration = restoration) {
            grade = { _, _ -> checkResult(true, expected = ActivityFixtures.expected("stepSolver")) }
        }
        tap("Take 25% off")

        harness.viewModel = harness.openAgain()
        restoration.emulateSavedInstanceStateRestore()

        rule.onNodeWithContentDescription(appString(R.string.activities_solver_step_of, 2, 2)).assertExists()
        rule.onNodeWithText(appString(R.string.player_action_check)).assertIsNotEnabled()
        tap("$45")
        rule.onNodeWithText(appString(R.string.player_action_check)).assertIsEnabled()
        harness.tap(appString(R.string.player_action_check))
        shows("You pay tax on what you pay.")
    }

    @Test
    fun aCanvasInALaterRoundComesBackWholeAfterAndroidClosesTheAppInTheBackground() {
        val restoration = StateRestorationTester(rule)
        harness.play(listOf(ActivityFixtures.step("stepSolver", id = ACTIVITY)), restoration = restoration) {
            grade = { _, _ -> checkResult(false, expected = ActivityFixtures.expected("stepSolver")) }
        }
        tap("Take 25% off")
        tap("$45")
        harness.tap(appString(R.string.player_action_check))
        harness.tap(appString(R.string.player_action_continue))
        tap("Take 25% off")

        // The server has the missed check, so the run it resumes is rebuilt from it.
        harness.api.runAnswers = "[${runAnswerJson(ACTIVITY, isCorrect = false)}]"
        harness.viewModel = harness.openAgain()
        restoration.emulateSavedInstanceStateRestore()

        rule.onNodeWithContentDescription(appString(R.string.activities_solver_step_of, 2, 2)).assertExists()
        rule.onNodeWithText(appString(R.string.player_action_check)).assertIsNotEnabled()
        tap("$45")
        rule.onNodeWithText(appString(R.string.player_action_check)).assertIsEnabled()
    }

    @Test
    fun aMissedChecksRetryStartsOverAfterAndroidClosesTheAppOnItsFeedback() {
        val restoration = StateRestorationTester(rule)
        harness.play(listOf(ActivityFixtures.step("stepSolver", id = ACTIVITY)), restoration = restoration) {
            grade = { _, _ -> checkResult(false, expected = ActivityFixtures.expected("stepSolver")) }
        }
        tap("Take 25% off")
        tap("$45")
        harness.tap(appString(R.string.player_action_check))

        harness.api.runAnswers = "[${runAnswerJson(ACTIVITY, isCorrect = false)}]"
        harness.viewModel = harness.openAgain()
        restoration.emulateSavedInstanceStateRestore()

        rule.onNodeWithContentDescription(appString(R.string.activities_solver_step_of, 1, 2)).assertExists()
        rule.onNodeWithText("Take 25% off").assertHasClickAction()
        rule.onNodeWithText(appString(R.string.player_action_check)).assertIsNotEnabled()
    }

    @Test
    fun doneSubmitsOnlyTheSolverStepsTheLearnerTook() {
        val check =
            buildJsonObject {
                put("kind", "numeric")
                put("question", "How much tax?")
                put("answer", 3.6)
                put("explanation", "Tax is 8% of $45.")
                putJsonObject("tolerance") {
                    put("kind", "absolute")
                    put("value", 0.01)
                }
            }
        harness.play(listOf(ActivityFixtures.step("stepSolver", check = check)))
        tap("Take 25% off")
        rule.onNode(hasSetTextAction()).performTextReplacement("4")
        rule.onNode(hasSetTextAction()).performImeAction()
        rule.waitForIdle()

        val submitted =
            harness.api.checks
                .single()
                .second.answer as LessonStepAnswerActivityValue
        val answer = submitted.value.answer as LessonStepAnswerActivityAnswerNumericValue
        assertEquals(mapOf("discount" to listOf("a")), answer.value.operations)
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

    @Test
    fun movingTheLineAfterTypingRoundsOnlyTheDisplayedCrossing() {
        val check =
            buildJsonObject {
                put("kind", "numeric")
                put("question", "How many eggs are sold at the new crossing?")
                put("output", "x")
                put("answer", 5.33)
                put("explanation", "Supply moves left.")
                putJsonObject("tolerance") {
                    put("kind", "absolute")
                    put("value", 0.01)
                }
            }
        harness.play(listOf(ActivityFixtures.step("lineCrossing", check = check)))
        val supply = rule.onNodeWithContentDescription(appString(R.string.activities_geometry_line_move, "Supply"))
        val field = rule.onNode(hasSetTextAction())
        field.performTextReplacement("6")
        supply.performSemanticsAction(SemanticsActions.SetProgress) { check(it(-2f)) }

        val decimal = DecimalFormatSymbols.getInstance(appLocale()).decimalSeparator
        rule.onNode(hasSetTextAction() and hasText("5${decimal}33")).assertExists()
        field.performImeAction()
        rule.waitUntil { harness.api.checks.isNotEmpty() }
        val submitted =
            harness.api.checks
                .single()
                .second.answer as LessonStepAnswer.LessonStepAnswerActivityValue
        assertEquals(numericAnswer(16.0 / 3), submitted.value.answer)
    }

    private companion object {
        const val ACTIVITY = "00000000-0000-4000-8000-000000000201"
    }
}

/** 251.6 as the learner types it, with their language's decimal separator. */
private val decimalAnswer get() = "251${DecimalFormatSymbols.getInstance(appLocale()).decimalSeparator}6"
