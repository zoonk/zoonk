package com.zoonk.android.feature.activities.code

import androidx.activity.ComponentActivity
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.performTextReplacement
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.feature.activities.ActivityFixtures
import com.zoonk.android.feature.player.LessonPlayerHarness
import com.zoonk.android.ui.testing.appString
import kotlinx.coroutines.CompletableDeferred
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith

/** Main's `useRegexResults`: the last results stay on screen while the next pattern is tested. */
@OptIn(ExperimentalTestApi::class)
@RunWith(AndroidJUnit4::class)
class RegexResultsKeptTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    @get:Rule
    val folder = TemporaryFolder()

    private val harness = LessonPlayerHarness(rule) { folder.newFolder() }
    private lateinit var scripted: ScriptedSandbox
    private val markedRow = SemanticsMatcher.keyIsDefined(SemanticsProperties.StateDescription)

    @Test
    fun theLastResultsStayWhileTheNextPatternIsTested() {
        harness.codeSandbox = { scope -> ScriptedSandbox(scope).also { scripted = it }.sandbox }
        harness.play(listOf(ActivityFixtures.step("patternTester")))
        val field = rule.onNode(hasContentDescription(appString(R.string.activities_code_your_pattern)))

        field.performTextReplacement("\\d")
        rule.waitUntilAtLeastOneExists(markedRow, 5_000)
        val marked = rule.onAllNodes(markedRow).fetchSemanticsNodes().size

        scripted.gate = CompletableDeferred()
        field.performTextReplacement("\\d{5}")
        rule.waitForIdle()

        assertEquals(marked, rule.onAllNodes(markedRow).fetchSemanticsNodes().size)
    }
}
