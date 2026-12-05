package com.zoonk.android.feature.activities.code

import androidx.activity.ComponentActivity
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assertTextEquals
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextReplacement
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.font.FontStyle
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.feature.activities.ActivityPhase
import com.zoonk.android.feature.player.model.ActivityAnswer
import com.zoonk.android.ui.code.gluedIndent
import com.zoonk.android.ui.testing.appString
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp")
class CodeRunnerLinesTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    private val field get() = rule.onNode(SemanticsMatcher.keyIsDefined(SemanticsProperties.EditableText), useUnmergedTree = true)

    @Test
    fun aRightAnswerOpenedAgainShowsTheSolutionThatPrintedIt() {
        rule.showCode(
            ScriptedCodeRuns(),
            JavaCodeRunner.content,
            phase = { ActivityPhase.Checked },
            answer = { outputAnswer("5050\n") },
        )

        field.assertTextEquals(gluedIndent(SOLUTION_LINE))
    }

    @Test
    fun aRightAnswerCheckedInThisVisitKeepsTheLearnersOwnLine() {
        var phase by mutableStateOf(ActivityPhase.Answering)
        var answer by mutableStateOf<ActivityAnswer?>(null)
        rule.showCode(ScriptedCodeRuns(), JavaCodeRunner.content, phase = { phase }, answer = { answer }, onAnswerChange = { answer = it })

        field.performTextReplacement(OWN_LINE)
        rule.onNodeWithText(appString(R.string.activities_code_run)).performClick()
        rule.waitForIdle()
        phase = ActivityPhase.Checked
        rule.waitForIdle()

        field.assertTextEquals(gluedIndent(OWN_LINE))
    }

    @Test
    fun theLineToEditTakesTheProgramsColorsInsideACommentOpenedAboveIt() {
        val starter = "public class Main {\n    /* Before:\n    return total;\n    */\n}"
        rule.showCode(ScriptedCodeRuns(), JavaCodeRunner.content(starter, editable = 3))

        val layouts = mutableListOf<TextLayoutResult>()
        val _ =
            field
                .fetchSemanticsNode()
                .config[SemanticsActions.GetTextLayoutResult]
                .action
                ?.invoke(layouts)
        val shown = layouts.single().layoutInput.text
        val word = shown.text.indexOf("return")
        val styles = shown.spanStyles.filter { it.start <= word && word < it.end }.map { it.item.fontStyle }

        assertEquals(gluedIndent("    return total;"), shown.text)
        assertEquals(listOf(FontStyle.Italic), styles)
    }

    private companion object {
        const val SOLUTION_LINE = "        for (int n = 1; n <= 100; n++) total += n;"
        const val OWN_LINE = "        for (int n = 1; n < 101; n++) total += n;"
    }
}
