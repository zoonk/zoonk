package com.zoonk.android.ui.code

import androidx.compose.ui.graphics.Color
import org.junit.Assert.assertEquals
import org.junit.Test

class CodeLinesTest {
    private val colors = CodeColors(Color.Red, Color.Green, Color.Blue, Color.Gray)

    private fun shown(
        code: String,
        language: String?,
        field: Boolean = false,
    ) = styledCodeLine(highlightCode(code, language).first(), colors, field).text.replace('\u200B', '|')

    @Test
    fun `splits a wrapped line before a dot and after an opening bracket or a comma, never inside a string or a pair`() {
        assertEquals(
            "Promise|.resolve(|'a.b')|.then(|console|.log,| f())",
            shown("Promise.resolve('a.b').then(console.log, f())", "javascript"),
        )
        assertEquals("print(|\"x, y\")", shown("print(\"x, y\")", "python"))
    }

    @Test
    fun `never splits a wrapped line between the dollar sign and the brace of a value in a string`() {
        assertEquals("`\$\u2060{name}`", shown("`\${name}`", "javascript"))
    }

    @Test
    fun `keeps a field's text as typed, so its cursor maps one to one`() {
        assertEquals("a.b(c)\tx", shown("a.b(c)\tx", "javascript", field = true))
    }

    @Test
    fun `sets tabs to four columns and counts them in a line's indentation`() {
        assertEquals(gluedIndent("    x = 1"), shown("\tx =\t1", "python"))
        assertEquals("a   b", shown("a\tb", "python"))
        assertEquals(6, indentOf(highlightCode("\t  if x:", "python").first()))
    }

    @Test
    fun `keeps a short word of inline code whole and splits only a word too long for a line`() {
        assertEquals("print(fruta) e for i in range(3):", withBreakPoints("print(fruta) e for i in range(3):").text)
        assertEquals(
            "x = numeros|.append(|valor_muito_grande)",
            withBreakPoints("x = numeros.append(valor_muito_grande)").text.replace('\u200B', '|'),
        )
    }

    @Test
    fun `draws each space of indentation a column wide until the deepest line would leave under ten columns for its code`() {
        assertEquals(10f, indentStep(width = 290f, deepest = 12, column = 10f), 0.001f)
        assertEquals(5f, indentStep(width = 160f, deepest = 12, column = 10f), 0.001f)
        assertEquals(4f, indentStep(width = 96f, deepest = 8, column = 10f), 0.001f)
        assertEquals(10f, indentStep(width = 0f, deepest = 8, column = 10f), 0.001f)
        assertEquals(10f, indentStep(width = 96f, deepest = 0, column = 10f), 0.001f)
    }
}
