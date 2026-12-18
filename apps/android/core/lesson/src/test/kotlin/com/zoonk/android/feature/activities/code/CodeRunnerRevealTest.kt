package com.zoonk.android.feature.activities.code

import androidx.activity.ComponentActivity
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.junit4.ComposeContentTestRule
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextReplacement
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.feature.activities.ActivityPhase
import com.zoonk.android.feature.player.model.ActivityAnswer
import com.zoonk.android.ui.testing.appString
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

/**
 * A missed run, then the Solution and back to the learner's code. Checked, the screen has no Run and no input reset, so
 * no note may ask for either.
 */
internal fun ComposeContentTestRule.revealAfterOwnRun(
    changeInput: Boolean,
    showYours: Boolean = true,
) {
    var phase by mutableStateOf(ActivityPhase.Answering)
    var answer by mutableStateOf<ActivityAnswer?>(null)
    val runs = ScriptedCodeRuns(listOf(ScriptedCodeRuns.ended(ScriptedCodeRuns.printed("4950\n"))))
    val content = if (changeInput) JavaCodeRunner.withInput("100") else JavaCodeRunner.content
    showCode(runs, content, phase = { phase }, answer = { answer })
    if (changeInput) onAllNodes(hasSetTextAction())[1].performTextReplacement("50")
    onNodeWithText(appString(R.string.activities_code_run)).performClick()
    waitForIdle()
    if (!changeInput) onAllNodes(hasSetTextAction())[0].performTextReplacement("        for (int n = 1; n < 99; n++) total += n;")
    waitForIdle()

    answer = revealedAnswer()
    phase = ActivityPhase.Checked
    waitForIdle()
    if (!showYours) return
    onNodeWithText(appString(R.string.activities_code_show_yours)).performClick()
    waitForIdle()
}

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp")
class CodeRunnerRevealTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    @Test
    fun theLearnersCodeAfterTheSolutionDoesNotAskForAnotherRun() {
        rule.revealAfterOwnRun(changeInput = false)

        rule.onNodeWithText(appString(R.string.activities_code_changed_code)).assertDoesNotExist()
    }

    @Test
    fun aRunOnTheLearnersOwnInputAfterTheSolutionDoesNotAskForAReset() {
        rule.revealAfterOwnRun(changeInput = true)

        rule.onNodeWithText(appString(R.string.activities_code_own_input)).assertDoesNotExist()
    }
}
