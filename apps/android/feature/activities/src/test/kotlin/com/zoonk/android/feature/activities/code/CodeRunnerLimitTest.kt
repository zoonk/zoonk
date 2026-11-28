package com.zoonk.android.feature.activities.code

import androidx.activity.ComponentActivity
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
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.MutationResult
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

/**
 * A refused run on our servers never leaves Run to bring the same refusal: a way on (an account, Plus) takes Run's place, the
 * day's ceiling turns Run and Enter off, and a short break turns them off until its wait ends, when Run comes back by itself.
 */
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
    fun aGuestsRefusalPutsCreatingAnAccountInRunsPlace() {
        refuse(403, "SIGN_UP_REQUIRED")

        rule.onNodeWithText("This needs a free account").assertExists()
        rule.onNodeWithText("Create a free account").assertIsEnabled()
        rule.onNodeWithText("Run").assertDoesNotExist()
    }

    @Test
    fun theDaysCeilingTurnsRunAndEnterOff() {
        refuse(429, "USAGE_LIMIT_REACHED", """{"limit":{"limit":300,"period":"day","resource":"codeRun","tier":"free"}}""")

        rule.onNodeWithText("Subscribe").assertDoesNotExist()
        rule.onNodeWithText("Run").assertIsNotEnabled()
        pressEnterInTheLine()
        assertEquals(1, runs.requests.size)
    }

    @Test
    fun aShortBreakTurnsRunOffUntilItsWaitEnds() {
        refuse(429, "SLOW_DOWN", """{"retryAfterSeconds":30}""")

        rule.onNodeWithText("Run").assertIsNotEnabled()
        pressEnterInTheLine()
        assertEquals(1, runs.requests.size)

        rule.mainClock.advanceTimeBy(WAIT_MS)
        rule.waitForIdle()

        rule.onNodeWithText("Run").assertIsEnabled()
        rule.onNodeWithContentDescription("You can try again now.").assertExists()
        rule.onNodeWithText("Run").performClick()
        rule.waitForIdle()
        assertEquals(2, runs.requests.size)
    }

    private companion object {
        /** Past the 30 seconds the break asked for, with room for the moment the refusal took to arrive. */
        const val WAIT_MS = 31_000L
    }
}
