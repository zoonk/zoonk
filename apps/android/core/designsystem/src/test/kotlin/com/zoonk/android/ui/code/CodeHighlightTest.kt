package com.zoonk.android.ui.code

import com.zoonk.android.feature.activities.code.CodeLanguage
import com.zoonk.android.feature.activities.code.CodeLanguages
import com.zoonk.android.feature.activities.code.MAX_CODE_BYTES
import com.zoonk.android.feature.activities.code.SyntaxProfile
import com.zoonk.android.feature.activities.code.SyntaxString
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.lang.management.ManagementFactory

// The cases of main's `highlight-code.test.ts`, which this highlighter must match token for token.
class CodeHighlightTest {
    private fun colored(line: List<CodeToken>?): List<Pair<CodeTokenKind, String>> =
        line.orEmpty().filter { it.kind != CodeTokenKind.Plain }.map { it.kind to it.text }

    private fun coloredLine(
        code: String,
        language: String?,
    ) = colored(highlightCode(code, language).first())

    private fun comment(text: String) = CodeTokenKind.Comment to text

    private fun number(text: String) = CodeTokenKind.Number to text

    private fun string(text: String) = CodeTokenKind.String to text

    @Test
    fun `keeps the text of every line exactly, including indentation`() {
        val code = "total = 0\nfor n in range(3):\n    total += n\n\tprint(total)  "

        assertEquals(code.split("\n"), highlightCode(code, "python").map(::codeLineText))
    }

    @Test
    fun `keeps empty lines and carriage returns`() {
        assertEquals(3, highlightCode("a = 1\n\nb = 2", "python").size)
        assertEquals(listOf("a\r", "b"), highlightCode("a\r\nb", "python").map(::codeLineText))
        assertEquals(listOf(emptyList<CodeToken>()), highlightCode("", "javascript"))
    }

    // Android's ICU engine and the JVM read `\s`, `\d`, `\w` and `.` differently from JavaScript, so the patterns
    // spell JavaScript's meaning out; these pin the cases where the engines disagree.
    @Test
    fun `reads Unicode letters and spaces as JavaScript does`() {
        assertEquals(
            listOf(CodeToken(CodeTokenKind.Plain, "café = "), CodeToken(CodeTokenKind.String, "'naïve'")),
            highlightCode("café = 'naïve'", "python").first(),
        )
        assertEquals(
            listOf(string("\"a\""), comment("-- b")),
            coloredLine("\"a\"\u00A0-- b", null),
        )
        assertEquals(listOf(number("12")), coloredLine("x = 12\u0663", "python"))
    }

    @Test
    fun `colors the longest line a run takes with work that grows with its length`() {
        val threads = ManagementFactory.getThreadMXBean() as com.sun.management.ThreadMXBean
        val line = ";".repeat(MAX_CODE_BYTES)
        highlightCode(";", "java")

        val before = threads.currentThreadAllocatedBytes
        val lines = highlightCode(line, "java")
        val allocated = threads.currentThreadAllocatedBytes - before

        assertEquals(listOf(line), lines.map(::codeLineText))
        assertTrue("allocated $allocated bytes for ${line.length} characters", allocated < line.length * 1_024L)
    }
}

class CatalogHighlightTest {
    private fun profile(
        requires: List<String> = emptyList(),
        keywords: List<String> = listOf("say"),
    ) = SyntaxProfile(
        blockComments = emptyList(),
        builtins = emptyList(),
        ignoreCase = false,
        keywords = keywords,
        lineComments = listOf(";;"),
        requires = requires,
        strings = listOf(SyntaxString(close = "\"", open = "\"", escape = "backslash")),
    )

    private fun catalog(vararg languages: Pair<String, SyntaxProfile>) =
        CodeLanguages(languages.map { (id, syntax) -> CodeLanguage(aliases = emptyList(), id = id, name = id, syntax = syntax) })

    private fun kinds(
        code: String,
        language: String,
        languages: CodeLanguages,
    ) = highlightCode(code, CodeSyntax.of(languages).scanner(language)).first().map { it.kind to it.text }

    @Test
    fun `colors a language added after this build by its catalog profile`() {
        assertEquals(
            listOf(
                CodeTokenKind.Keyword to "say",
                CodeTokenKind.Plain to " ",
                CodeTokenKind.String to "\"hi\"",
                CodeTokenKind.Plain to " ",
                CodeTokenKind.Comment to ";; done",
            ),
            kinds("say \"hi\" ;; done", "new-lang", catalog("new-lang" to profile())),
        )
    }

    @Test
    fun `colors plain a profile that needs a scanner behavior this build doesn't have`() {
        assertEquals(
            listOf(CodeTokenKind.Plain to "say \"hi\" ;; done"),
            kinds("say \"hi\" ;; done", "new-lang", catalog("new-lang" to profile(requires = listOf("indentedBlocks")))),
        )
    }
}
