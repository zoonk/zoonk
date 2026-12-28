package com.zoonk.android.feature.activities.code

import androidx.activity.ComponentActivity
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.performImeAction
import androidx.compose.ui.test.performTextReplacement
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp")
class CodeLineFieldTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    @Test
    fun theKeyboardsDoneRunsTheEditedProgramWithItsLineKeptWhole() {
        val runs = ScriptedCodeRuns()
        rule.runJava(runs)

        rule.onNode(hasSetTextAction()).performTextReplacement("        for (int n = 1;\nn <= 100; n++)\r\ntotal += n;")
        rule.onNode(hasSetTextAction()).performImeAction()
        rule.waitForPrint()

        val (_, program) = runs.requests.last()
        assertEquals(2, runs.requests.size)
        assertEquals("        for (int n = 1;n <= 100; n++)total += n;", program.lines()[3])
    }
}
