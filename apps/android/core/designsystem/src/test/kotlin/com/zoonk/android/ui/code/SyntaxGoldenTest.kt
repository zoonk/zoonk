package com.zoonk.android.ui.code

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Test
import java.io.File

/** Main's `syntax-golden.test.ts`: each case colors here token for token as it does on the web, by the bundled catalog. */
class SyntaxGoldenTest {
    @Serializable
    private data class Token(
        val kind: String,
        val end: Int,
    )

    @Serializable
    private data class Suffix(
        val text: String,
        val count: Int,
    )

    @Serializable
    private data class Case(
        val id: String,
        val language: String? = null,
        val code: String,
        val lines: List<List<Token>>,
        val suffix: Suffix? = null,
    )

    private val corpus =
        Json.decodeFromString<List<Case>>(File(requireNotNull(System.getProperty("zoonk.syntaxGolden"))).readText())

    /** Each run's kind and where it ends on its line, in UTF-16 units, as the corpus writes them. */
    private fun endsOf(line: List<CodeToken>): List<Token> {
        var end = 0
        return line.map { token ->
            end += token.text.length
            Token(token.kind.name.lowercase(), end)
        }
    }

    @Test
    fun colorsEveryCaseAsTheWebDoes() {
        val mismatches =
            corpus.mapNotNull { case ->
                val source = case.code + case.suffix?.let { it.text.repeat(it.count) }.orEmpty()
                val highlighted = highlightCode(source, CodeSyntax.Bundled.scanner(case.language))
                assertEquals(case.id, source.split("\n"), highlighted.map(::codeLineText))

                val tokens = highlighted.map(::endsOf)
                case.id.takeIf { tokens != case.lines }
            }

        assertEquals(emptyList<String>(), mismatches)
    }
}
