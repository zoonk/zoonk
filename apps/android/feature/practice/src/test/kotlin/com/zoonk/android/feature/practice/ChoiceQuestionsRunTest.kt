package com.zoonk.android.feature.practice

import androidx.activity.ComponentActivity
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.input.InputMode
import androidx.compose.ui.input.InputModeManager
import androidx.compose.ui.platform.LocalInputModeManager
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsFocused
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performCustomAccessibilityActionWithLabel
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.requestFocus
import androidx.compose.ui.text.style.LineBreak
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.feature.questions.Answer
import com.zoonk.android.feature.questions.Question
import com.zoonk.android.feature.questions.QuestionFormat
import com.zoonk.android.feature.questions.TrueFalseWords
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.laidOutStyle
import com.zoonk.android.ui.theme.ZoonkTheme
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
class ChoiceQuestionsRunTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    private lateinit var inputMode: InputModeManager
    private var answered by mutableIntStateOf(0)
    private var pending by mutableStateOf(false)
    private var presses = 0
    private val answers = mutableListOf<Answer>()

    private fun show(
        hint: String? = null,
        questions: List<Question> = listOf(QUESTION),
    ) {
        rule.setContent {
            ZoonkTheme {
                inputMode = LocalInputModeManager.current
                ChoiceQuestionsRun(
                    title = "Test out",
                    questions = questions,
                    answered = answered,
                    words = TrueFalseWords.TrueFalse,
                    app = AppContainer.preview(rule.activity),
                    screen = "test-out",
                    pending = pending,
                    failures = 0,
                    onAnswer = { _, answer ->
                        presses++
                        answers += answer
                    },
                    onSend = { presses++ },
                    onClose = {},
                    hint = { hint },
                )
            }
        }
    }

    private fun sendingTheAnswers() {
        answered = 1
        pending = true
        rule.waitForIdle()
    }

    /** A hint is a sentence, so it wraps as every sentence does, with the normal rules. */
    @Config(qualifiers = "ja")
    @Test
    fun aHintWrapsByTheNormalRules() {
        show(hint = "惑星はどれですか")

        assertNotEquals(LineBreak.Strictness.Strict, rule.laidOutStyle("惑星").lineBreak.strictness)
    }

    @Test
    fun onlyFinishSpinsWhileTheAnswersItSentGoOutAndNotSureKeepsFocus() {
        show()
        rule.onNodeWithText("Mars").performClick()
        rule.onNodeWithText(appString(R.string.practice_finish)).performClick()
        rule.runOnIdle { assertTrue(inputMode.requestInputMode(InputMode.Keyboard)) }
        rule.onNodeWithText(appString(R.string.questions_dont_know_yet)).requestFocus().assertIsFocused()

        sendingTheAnswers()

        rule
            .onNodeWithText(appString(R.string.questions_dont_know_yet))
            .assertIsFocused()
            .assertIsNotEnabled()
            .performClick()
        rule.assertOnlySpinnerOver(appString(R.string.practice_finish))
        assertEquals(1, presses)
    }

    @Test
    fun onlyNotSureSpinsWhileTheAnswersItSentGoOutAndFinishKeepsFocus() {
        show()
        rule.onNodeWithText("Mars").performClick()
        rule.onNodeWithText(appString(R.string.questions_dont_know_yet)).performClick()
        rule.runOnIdle { assertTrue(inputMode.requestInputMode(InputMode.Keyboard)) }
        rule.onNodeWithText(appString(R.string.practice_finish)).requestFocus().assertIsFocused()

        sendingTheAnswers()

        rule
            .onNodeWithText(appString(R.string.practice_finish))
            .assertIsFocused()
            .assertIsNotEnabled()
            .performClick()
        rule.assertOnlySpinnerOver(appString(R.string.questions_dont_know_yet))
        assertEquals(1, presses)
    }

    /** A chapter test's order can go as shown and goes as the learner moved it; its match waits for every pair, as main's run does. */
    @OptIn(ExperimentalTestApi::class)
    @Test
    fun aTestsOrderAndMatchQuestionsSendWhatTheLearnerMade() {
        show(questions = listOf(ORDER, MATCH))
        rule.onNodeWithText(appString(R.string.practice_next)).assertIsEnabled()
        rule.onNodeWithText("Boil the water").performCustomAccessibilityActionWithLabel(appString(R.string.activities_sortable_move_down))
        rule.onNodeWithText(appString(R.string.practice_next)).performClick()
        answered = 1
        rule.waitForIdle()

        listOf("Paris", "France", "Rome", "Italy", "Berlin", "Germany").forEach { tapCard(it) }
        rule.onNodeWithText(appString(R.string.practice_finish)).assertIsNotEnabled()
        listOf("Madrid", "Spain").forEach { tapCard(it) }
        rule.onNodeWithText(appString(R.string.practice_finish)).assertIsEnabled().performClick()

        assertEquals(listOf(Answer.Order(listOf(1, 0, 2, 3)), Answer.Matches(listOf(1, 3, 2, 0))), answers)
    }

    private fun tapCard(text: String) {
        rule.onNode(hasClickAction() and hasText(text)).performScrollTo().performClick()
    }

    private companion object {
        val QUESTION =
            Question("00000000-0000-4000-8000-000000000001", QuestionFormat.MultipleChoice, "Which is a planet?", listOf("Mars", "Moon"))
        val ORDER =
            Question(
                "00000000-0000-4000-8000-000000000002",
                QuestionFormat.Order,
                "Put the steps in order",
                listOf("Boil the water", "Add the tea", "Let it steep", "Pour the cup"),
            )
        val MATCH =
            Question(
                "00000000-0000-4000-8000-000000000003",
                QuestionFormat.MatchPairs,
                "Match each capital to its country",
                left = listOf("Paris", "Rome", "Berlin", "Madrid"),
                right = listOf("Spain", "France", "Germany", "Italy"),
            )
    }
}
