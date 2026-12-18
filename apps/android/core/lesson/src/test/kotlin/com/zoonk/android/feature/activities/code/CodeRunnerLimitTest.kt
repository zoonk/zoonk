package com.zoonk.android.feature.activities.code

import androidx.activity.ComponentActivity
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performKeyInput
import androidx.compose.ui.test.pressKey
import androidx.compose.ui.test.requestFocus
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.MutationResult
import com.zoonk.android.feature.activities.ActivityPhase
import com.zoonk.android.feature.player.model.ActivityAnswer
import com.zoonk.android.ui.testing.appString
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

@OptIn(ExperimentalTestApi::class)
@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp")
class CodeRunnerLimitTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    private lateinit var runs: ScriptedCodeRuns

    private fun refuse(
        status: Int,
        code: String,
        details: String? = null,
    ) {
        runs =
            ScriptedCodeRuns(
                listOf(
                    CodeRunUpdate.Ended(MutationResult.Failed(ApiError.Unavailable, code, status, details?.let(Json::parseToJsonElement))),
                ),
            )
        rule.runJava(runs)
    }

    private fun pressEnterInTheLine() {
        rule.onNode(hasSetTextAction()).requestFocus().performKeyInput { pressKey(Key.Enter) }
        rule.waitForIdle()
    }

    @Test
    fun theDaysCeilingTurnsRunAndEnterOff() {
        refuse(429, "USAGE_LIMIT_REACHED", """{"limit":{"limit":300,"period":"day","resource":"codeRun","tier":"free"}}""")

        rule.onNodeWithText(appString(R.string.subscription_subscribe)).assertDoesNotExist()
        rule.onNodeWithText(appString(R.string.activities_code_run)).assertIsNotEnabled()
        pressEnterInTheLine()
        assertEquals(1, runs.requests.size)
    }

    @Test
    fun aShortBreakTurnsRunOffUntilItsWaitEnds() {
        refuse(429, "SLOW_DOWN", """{"retryAfterSeconds":30}""")

        rule.onNodeWithText(appString(R.string.activities_code_run)).assertIsNotEnabled()
        pressEnterInTheLine()
        assertEquals(1, runs.requests.size)

        rule.mainClock.advanceTimeBy(WAIT_MS)
        rule.waitForIdle()

        rule.onNodeWithText(appString(R.string.activities_code_run)).assertIsEnabled()
        rule.onNodeWithContentDescription(appString(R.string.limit_try_again_now)).assertExists()
        rule.onNodeWithText(appString(R.string.activities_code_run)).performClick()
        rule.waitForIdle()
        assertEquals(2, runs.requests.size)
    }

    /** Main's: once the learner asks for the Solution, its toggle covers the refused bar in the bar's room. */
    @Test
    fun theSolutionTakesTheRefusedBarsPlaceWithoutMovingTheOutput() {
        var phase by mutableStateOf(ActivityPhase.Answering)
        var answer by mutableStateOf<ActivityAnswer?>(null)
        runs =
            ScriptedCodeRuns(
                listOf(
                    CodeRunUpdate.Ended(
                        MutationResult.Failed(
                            ApiError.Unavailable,
                            "USAGE_LIMIT_REACHED",
                            402,
                            Json.parseToJsonElement("""{"limit":{"period":"day","tier":"free"}}"""),
                        ),
                    ),
                ),
            )
        rule.showCode(runs, JavaCodeRunner.content, phase = { phase }, answer = { answer })
        rule.onNodeWithText(appString(R.string.activities_code_run)).performClick()
        rule.waitForIdle()
        rule.onNodeWithText(appString(R.string.limit_label_runs), useUnmergedTree = true).assertExists()
        val output = rule.onNodeWithText(appString(R.string.activities_code_output))
        val expected = rule.onNodeWithText(appString(R.string.activities_code_expected))
        val before = output.fetchSemanticsNode().positionInRoot.y to expected.fetchSemanticsNode().positionInRoot.y

        answer = revealedAnswer()
        phase = ActivityPhase.Checked
        rule.waitForIdle()

        rule.onNodeWithText(appString(R.string.activities_code_show_yours)).assertIsEnabled()
        assertEquals(before, output.fetchSemanticsNode().positionInRoot.y to expected.fetchSemanticsNode().positionInRoot.y)
    }

    private companion object {
        /** Past the 30 seconds the break asked for, with room for the moment the refusal took to arrive. */
        const val WAIT_MS = 31_000L
    }
}
