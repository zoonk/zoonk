package com.zoonk.android.feature.activities.code

import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.test.MainTestClock
import androidx.compose.ui.test.junit4.ComposeContentTestRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import com.zoonk.android.feature.activities.ActivityPhase
import com.zoonk.android.feature.activities.ActivityProps
import com.zoonk.android.feature.player.model.ActivityStepContent
import com.zoonk.android.ui.components.LocalClock
import com.zoonk.android.ui.theme.ZoonkTheme
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import java.time.Clock
import java.time.Instant
import java.time.ZoneId
import java.time.ZoneOffset

fun ComposeContentTestRule.runJava(runs: ScriptedCodeRuns) = runCode(runs, JavaCodeRunner.content)

fun ComposeContentTestRule.runCode(
    runs: ScriptedCodeRuns,
    content: ActivityStepContent,
    codeLanguage: CodeLanguageDescriptor? = null,
) {
    val sandbox = CodeSandbox(openPage = { null }, scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate))
    setContent {
        CompositionLocalProvider(
            LocalClock provides FollowingClock(mainClock),
            LocalCodeSandbox provides sandbox,
            LocalCodeRuns provides runs,
        ) {
            ZoonkTheme {
                codeRunnerRenderer.canvas(
                    ActivityProps(
                        content,
                        answer = null,
                        expected = null,
                        isCorrect = null,
                        phase = ActivityPhase.Answering,
                        isLocked = false,
                        onAnswerChange = {},
                        stepId = "java",
                        codeLanguage = codeLanguage,
                    ),
                )
            }
        }
    }
    onNodeWithText("Run").performClick()
    waitForIdle()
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
