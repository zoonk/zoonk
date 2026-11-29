package com.zoonk.android.feature.activities.code

import androidx.activity.ComponentActivity
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

/** A code runner in a language added after this build shipped opens, names its file as the server says, and runs on our servers. */
@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp")
class NewLanguageRunnerTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    @Test
    fun aLanguageTheAppHasNeverSeenRunsOnOurServersUnderTheServersFileName() {
        val runs = ScriptedCodeRuns()

        rule.runCode(
            runs,
            JavaCodeRunner.content("new-lang"),
            CodeLanguageDescriptor(fileName = "main.nl", name = "New Lang", runsOnDevice = false),
        )

        rule.onNodeWithText("main.nl").assertExists()
        assertEquals(listOf("new-lang"), runs.languages)
    }

    @Test
    fun aStepWithoutADescriptorStillOpensAndRunsOnOurServers() {
        val runs = ScriptedCodeRuns()

        rule.runCode(runs, JavaCodeRunner.content("new-lang"))

        rule.onNodeWithText("new-lang").assertExists()
        assertEquals(listOf("new-lang"), runs.languages)
    }
}
