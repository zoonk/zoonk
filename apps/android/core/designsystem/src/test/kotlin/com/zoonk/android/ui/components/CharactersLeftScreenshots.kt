package com.zoonk.android.ui.components

import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.placeCursorAtEnd
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.requestFocus
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.feature.onboarding.MAX_GOAL_LENGTH
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/**
 * Review screenshots of capped fields near and at their limit, written only on demand:
 * `./gradlew :core:designsystem:testDebugUnitTest --tests '*CharactersLeftScreenshots*' --rerun -Pzoonk.shots=<folder>`.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class CharactersLeftScreenshots {
    @get:Rule val compose = createAndroidComposeRule<ComponentActivity>()
    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    /** The number comes as the learner types: the box keeps its height and the words scroll up by its row. */
    @Test
    @Config(qualifiers = PHONE)
    fun goalBoxNearLimit() {
        val state = TextFieldState(text(MAX_GOAL_LENGTH - 137))
        typed("goal-box-near-limit-phone", state, MAX_GOAL_LENGTH - 37) {
            GoalBox(state = state, onSubmit = {})
        }
    }

    /** The buddy page's box, Build my plan at the end of the words: the number centers on it. */
    @Test
    @Config(qualifiers = PHONE)
    fun buddyGoalBoxNearLimit() {
        val state = TextFieldState(text(MAX_GOAL_LENGTH - 137))
        typed("buddy-goal-box-near-limit-phone", state, MAX_GOAL_LENGTH - 37) {
            GoalBox(state = state, onSubmit = {}, hiddenLabel = "What do you want to learn?")
        }
    }

    @Test
    @Config(qualifiers = PHONE)
    fun questionPanelNearLimit() {
        val state = TextFieldState(text(QUESTION_LIMIT - 112))
        typed("question-panel-near-limit-phone", state, QUESTION_LIMIT - 12) {
            QuestionPanel(
                state = state,
                onAsk = {},
                isAsking = false,
                label = "Ask a question",
                placeholder = "Ask anything",
                askLabel = "Ask",
                maxLength = QUESTION_LIMIT,
            )
        }
    }

    /** A field that opens already near its limit lays the number's row out from the start. */
    @Test
    @Config(qualifiers = PHONE)
    fun goalBoxOpensNearLimit() =
        capture("goal-box-opens-near-limit-phone") {
            GoalBox(state = rememberTextFieldState(text(MAX_GOAL_LENGTH - 37)), onSubmit = {})
        }

    @Test
    @Config(qualifiers = PHONE)
    fun fieldsAtAndNearLimit() =
        capture("fields-at-and-near-limit-phone") {
            OutlinedTextField(
                state = rememberTextFieldState(text(ANSWER_LIMIT)),
                maxLength = ANSWER_LIMIT,
                modifier = Modifier.fillMaxWidth(),
                label = "What would you like to learn about?",
                lineLimits = TextFieldLineLimits.MultiLine(minHeightInLines = 3),
            )
            OutlinedTextField(
                state = rememberTextFieldState("Pip the curious otter"),
                maxLength = NAME_LIMIT,
                modifier = Modifier.fillMaxWidth(),
                label = "Buddy name",
                lineLimits = TextFieldLineLimits.SingleLine,
            )
            OutlinedTextField(
                state = rememberTextFieldState(text(ANSWER_LIMIT - 30)),
                maxLength = ANSWER_LIMIT,
                modifier = Modifier.fillMaxWidth(),
                lineLimits = TextFieldLineLimits.MultiLine(minHeightInLines = 3),
                supportingText = { Text("Your words stay on this device until you send them.") },
            )
        }

    @Test
    @Config(qualifiers = PHONE)
    fun tallFieldAtLimit() =
        capture("tall-field-at-limit-phone") {
            OutlinedTextField(
                state = rememberTextFieldState(text(NAME_LIMIT)),
                maxLength = NAME_LIMIT,
                modifier = Modifier.fillMaxWidth().heightIn(min = 240.dp),
                label = "Your answer",
                colors = writingAreaColors(),
                lineLimits = TextFieldLineLimits.MultiLine(minHeightInLines = 6),
            )
        }

    /**
     * The same words typed into fields with and without the number: the right one's number comes as they're typed,
     * and its box keeps the left one's height, its words their width.
     */
    @Test
    @Config(qualifiers = PHONE)
    fun numberComesWithoutMovingTheBox() {
        val lengths = listOf(148, 163, 178)
        val states = lengths.map { length -> listOf(length * 2, length + 20).map { TextFieldState(text(length - 30)) to it } }
        compose.setContent {
            RenderFrame {
                states.forEach { row ->
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        row.forEach { (state, limit) ->
                            OutlinedTextField(
                                state = state,
                                maxLength = limit,
                                modifier = Modifier.weight(1f),
                                lineLimits = TextFieldLineLimits.MultiLine(),
                            )
                        }
                    }
                }
            }
        }
        compose.waitForIdle()
        states.zip(lengths).forEach { (row, length) -> row.forEach { (state, _) -> state.setTextAndPlaceCursorAtEnd(text(length)) } }
        write("number-comes-without-moving-phone")
    }

    private fun typed(
        name: String,
        state: TextFieldState,
        length: Int,
        content: @Composable () -> Unit,
    ) {
        compose.setContent { RenderFrame(content) }
        compose.waitForIdle()
        compose.onNode(hasSetTextAction()).requestFocus()
        compose.waitForIdle()
        state.edit {
            append(text(length).substring(this.length))
            placeCursorAtEnd()
        }
        write(name)
    }

    private fun capture(
        name: String,
        content: @Composable () -> Unit,
    ) {
        compose.setContent { RenderFrame(content) }
        write(name)
    }

    private fun write(name: String) {
        compose.waitForIdle()
        writeRender(File(folder, "$name.png"), compose.onRoot().captureRender().asAndroidBitmap())
    }
}

@Composable
private fun RenderFrame(content: @Composable () -> Unit) {
    ZoonkTheme {
        Surface {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(24.dp)) { content() }
        }
    }
}

private fun text(length: Int): String = WORDS.repeat(length / WORDS.length + 1).take(length)

private const val WORDS = "I want to understand how tides work and why the moon pulls the sea twice a day. "
private const val QUESTION_LIMIT = 500
private const val ANSWER_LIMIT = 200
private const val NAME_LIMIT = 30
private const val PHONE = "w411dp-h891dp-xxhdpi"
