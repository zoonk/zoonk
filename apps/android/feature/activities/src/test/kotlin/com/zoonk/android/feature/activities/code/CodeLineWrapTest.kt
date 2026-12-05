package com.zoonk.android.feature.activities.code

import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.SemanticsNodeInteraction
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.ui.code.CodeLineText
import com.zoonk.android.ui.code.CodeToken
import com.zoonk.android.ui.code.CodeTokenKind
import com.zoonk.android.ui.theme.ZoonkTheme
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** As main's: a wrapped line's first row keeps its indentation and the start of its first word, never the indentation alone. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w411dp-h891dp")
class CodeLineWrapTest {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    private fun SemanticsNodeInteraction.firstRow(): String {
        val layouts = mutableListOf<TextLayoutResult>()
        val node = fetchSemanticsNode()
        val _ =
            node.config
                .getOrNull(SemanticsActions.GetTextLayoutResult)
                ?.action
                ?.invoke(layouts)
        val layout = layouts.single()
        assertTrue("the line wraps", layout.lineCount > 1)
        return layout.layoutInput.text.text
            .substring(0, layout.getLineEnd(0))
    }

    @Test
    fun aWrappedLineStartsWithItsFirstWord() {
        rule.setContent {
            ZoonkTheme {
                Column(Modifier.width(200.dp)) {
                    CodeLineField(
                        state = rememberTextFieldState(FIELD_LINE),
                        tokens = listOf(CodeToken(CodeTokenKind.Plain, FIELD_LINE)),
                        label = "Line 3",
                        readOnly = false,
                        wraps = true,
                        onSubmit = {},
                        deepest = 8,
                    )
                    CodeLineText(
                        listOf(CodeToken(CodeTokenKind.Plain, READ_LINE)),
                        wraps = true,
                        modifier = Modifier.testTag("read"),
                        deepest = 8,
                    )
                }
            }
        }
        rule.waitForIdle()

        assertNotEquals("the line to edit", "", rule.onNode(hasSetTextAction()).firstRow().trim { it.isWhitespace() })
        assertNotEquals("a line to read", "", rule.onNode(hasTestTag("read")).firstRow().trim { it.isWhitespace() })
    }

    private companion object {
        const val FIELD_LINE = "        System.out.println(\"Hello, Java\");"
        const val READ_LINE = "        greetingsForEveryLanguageWeTeach.add(1);"
    }
}
