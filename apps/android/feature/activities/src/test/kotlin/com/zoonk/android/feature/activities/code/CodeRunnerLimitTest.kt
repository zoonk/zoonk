package com.zoonk.android.feature.activities.code

import androidx.activity.ComponentActivity
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.MainTestClock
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
import com.zoonk.android.feature.activities.ActivityPhase
import com.zoonk.android.feature.activities.ActivityProps
import com.zoonk.android.ui.components.LocalClock
import com.zoonk.android.ui.theme.ZoonkTheme
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import java.time.Clock
import java.time.Instant
import java.time.ZoneId
import java.time.ZoneOffset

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
        val sandbox = CodeSandbox(openPage = { null }, scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate))
        rule.setContent {
            CompositionLocalProvider(
                LocalClock provides FollowingClock(rule.mainClock),
                LocalCodeSandbox provides sandbox,
                LocalCodeRuns provides runs,
            ) {
                ZoonkTheme {
                    codeRunnerRenderer.canvas(
                        ActivityProps(
                            JavaCodeRunner.content,
                            answer = null,
                            expected = null,
                            isCorrect = null,
                            phase = ActivityPhase.Answering,
                            isLocked = false,
                            onAnswerChange = {},
                            stepId = "java",
                        ),
                    )
                }
            }
        }
        rule.onNodeWithText("Run").performClick()
        rule.waitForIdle()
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

    /** The device's time as the test moves it, from now: a refusal is stamped with the device's own clock as it arrives. */
    private class FollowingClock(
        private val main: MainTestClock,
    ) : Clock() {
        private val origin = main.currentTime
        private val start = Instant.now()

        override fun instant(): Instant = start.plusMillis(main.currentTime - origin)

        override fun getZone(): ZoneId = ZoneOffset.UTC

        override fun withZone(zone: ZoneId): Clock = this
    }

    private companion object {
        /** Past the 30 seconds the break asked for, with room for the moment the refusal took to arrive. */
        const val WAIT_MS = 31_000L
    }
}
