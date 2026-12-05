package com.zoonk.android.ui.code

import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.ui.components.AnswerOption
import com.zoonk.android.ui.richtext.RichText
import com.zoonk.android.ui.theme.ZoonkTheme
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** TalkBack keeps code's lines and their indentation apart, as main's screen readers do. Text measures as drawn. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
// Checks how a code line reads aloud word for word, so it reads the English on purpose.
@Config(qualifiers = "en-w390dp-h800dp-mdpi")
class CodeReadingTest {
    @Test
    fun `reads a line's indentation apart from its code`() {
        assertEquals(SpokenCodeLine("print(fruta)", listOf(IndentRun(4, tab = false))), readCodeLine("    print(fruta)"))
        assertEquals(listOf(IndentRun(2, tab = true), IndentRun(2, tab = false)), readCodeLine("\t\t  return n").indent)
        assertEquals(SpokenCodeLine("", emptyList()), readCodeLine("   "))
    }
}
