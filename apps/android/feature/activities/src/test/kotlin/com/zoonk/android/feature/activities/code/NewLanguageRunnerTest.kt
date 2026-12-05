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
import com.zoonk.android.R
import com.zoonk.android.ui.testing.appPlural
import com.zoonk.android.ui.testing.appString
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp")
class NewLanguageRunnerTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    @Test
    fun aStepWithoutADescriptorStillOpensAndRunsOnOurServers() {
        val runs = ScriptedCodeRuns()

        rule.runCode(runs, JavaCodeRunner.content("new-lang"))

        rule.onNodeWithText("new-lang").assertExists()
        assertEquals(listOf("new-lang"), runs.languages)
    }
}
