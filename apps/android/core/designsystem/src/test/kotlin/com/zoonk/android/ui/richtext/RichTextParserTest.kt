package com.zoonk.android.ui.richtext

import com.zoonk.android.ui.richtext.SegmentKind.Bold
import com.zoonk.android.ui.richtext.SegmentKind.Code
import com.zoonk.android.ui.richtext.SegmentKind.DisplayMath
import com.zoonk.android.ui.richtext.SegmentKind.Math
import com.zoonk.android.ui.richtext.SegmentKind.Text
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

private fun text(value: String) = RichSegment(Text, value)

private fun marked(
    kind: SegmentKind,
    value: String,
) = RichSegment(kind, value, marked = true)

class RichTextParserTest {
    @Test
    fun neverAppliesEmphasisInsideMath() {
        assertEquals(listOf(RichSegment(Math, "a_1 * b_2")), parseRichInline("$" + "a_1 * b_2$"))
    }

    @Test
    fun readsAFormulaAcrossLinesOnceTheTextIsOneLine() {
        assertEquals(
            listOf(text("The speed is "), RichSegment(DisplayMath, "v = \\sqrt{\\frac{GM}{r}}"), text(" in orbit.")),
            parseRichInline(toOneLine("The speed is $\$v =\n  \\sqrt{\\frac{GM}{r}}$$ in orbit.")),
        )
    }

    @Test
    fun numbersAListsStepsOnAcrossACodeBlockBetweenThem() {
        assertEquals(
            listOf(
                RichBlock.ListBlock(listOf(listOf(text("Install it:"))), start = 1),
                RichBlock.Code("npm i zod", "bash"),
                RichBlock.ListBlock(listOf(listOf(text("Run it.")), listOf(text("Done."))), start = 2),
            ),
            parseRichBlocks("1. Install it:\n   ```bash\n   npm i zod\n   ```\n2. Run it.\n3. Done."),
        )
    }

    @Test
    fun keepsASingleLineBreakInsideTheParagraphAndSplitsOnABlankLine() {
        assertEquals(
            listOf(
                RichBlock.Paragraph(listOf(listOf(text("First line")), listOf(text("second line")))),
                RichBlock.Paragraph(listOf(listOf(text("New idea")))),
            ),
            parseRichBlocks("First line\nsecond line\n\nNew idea"),
        )
    }

    @Test
    fun readsATableOfDataBetweenParagraphsWithMathAndEmphasisInItsCells() {
        assertEquals(
            listOf(
                RichBlock.Paragraph(listOf(listOf(text("Uma tabela mostra as bicicletas:")))),
                RichBlock.Table(
                    align = listOf(null, TableAlign.End),
                    header = listOf(listOf(text("Hora")), listOf(text("Bicicletas"))),
                    rows =
                        listOf(
                            listOf(listOf(text("7h")), listOf(text("9"))),
                            listOf(listOf(RichSegment(Bold, "8h")), listOf(RichSegment(Math, "5"))),
                        ),
                ),
                RichBlock.Paragraph(listOf(listOf(text("Qual horário teve menos?")))),
            ),
            parseRichBlocks(
                "Uma tabela mostra as bicicletas:\n| Hora | Bicicletas |\n|---|---:|\n| 7h | 9 |\n| **8h** | \$5$ |\n\nQual horário teve menos?",
            ),
        )
    }

    @Test
    fun findsFormulasInATablesCellsAndAListsItems() {
        val (table, list) = parseRichBlocks("| Sensor | Formula |\n| --- | --- |\n| A | \$x^2$ |\n\n- First \$a+b$\n- Second")
        val cells = (table as RichBlock.Table).rows.flatten().flatten()
        val items = (list as RichBlock.ListBlock).items.flatten()

        assertEquals(listOf("x^2", "a+b"), (cells + items).filter { it.kind == Math }.map { it.text })
    }

