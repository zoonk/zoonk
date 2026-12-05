package com.zoonk.android.feature.activities.code

import androidx.activity.ComponentActivity
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextReplacement
import androidx.compose.ui.unit.height
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.ui.testing.appPlural
import com.zoonk.android.ui.testing.appString
import kotlinx.coroutines.CompletableDeferred
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** As main's: Run never moves under the learner, and a run's phases show in the output's room, so the panel holds still. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w411dp-h891dp")
class CodeRunnerStillTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    private fun run() = rule.onNodeWithText(appString(R.string.activities_code_run)).getUnclippedBoundsInRoot()

    private fun panel() =
        rule
            .onNode(
                hasContentDescription(
                    appPlural(R.plurals.activities_code_runner_summary, 1, "Java", 1, "").substringBefore(" 1"),
                    substring = true,
                ),
            ).getUnclippedBoundsInRoot()

    private fun editLine(text: String) {
        rule.onNode(hasSetTextAction()).performTextReplacement(text)
        rule.waitForIdle()
    }

    @Test
    fun runAndThePanelStayWhereTheyAreThroughAnEditARunAndItsResult() {
        val held = CompletableDeferred<Unit>()
        val runs =
            ScriptedCodeRuns(
                listOf(
                    CodeRunUpdate.Phase(CodeRunPhase.Compiling),
                    CodeRunUpdate.Phase(CodeRunPhase.Running),
                    ScriptedCodeRuns.ended(ScriptedCodeRuns.printed("5050\n")),
                ),
            ).apply { gate = held }
        rule.showCode(runs, JavaCodeRunner.content)
        val runAt = run()

        editLine(LOOP.replace("n < 100", "n <= 100"))
        assertEquals("the first edit leaves Run where it was", runAt, run())
        val height = panel().height

        rule.onNodeWithText(appString(R.string.activities_code_run)).performClick()
        rule.mainClock.advanceTimeBy(PAST_THE_PHASE_DELAY)
        rule.waitForIdle()
        rule.onNodeWithText(appString(R.string.activities_code_phase_running)).assertExists()
        assertEquals("a run's phase holds the panel's height", height, panel().height)

        held.complete(Unit)
        rule.waitForIdle()
        rule.onNodeWithText(appString(R.string.activities_code_phase_running)).assertDoesNotExist()
        assertEquals("the result holds the panel's height", height, panel().height)

        editLine(LOOP)
        rule.onNodeWithText(CHANGED_CODE).assertExists()
        assertEquals("an edit after a run leaves Run where it was", runAt, run())

        val again = CompletableDeferred<Unit>()
        runs.gate = again
        rule.onNodeWithText(appString(R.string.activities_code_run)).performClick()
        rule.waitForIdle()
        rule.onNodeWithText(CHANGED_CODE).assertDoesNotExist()
        again.complete(Unit)
        rule.waitForIdle()
        rule.onNodeWithText(CHANGED_CODE).assertDoesNotExist()
    }

    private companion object {
        const val LOOP = "        for (int n = 1; n < 100; n++) total += n;"
        val CHANGED_CODE get() = appString(R.string.activities_code_changed_code)
        const val PAST_THE_PHASE_DELAY = 500L
    }
}
