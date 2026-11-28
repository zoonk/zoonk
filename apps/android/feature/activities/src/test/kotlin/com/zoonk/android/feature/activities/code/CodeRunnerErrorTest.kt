package com.zoonk.android.feature.activities.code

import androidx.activity.ComponentActivity
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.feature.activities.code.ScriptedCodeRuns.Companion.ended
import com.zoonk.android.feature.activities.code.ScriptedCodeRuns.Companion.printed
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

/**
 * An error that names its line is shown once: the editor marks the line and one row names the error, without the compiler's
 * raw output again. An error with no line (a program out of memory, a runtime error) keeps that output, its only detail.
 */
@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp")
class CodeRunnerErrorTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    @Test
    fun aCompileErrorOnALineShowsOnlyThatLinesError() {
        rule.runJava(ScriptedCodeRuns(listOf(ended(printed("", ProgramStop.Error, ProgramError(4, "';' expected"), COMPILER_OUTPUT)))))

        rule.onNodeWithText("Line 4: ';' expected").assertExists()
        rule.onNodeWithText(COMPILER_OUTPUT).assertDoesNotExist()
    }

    @Test
    fun anErrorWithNoLineKeepsTheProgramsOwnOutput() {
        rule.runJava(
            ScriptedCodeRuns(listOf(ended(printed("", ProgramStop.Error, ProgramError(null, OUT_OF_MEMORY), OUT_OF_MEMORY_OUTPUT)))),
        )

        rule.onNodeWithText(OUT_OF_MEMORY).assertExists()
        rule.onNodeWithText(OUT_OF_MEMORY_OUTPUT).assertExists()
    }

    private companion object {
        const val COMPILER_OUTPUT = "Main.java:4: error: ';' expected\n        for (int n = 1; n < 100; n++) total += n\n1 error\n"
        const val OUT_OF_MEMORY = "The program ran out of memory."
        const val OUT_OF_MEMORY_OUTPUT = "Exception in thread \"main\" java.lang.OutOfMemoryError: Java heap space"
    }
}