    @Test
    fun listsLoseTheirMarkersAndEndAtOtherText() {
        val text =
            """
            Owning shares gives you:

            - A part of the **profit**
            * A vote
            • A slice of the future

            1. First
            2) Second
            It doesn't give you a guaranteed return.
            """.trimIndent()

        assertEquals(
            listOf(
                RichBlock.Paragraph(listOf(listOf(text("Owning shares gives you:")))),
                RichBlock.ListBlock(
                    listOf(
                        listOf(text("A part of the "), RichSegment(Bold, "profit")),
                        listOf(text("A vote")),
                        listOf(text("A slice of the future")),
                    ),
                    start = null,
                ),
                RichBlock.ListBlock(listOf(listOf(text("First")), listOf(text("Second"))), start = 1),
                RichBlock.Paragraph(listOf(listOf(text("It doesn't give you a guaranteed return.")))),
            ),
            parseRichBlocks(text),
        )
    }

    @Test
    fun aTableNeedsADelimiterRowWithItsCellsAndPadsShortRows() {
        assertEquals(
            listOf(
                RichBlock.Table(
                    align = listOf(TableAlign.Start, TableAlign.End),
                    header = listOf(listOf(text("Price")), listOf(text("Shares"))),
                    rows = listOf(listOf(listOf(text("5")), listOf(text("10")))),
                ),
                RichBlock.Paragraph(listOf(listOf(text("7")), listOf(text("After")))),
            ),
            parseRichBlocks("Price | Shares\n:--- | ---:\n5 | 10\n7\nAfter"),
        )

        assertEquals(
            listOf(RichBlock.Paragraph(listOf(listOf(text("| a | b |")), listOf(text("|---|")), listOf(text("rest"))))),
            parseRichBlocks("| a | b |\n|---|\nrest"),
        )
    }

    @Test
    fun marksTheQuotedSentenceByTheWordsItShowsAcrossEmphasisAndOnlyOnce() {
        val text = "A change multiplies the **current** value. Then it repeats.\n\nA change multiplies the **current** value."
        val (first, second) = markRichBlocks(parseRichBlocks(text), "A change multiplies the **current** value.")

        assertEquals(
            RichBlock.Paragraph(
                listOf(
                    listOf(
                        marked(Text, "A change multiplies the "),
                        marked(Bold, "current"),
                        marked(Text, " value."),
                        text(" Then it repeats."),
                    ),
                ),
            ),
            first,
        )
        assertEquals(parseRichBlocks(text)[1], second)
    }

    @Test
    fun splitsEmphasisTheQuoteStartsInsideAndMarksAFormulaItReachesWhole() {
        assertEquals(
            listOf(
                RichSegment(Bold, "Always "),
                marked(Bold, "multiply"),
                marked(Text, " by "),
                marked(Math, "1.2"),
                text(" first."),
            ),
            markRichInline(parseRichInline("**Always multiply** by \$1.2$ first."), "multiply by 1"),
        )
    }

    @Test
    fun readsAQuoteCopiedWithItsListMarkerTheWayTheListItemShows() {
        val blocks = parseRichBlocks("Two rules:\n\n- Rises add.\n1. Falls **subtract**.")

        assertEquals(listOf(listOf(marked(Text, "Rises add."))), (markRichBlocks(blocks, "- Rises add.")[1] as RichBlock.ListBlock).items)
        assertEquals(
            listOf(listOf(marked(Text, "Falls "), marked(Bold, "subtract"), marked(Text, "."))),
            (markRichBlocks(blocks, "1. Falls **subtract**.")[2] as RichBlock.ListBlock).items,
        )
    }

    @Test
    fun underlinesAPhraseBesideAMarkedQuoteWithoutTakingItsMark() {
        val text = "Essas transformações químicas que mantêm a vida se chamam **metabolismo**."
        val quoted = markRichBlocks(parseRichBlocks(text), "se chamam **metabolismo**.")

        assertEquals(
            listOf(
                listOf(
                    text("Essas "),
                    RichSegment(Text, "transformações químicas que mantêm a vida", underlined = true),
                    text(" "),
                    marked(Text, "se chamam "),
                    marked(Bold, "metabolismo"),
                    marked(Text, "."),
                ),
            ),
            (underlineRichBlocks(quoted, "transformações químicas que mantêm a vida").single() as RichBlock.Paragraph).lines,
        )
    }

    @Test
    fun underlinesAPhraseThatRunsThroughABoldTermByItsShownWords() {
        val blocks = parseRichBlocks("Essa unidade se chama **célula** e forma todo ser vivo.")

        assertEquals(
            listOf(
                listOf(
                    text("Essa unidade se "),
                    RichSegment(Text, "chama ", underlined = true),
                    RichSegment(Bold, "célula", underlined = true),
                    RichSegment(Text, " e forma", underlined = true),
                    text(" todo ser vivo."),
                ),
            ),
            (underlineRichBlocks(blocks, "chama célula e forma").single() as RichBlock.Paragraph).lines,
        )
    }

