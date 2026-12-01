package com.zoonk.android.ui.richtext

import org.commonmark.node.FencedCodeBlock
import org.commonmark.node.IndentedCodeBlock
import org.commonmark.node.Link
import org.commonmark.node.ListItem
import org.commonmark.node.OrderedList
import org.commonmark.node.Paragraph
import org.commonmark.node.Text
import org.junit.Assert.assertEquals
import org.junit.Test

class MarkdownFormulasTest {
    @Test
    fun mathDelimitersLeaveLinkDestinationsIntact() {
        val document = parseMarkdown("[the example](https://example.test/value\\(x\\)), then use \\(x^2\\).")
        val link = document.root.firstChild.firstChild as Link

        assertEquals("https://example.test/value(x)", link.destination)
    }

    @Test
    fun takesOutDisplayFormulasSoMarkdownNeverReadsTheirMarks() {
        val (text, formulas) = takeOutFormulas("Pay $$\\frac{a_1 * b_1}{2}$$ now, not \$5 or \$10.")

        assertEquals(
            listOf(MarkdownFormula(display = false, latex = "\\frac{a_1 * b_1}{2}", source = "\$\$\\frac{a_1 * b_1}{2}\$\$")),
            formulas,
        )
        assertEquals("Pay \uE0000\uE001 now, not \$5 or \$10.", text)
    }

    @Test
    fun readsAFormulaAcrossLines() {
        val (_, formulas) = takeOutFormulas("$$\nv = \\sqrt{\\frac{GM}{r}}\n$$")

        assertEquals(listOf(true to "v = \\sqrt{\\frac{GM}{r}}"), formulas.map { it.display to it.latex })
    }

    @Test
    fun keepsABracketedDisplayFormulaWithItsNumberedItem() {
        val document = parseMarkdown("1. Compute:\n   \\[\n   x^2\n   \\]\n2. Next")
        val list = document.root.firstChild as OrderedList
        val first = list.firstChild as ListItem
        val formula = first.lastChild as Paragraph

        assertEquals(1, document.formulas.size)
        assertEquals(true, document.formulas.single().display)
        assertEquals("\uE0000\uE001", (formula.firstChild as Text).literal)
        assertEquals(list.lastChild, first.next)
        assertEquals(list, document.root.lastChild)
    }

    @Test
    fun leavesDollarsInCodeAndEscapedDollarsAlone() {
        val markdown = "Run `echo \$\$HOME\$\$` and:\n\n```sh\necho \$\$ \$\$\n```\n\nThen \\\$\$x\$\$ stays."
        val (text, formulas) = takeOutFormulas(markdown)

        assertEquals(emptyList<MarkdownFormula>(), formulas)
        assertEquals(markdown, text)
    }

    @Test
    fun showsAFormulaMarkdownReadsAsCodeAsWritten() {
        val code = parseMarkdown("Some code:\n\n    \$\$x^2\$\$").root.lastChild as IndentedCodeBlock

        assertEquals("\$\$x^2\$\$\n", code.literal)
    }

    @Test
    fun readsAHalfWrittenFenceAsCodeWithTheLinesThatArrived() {
        val block = parseMarkdown("Here it is:\n\n```js\nconst a = 1;\nconsole.lo").root.lastChild as FencedCodeBlock

        assertEquals("js", readLanguage(block.info))
        assertEquals("const a = 1;\nconsole.lo", block.literal.trimEnd('\n'))
    }
}
