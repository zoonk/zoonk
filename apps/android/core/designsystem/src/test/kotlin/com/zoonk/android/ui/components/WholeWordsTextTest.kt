package com.zoonk.android.ui.components

import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.width
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.android.ui.theme.balanced
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w320dp-h800dp-xxhdpi")
class WholeWordsTextTest {
    @get:Rule val compose = createAndroidComposeRule<ComponentActivity>()

    @Test
    fun aTwoWordTitleCanWrapWithoutLosingTheLargerTextSize() {
        RuntimeEnvironment.setFontScale(2f)
        val title = "Understanding photosynthesis"
        val style = TextStyle(fontSize = 20.sp).balanced()
        compose.setContent {
            ZoonkTheme { WholeWordsText(title, style, Modifier.width(288.dp)) }
        }

        val node = compose.onNodeWithText(title).fetchSemanticsNode()
        val layouts = mutableListOf<TextLayoutResult>()
        val _ = node.config[SemanticsActions.GetTextLayoutResult].action?.invoke(layouts)
        val layout = layouts.single()
        val shown = layout.layoutInput
        val lines =
            List(layout.lineCount) {
                title.substring(layout.getLineStart(it), layout.getLineEnd(it, visibleEnd = true))
            }

        assertEquals(listOf("Understanding", "photosynthesis"), lines)
        assertEquals(2f, shown.density.fontScale, 0f)
        with(shown.density) {
            assertEquals(style.fontSize.toPx(), shown.style.fontSize.toPx(), 0.01f)
        }
    }
}