    @Test
    fun marksNothingWhenNoLineShowsTheQuoteOrTheQuoteCutsAMarkInTwo() {
        val blocks = parseRichBlocks("A **bold** idea.\n\n- One item")

        assertEquals(blocks, markRichBlocks(blocks, "Another idea."))
        assertEquals(blocks, markRichBlocks(blocks, "A **bold idea."))
        assertEquals(
            RichBlock.ListBlock(listOf(listOf(marked(Text, "One item"))), start = null),
            markRichBlocks(blocks, "One item")[1],
        )
    }

    @Test
    fun keepsAFencedBlocksCodeExactlyAsWrittenWithItsLanguage() {
        val code = "for i in range(3):\n    if i > 0:\n\n        print(i)  \nprint('fim')"

        assertEquals(
            listOf(
                RichBlock.Paragraph(listOf(listOf(text("Veja este código:")))),
                RichBlock.Code(code, "python"),
                RichBlock.Paragraph(listOf(listOf(text("O que ele mostra?")))),
            ),
            parseRichBlocks("Veja este código:\n\n```python\n$code\n```\n\nO que ele mostra?"),
        )
    }

    @Test
    fun startsABlockRightUnderASentenceAndReadsMarkdownInsideItAsCode() {
        assertEquals(
            listOf(
                RichBlock.Paragraph(listOf(listOf(text("Em")))),
                RichBlock.Code("- **x** | \$y\$\n| a | b |\n|---|---|", null),
                RichBlock.Paragraph(listOf(listOf(text("o valor muda.")))),
            ),
            parseRichBlocks("Em\n```\n- **x** | \$y\$\n| a | b |\n|---|---|\n```\no valor muda."),
        )
    }

    @Test
    fun neverMarksInsideCodeAndMarksTheSentenceAfterIt() {
        val blocks = parseRichBlocks("```python\nprint('hi')\n```\nThe program prints hi.")

        assertEquals(
            listOf(
                RichBlock.Code("print('hi')", "python"),
                RichBlock.Paragraph(listOf(listOf(text("The program "), marked(Text, "prints hi"), text(".")))),
            ),
            markRichBlocks(blocks, "prints hi"),
        )
    }

    @Test
    fun setsWordsBesideOneRunOfCodeAndTables() {
        val figures = "```bash\nls\n```\n\n| It says | Do this |\n| --- | --- |\n| No | Wait |"

        assertEquals(WordsAndFigures("Run it.", figures, after = ""), splitAtFigures("Run it.\n\n$figures"))
        assertEquals(
            WordsAndFigures("Run it.", figures, after = "Once is enough."),
            splitAtFigures("Run it.\n\n$figures\n\nOnce is enough."),
        )
        assertNull(splitAtFigures(figures))
        assertNull(splitAtFigures("Run it.\n\n$figures\n\nThen this.\n\n$figures"))
        assertNull(splitAtFigures("Only words."))
    }

    @Test
    fun keepsAPromptOrACommandUnderItsWords() {
        fun isBrief(figures: String) = splitAtFigures("Run it.\n\n$figures")?.isBrief

        assertEquals(true, isBrief("```bash\nnpm install\nnpm start\n```"))
        assertEquals(true, isBrief("```\n${"word ".repeat(40)}\n```"))
        assertEquals(false, isBrief("```\n${"word ".repeat(60)}\n```"))
        assertEquals(false, isBrief("```ts\n${"send();\n".repeat(7)}```"))
        assertEquals(false, isBrief("| It says | Do this |\n| --- | --- |\n| No | Wait |"))
    }

    @Test
    fun readsACodeBlockAmongWordsAsOneRunOfInlineCode() {
        assertEquals(
            listOf(text("Use"), text(" "), RichSegment(Code, "for i in range(3): print(i)"), text(" "), text("to count.")),
            parseRichLine("Use\n```python\nfor i in range(3):\n    print(i)\n```\nto count.", ::parseRichInline),
        )
        assertEquals(parseRichInline("Pick `x`."), parseRichLine("Pick `x`.", ::parseRichInline))
    }
}
