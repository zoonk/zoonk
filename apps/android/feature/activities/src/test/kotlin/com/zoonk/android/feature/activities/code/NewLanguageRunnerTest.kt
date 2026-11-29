package com.zoonk.android.feature.activities.code

import androidx.activity.ComponentActivity
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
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
        val runs = ScriptedCodeRuns(listOf(ScriptedCodeRuns.ended(ScriptedCodeRuns.printed("4950\n"))))

        rule.runCode(
            runs,
            JavaCodeRunner.content("new-lang"),
            CodeLanguageDescriptor(fileName = "main.nl", name = "New Lang", runsOnDevice = false),
        )

        rule.onNodeWithText("main.nl").assertExists()
        rule
            .onNodeWithContentDescription(
                "A New Lang program of 7 lines. Edit your lines, run it, and compare its output with the expected output: 5050",
            ).assertExists()
        rule.onNodeWithText("Line 3, indented 8 spaces: int total = 0;").assertExists()
        rule.onNodeWithText("4950").assert(SemanticsMatcher.expectValue(SemanticsProperties.LiveRegion, LiveRegionMode.Polite))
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
