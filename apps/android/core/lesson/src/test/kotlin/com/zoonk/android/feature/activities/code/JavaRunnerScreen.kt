package com.zoonk.android.feature.activities.code

import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.test.junit4.ComposeContentTestRule
import androidx.compose.ui.test.junit4.ComposeTestRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import com.zoonk.android.R
import com.zoonk.android.feature.activities.ActivityPhase
import com.zoonk.android.feature.activities.ActivityProps
import com.zoonk.android.feature.player.model.ActivityAnswer
import com.zoonk.android.feature.player.model.ActivityStepContent
import com.zoonk.android.ui.components.LocalClock
import com.zoonk.android.ui.components.TestClock
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.theme.ZoonkTheme
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob

fun ComposeContentTestRule.runJava(runs: ScriptedCodeRuns) = runCode(runs, JavaCodeRunner.content)

fun ComposeContentTestRule.runCode(
    runs: ScriptedCodeRuns,
    content: ActivityStepContent,
) {
    showCode(runs, content)
    onNodeWithText(appString(R.string.activities_code_run)).performClick()
    waitForPrint()
}

/** A run's lines land one after another, all within a second, and only then is it judged. */
fun ComposeTestRule.waitForPrint() {
    waitForIdle()
    mainClock.advanceTimeBy(1_500)
    waitForIdle()
}

/** The runner in the player's [phase], with its [answer]: both read on each composition, so a test can change them. */
fun ComposeContentTestRule.showCode(
    runs: ScriptedCodeRuns,
    content: ActivityStepContent,
    phase: () -> ActivityPhase = { ActivityPhase.Answering },
    answer: () -> ActivityAnswer? = { null },
    onAnswerChange: (ActivityAnswer?) -> Unit = {},
) {
    val sandbox = CodeSandbox(openPage = { null }, scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate))
    val clock = TestClock(mainClock)
    setContent {
        CompositionLocalProvider(
            LocalClock provides clock,
            LocalCodeSandbox provides sandbox,
            LocalCodeRuns provides runs,
        ) {
            ZoonkTheme {
                codeRunnerRenderer.canvas(
                    ActivityProps(
                        content,
                        answer = answer(),
                        expected = null,
                        isCorrect = null,
                        phase = phase(),
                        isLocked = phase() == ActivityPhase.Checked,
                        onAnswerChange = onAnswerChange,
                        stepId = "java",
                    ),
                )
            }
        }
    }
    waitForIdle()
}
