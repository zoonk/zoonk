package com.zoonk.android.feature.activities.code

import android.content.pm.ActivityInfo
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.junit4.ComposeTestRule
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextReplacement
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.feature.activities.ActivityPhase
import com.zoonk.android.feature.activities.ActivityProps
import com.zoonk.android.feature.player.model.ActivityAnswer
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.setWindowQualifiers
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.LessonStepAnswerActivityAnswer
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp")
class CodeRunnerWindowTest {
    @get:Rule
    val rule: ComposeTestRule = createEmptyComposeRule()

    private lateinit var scenario: ActivityScenario<CodeRunnerWindowActivity>

    @After
    fun close() = scenario.close()

    @Test
    fun aRunLandsWhenTheWindowWidensAndNarrowsWhileItRuns() {
        val held = startARun()

        setWindowQualifiers("w1280dp-h900dp")
        scenario.recreate()
        setWindowQualifiers("w411dp-h891dp")
        scenario.recreate()
        held.complete(Unit)
        rule.waitForIdle()

        assertEquals(ScriptedCodeRuns.RUN_ID, CodeRunnerWindow.answer.runId)
        assertEquals(1, CodeRunnerWindow.runs.requests.size)
    }

    @Test
    fun aRunThatLandsAfterTheLearnerLeftShowsNothingOnReturn() {
        val held = startARun()

        CodeRunnerWindow.visible = false
        rule.waitForIdle()
        held.complete(Unit)
        rule.waitForIdle()
        CodeRunnerWindow.visible = true
        rule.waitForIdle()

        rule.onNodeWithContentDescription(appString(R.string.activities_code_row_matches)).assertDoesNotExist()
        rule.onNodeWithText(appString(R.string.activities_code_run)).assertIsEnabled()
        assertNull(CodeRunnerWindow.answer)
    }

    @Test
    fun aRunShowsAsCurrentWhenTheLearnerEditedAndUndidTheCodeWhileItRan() {
        val held = startARun()

        editLine(LOOP.replace("n < 100", "n <= 100"))
        editLine(LOOP)
        held.complete(Unit)
        rule.waitForIdle()

        rule.onNodeWithText(CHANGED_CODE).assertDoesNotExist()
        assertEquals(ScriptedCodeRuns.RUN_ID, CodeRunnerWindow.answer.runId)
    }

    @Test
    fun aRunOfCodeTheLearnerChangedWhileItRanShowsAsStaleAndAnswersNothing() {
        val held = startARun()

        editLine(LOOP.replace("n < 100", "n <= 100"))
        held.complete(Unit)
        rule.waitForIdle()

        rule.onNodeWithText(CHANGED_CODE).assertExists()
        assertNull(CodeRunnerWindow.answer)
    }

    private fun editLine(text: String) {
        rule.onNode(hasSetTextAction()).performTextReplacement(text)
        rule.waitForIdle()
    }

    private fun startARun(): CompletableDeferred<Unit> {
        val application = RuntimeEnvironment.getApplication()
        shadowOf(application.packageManager).addOrUpdateActivity(
            ActivityInfo().apply {
                name = CodeRunnerWindowActivity::class.java.name
                packageName = application.packageName
            },
        )
        val held = CompletableDeferred<Unit>()
        CodeRunnerWindow.visible = true
        CodeRunnerWindow.answer = null
        CodeRunnerWindow.runs = ScriptedCodeRuns(listOf(ScriptedCodeRuns.ended(ScriptedCodeRuns.printed("5050\n")))).apply { gate = held }
        CodeRunnerWindow.sandbox = CodeSandbox(openPage = { null }, scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate))
        scenario = ActivityScenario.launch(CodeRunnerWindowActivity::class.java)
        rule.onNodeWithText(appString(R.string.activities_code_run)).performClick()
        rule.waitForIdle()
        return held
    }

    private companion object {
        const val LOOP = "        for (int n = 1; n < 100; n++) total += n;"
        val CHANGED_CODE get() = appString(R.string.activities_code_changed_code)
    }

    private val ActivityAnswer?.runId: String?
        get() = (this as? LessonStepAnswerActivityAnswer.LessonStepAnswerActivityAnswerOutputValue)?.value?.runId?.toString()
}

/** What outlives [CodeRunnerWindowActivity]'s recreations, as the app's container does. */
object CodeRunnerWindow {
    /** False while the learner is away from the step, its view models kept, as moving to another step keeps them. */
    var visible by mutableStateOf(true)
    lateinit var runs: ScriptedCodeRuns
    lateinit var sandbox: CodeSandbox
    var answer: ActivityAnswer? = null
}

class CodeRunnerWindowActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            ZoonkTheme {
                CompositionLocalProvider(LocalCodeSandbox provides CodeRunnerWindow.sandbox, LocalCodeRuns provides CodeRunnerWindow.runs) {
                    if (CodeRunnerWindow.visible) {
                        codeRunnerRenderer.canvas(
                            ActivityProps(
                                JavaCodeRunner.content,
                                answer = null,
                                expected = null,
                                isCorrect = null,
                                phase = ActivityPhase.Answering,
                                isLocked = false,
                                onAnswerChange = { CodeRunnerWindow.answer = it },
                                stepId = "java",
                            ),
                        )
                    }
                }
            }
        }
    }
}
