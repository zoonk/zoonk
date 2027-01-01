package com.zoonk.android.ui.richtext

/**
 * Lesson text is Markdown limited to emphasis, short lists, GFM tables of data, fenced code blocks,
 * inline code and `$...$` math (main's `@zoonk/learn/rich-text/rich-text-parser`). This parser covers exactly
 * that subset, so generated headings or links can never change a screen's layout.
 */
enum class SegmentKind { Bold, Code, DisplayMath, Italic, Math, Text }

/**
 * A run of lesson text with one formatting primitive. `marked` runs are a sentence the screen
 * points at, such as the one a question rests on, read again after a wrong answer; `underlined`
 * runs are a teaching screen's main idea phrase.
 */
data class RichSegment(
    val kind: SegmentKind,
    val text: String,
    val marked: Boolean = false,
    val underlined: Boolean = false,
)

sealed interface RichBlock {
    data class Paragraph(
        val lines: List<List<RichSegment>>,
    ) : RichBlock

    /**
     * A numbered list starts at its first item's number, as in CommonMark, so steps split by a code
     * block or an example's frame number on; [start] is null for bullets.
     */
    data class ListBlock(
        val items: List<List<RichSegment>>,
        val start: Int?,
    ) : RichBlock

    data class Table(
        val align: List<TableAlign?>,
        val header: List<List<RichSegment>>,
        val rows: List<List<List<RichSegment>>>,
    ) : RichBlock

    data class Code(
        val code: String,
        val language: String?,
        val marked: List<IntRange> = emptyList(),
        val title: String? = null,
    ) : RichBlock
}

private data class MathSpan(
    val content: String,
    val start: Int,
    val end: Int,
    val display: Boolean,
)

private val UPPERCASE_LETTER = Regex("\\p{Lu}")
private val BEFORE_FORMULA = Regex("[\\p{Ps}\\p{Pi}\\p{Pd}\"'\\u2212]")

// JavaScript's `\s`, spelled out: the JVM's `\s` is ASCII only, and Android's ICU regex rejects `(?U)`.
private const val SPACE = "[\\t\\n\\u000B\\f\\r \\u00A0\\u1680\\u2000-\\u200A\\u2028\\u2029\\u202F\\u205F\\u3000\\uFEFF]"
private val MATH_WHITESPACE = Regex(SPACE)
private val PRICE_AFTER_SIGN = Regex("^$SPACE?[0-9]")
private val UNORDERED_ITEM = Regex("^$SPACE*[-*•]$SPACE+(.+)$")
private val ORDERED_ITEM = Regex("^$SPACE*([0-9]{1,3})[.)]$SPACE+(.+)$")
private val LINE_BREAK = Regex("$SPACE*\\n$SPACE*")
private val LINE_END = Regex("\\r?\\n")

private fun isMathWhitespaceAt(
    text: String,
    index: Int,
): Boolean = text.getOrNull(index)?.let { MATH_WHITESPACE.matches(it.toString()) } ?: true

private fun isDigitAt(
    text: String,
    index: Int,
): Boolean = text.getOrNull(index)?.let { it in '0'..'9' } ?: false

private fun isEscaped(
    text: String,
    index: Int,
): Boolean = index > 0 && text[index - 1] == '\\'

/** "R$ 80", "US$5" and "C$ 12" are currency signs, never math delimiters. */
private fun isCurrencySign(
    text: String,
    index: Int,
): Boolean {
    val before = text.getOrNull(index - 1) ?: return false
    val priceAfter = PRICE_AFTER_SIGN.containsMatchIn(text.substring(index + 1))
    return UPPERCASE_LETTER.matches(before.toString()) && priceAfter
}

private fun isDelimiter(
    text: String,
    index: Int,
): Boolean = !isEscaped(text, index) && !isCurrencySign(text, index)

/**
 * A closing `$` has text right before it and no digit right after, so prices like "$5 and $10"
 * stay text (Pandoc's rule), and a currency sign like "R$ 80" never closes math.
 */
private tailrec fun findInlineMathClose(
    text: String,
    from: Int,
): Int? {
    val index = text.indexOf('$', from)
    if (index == -1) return null

    if (isEscaped(text, index)) return findInlineMathClose(text, index + 1)

    val isClose =
        isDelimiter(text, index) &&
            !isMathWhitespaceAt(text, index - 1) &&
            !isDigitAt(text, index + 1) &&
            !opensFormulaAfterPunctuation(text, index)
    return if (isClose) index else null
}

/**
 * A `$` right after a bracket, quote or dash that starts a formula of its own opens that formula,
 * so in `$200 ($B > 0$)` and `$5 "$x$"` the price stays text, while `$]0, 1[$` still closes.
 */
private fun opensFormulaAfterPunctuation(
    text: String,
    index: Int,
): Boolean {
    val before = text.getOrNull(index - 1) ?: return false
    return BEFORE_FORMULA.matches(before.toString()) && matchInlineMathAt(text, index) != null
}

private fun matchInlineMathAt(
    text: String,
    start: Int,
): MathSpan? {
    if (isMathWhitespaceAt(text, start + 1)) return null

    val close = findInlineMathClose(text, start + 2) ?: return null
    return MathSpan(text.substring(start + 1, close), start, close + 1, display = false)
}

private tailrec fun findDollarMath(
    text: String,
    from: Int = 0,
): MathSpan? {
    val start = text.indexOf('$', from)
    if (start == -1) return null

    if (!isDelimiter(text, start)) return findDollarMath(text, start + 1)

    if (text.startsWith("$$", start)) {
        val close = text.indexOf("$$", start + 2)
        if (close == -1) return findDollarMath(text, start + 1)

        val content = text.substring(start + 2, close).trim { MATH_WHITESPACE.matches(it.toString()) }
        if (content.isNotEmpty()) return MathSpan(content, start, close + 2, display = true)

        return findDollarMath(text, close + 2)
    }

    return matchInlineMathAt(text, start) ?: findDollarMath(text, start + 1)
}

private data class Delimiters(
    val open: String,
    val close: String,
    val display: Boolean,
)

private val BRACKETS =
    listOf(
        Delimiters("\\\\(", "\\\\)", display = false),
        Delimiters("\\\\[", "\\\\]", display = true),
        Delimiters("\\(", "\\)", display = false),
        Delimiters("\\[", "\\]", display = true),
    )

private fun findMathOutsideCode(text: String): MathSpan? {
    val brackets =
        BRACKETS.mapNotNull { (open, close, display) ->
            val start = text.indexOf(open)
            val end = if (start == -1) -1 else text.indexOf(close, start + open.length)
            if (end < 0) null else MathSpan(text.substring(start + open.length, end), start, end + close.length, display)
        }

    return (listOfNotNull(findDollarMath(text)) + brackets).minByOrNull { it.start }
}

/** Inline code comes first, as in CommonMark, so a `$` inside it is code, never a delimiter. */
private fun findMath(text: String): MathSpan? {
    val code = findCode(text) ?: return findMathOutsideCode(text)

    return findMathOutsideCode(text.substring(0, code.start))
        ?: findMath(text.substring(code.end))?.let { it.copy(start = it.start + code.end, end = it.end + code.end) }
}

private fun MarkupKind.toSegmentKind(): SegmentKind =
    when (this) {
        MarkupKind.Bold -> SegmentKind.Bold
        MarkupKind.Code -> SegmentKind.Code
        MarkupKind.Italic -> SegmentKind.Italic
        MarkupKind.Text -> SegmentKind.Text
    }

/** An escaped `\$` is a dollar sign that isn't math. */
private fun parseMarkup(text: String): List<RichSegment> =
    parseInlineMarkup(text).map { (kind, content) ->
        RichSegment(kind.toSegmentKind(), if (kind == MarkupKind.Text) content.replace("\\$", "$") else content)
    }

/** A question, an option or a label is one line: its line breaks read as spaces. */
fun toOneLine(text: String): String = text.replace(LINE_BREAK, " ")

/** Keep the source for matching a quoted phrase. Announcements supply the learner's math words. */
fun plainText(
    text: String,
    words: MathWords? = null,
): String = parseRichLine(text, ::parseRichInline).plain(words)

private fun List<RichSegment>.plain(words: MathWords?): String =
    joinToString("") {
        if (words != null &&
            (it.kind == SegmentKind.Math || it.kind == SegmentKind.DisplayMath)
        ) {
            typesetMath(it.text, words).spoken
        } else {
            it.text
        }
    }

private val ENDS_IN_PUNCTUATION = Regex("""\p{P}$""")

/**
 * A text of several lines as TalkBack should hear it (main's `speakRichBlocks`). A table and a code block are each their own
 * region with its own label, so they're left out, except a table with no words around it: its header says what it compares. A line that ends without punctuation gets a comma, for a pause.
 */
fun spokenBlocks(
    text: String,
    words: MathWords,
): String {
    val blocks = parseRichBlocks(text)
    val prose =
        blocks
            .flatMap { block ->
                when (block) {
                    is RichBlock.Paragraph -> {
                        block.lines.map { it.plain(words) }
                    }

                    is RichBlock.ListBlock -> {
                        block.items.mapIndexed { index, item -> block.start?.let { "${it + index}. " }.orEmpty() + item.plain(words) }
                    }

                    is RichBlock.Code, is RichBlock.Table -> {
                        emptyList()
                    }
                }
            }.map(String::trim)
            .filter(String::isNotEmpty)
    val lines =
        prose.ifEmpty {
            blocks
                .filterIsInstance<RichBlock.Table>()
                .flatMap { it.header }
                .map { it.plain(words).trim() }
                .filter(String::isNotEmpty)
        }

    return lines.withIndex().joinToString(" ") { (index, line) ->
        if (index < lines.lastIndex && !ENDS_IN_PUNCTUATION.containsMatchIn(line)) "$line," else line
    }
}

/** Math first, so emphasis markers never touch LaTeX; `findMath` leaves inline code whole. */
fun parseRichInline(text: String): List<RichSegment> =
    splitLessonMath(text).flatMap { if (it.kind == SegmentKind.Text) parseMarkup(it.text) else listOf(it) }

internal fun splitLessonMath(text: String): List<RichSegment> {
    if (text.isEmpty()) return emptyList()
    val math = findMath(text) ?: return listOf(RichSegment(SegmentKind.Text, text))
    val before = text.substring(0, math.start)

    return (if (before.isEmpty()) emptyList() else listOf(RichSegment(SegmentKind.Text, before))) +
        RichSegment(if (math.display) SegmentKind.DisplayMath else SegmentKind.Math, math.content) +
        splitLessonMath(text.substring(math.end))
}

private sealed interface Line {
    data object Blank : Line

    data class Item(
        val text: String,
        val number: Int?,
    ) : Line

    data class Text(
        val text: String,
    ) : Line
}

private fun classifyLine(line: String): Line {
    UNORDERED_ITEM.find(line)?.let { return Line.Item(it.groupValues[1], number = null) }
    ORDERED_ITEM.find(line)?.let { return Line.Item(it.groupValues[2], number = it.groupValues[1].toInt()) }
    return line.trim().let { if (it.isEmpty()) Line.Blank else Line.Text(it) }
}

private fun appendLine(
    blocks: List<RichBlock>,
    line: Line,
    previous: Line?,
): List<RichBlock> {
    val last = blocks.lastOrNull()
    val head = blocks.dropLast(1)

    return when (line) {
        Line.Blank -> {
            blocks
        }

        is Line.Item -> {
            val inline = parseRichInline(line.text)
            if (last is RichBlock.ListBlock && (last.start == null) == (line.number == null) && previous is Line.Item) {
                head + last.copy(items = last.items + listOf(inline))
            } else {
                blocks + RichBlock.ListBlock(listOf(inline), line.number)
            }
        }

        is Line.Text -> {
            val inline = parseRichInline(line.text)
            if (last is RichBlock.Paragraph && previous is Line.Text) {
                head + last.copy(lines = last.lines + listOf(inline))
            } else {
                blocks + RichBlock.Paragraph(listOf(inline))
            }
        }
    }
}

private fun parseTextLines(lines: List<String>): List<RichBlock> {
    val classified = lines.map(::classifyLine)

    return classified.foldIndexed(emptyList()) { index, blocks, line ->
        appendLine(blocks, line, classified.getOrNull(index - 1))
    }
}

/** A code block or a table that starts on this line, with the line after it. Code comes first, so a `|` in it is code. */
private fun readBlockAt(
    lines: List<String>,
    index: Int,
): Pair<RichBlock, Int>? {
    readCodeFence(lines, index)?.let { return RichBlock.Code(it.code, it.language, it.marked, it.title) to it.end }

    val read = readMarkdownTable(lines, index) ?: return null
    val (align, header, rows) = read.table

    return RichBlock.Table(
        align = align,
        header = header.map(::parseRichInline),
        rows = rows.map { row -> row.map(::parseRichInline) },
    ) to read.end
}

private fun readBlocks(
    lines: List<String>,
    from: Int,
): List<RichBlock> {
    val (index, read) =
        (from until lines.size).firstNotNullOfOrNull { index -> readBlockAt(lines, index)?.let { index to it } }
            ?: return parseTextLines(lines.subList(from, lines.size))
    val (block, end) = read

    return parseTextLines(lines.subList(from, index)) + block + readBlocks(lines, end)
}

fun parseRichBlocks(text: String): List<RichBlock> = readBlocks(text.split(LINE_END), 0)

/** As many lines of code as stand under large words on a phone, and how much of one fits there (main's `BRIEF`). */
private const val BRIEF_LINES = 6
private const val BRIEF_CHARACTERS = 40

data class WordsAndFigures(
    val words: String,
    val figures: String,
    val after: String,
) {
    /** A prompt or a command, which stands under its words, and never a table or a file someone reads through. */
    val isBrief: Boolean
        get() {
            val blocks = parseRichBlocks(figures)
            val lines = blocks.filterIsInstance<RichBlock.Code>().flatMap { it.code.split("\n") }
            val shown = lines.sumOf { maxOf(1, (it.length + BRIEF_CHARACTERS - 1) / BRIEF_CHARACTERS) }
            return blocks.all { it is RichBlock.Code } && shown <= BRIEF_LINES
        }
}

/** The line after the code and tables that start on this one, one right after the other. */
private fun findFiguresEnd(
    lines: List<String>,
    index: Int,
): Int {
    val next = (index until lines.size).firstOrNull { lines[it].isNotBlank() } ?: return index
    val (_, end) = readBlockAt(lines, next) ?: return index
    return findFiguresEnd(lines, end)
}

/**
 * A text with one run of code and tables, as what they are and the words before and after them. Null for any other text.
 */
fun splitAtFigures(text: String): WordsAndFigures? {
    val lines = text.split(LINE_END)
    val start = lines.indices.firstOrNull { readBlockAt(lines, it) != null } ?: return null
    val words = lines.take(start).joinToString("\n").trim()
    val end = findFiguresEnd(lines, start)
    val after = lines.drop(end).joinToString("\n").trim()
    val isSplitAgain = parseRichBlocks(after).any { it is RichBlock.Code || it is RichBlock.Table }
    return if (words.isEmpty() || isSplitAgain) null else WordsAndFigures(words, lines.subList(start, end).joinToString("\n"), after)
}

private val SPACE_SEGMENT = RichSegment(SegmentKind.Text, " ")

private fun inlineCode(code: String): RichSegment = RichSegment(SegmentKind.Code, oneLineCode(code))

/**
 * Text drawn on one line, such as a heading or an answer quoted in a sentence (main's
 * `parseRichLine`): [parseProse] reads its words, and a code block in it reads as one run of
 * inline code, with a space between it and the words around it.
 */
fun parseRichLine(
    text: String,
    parseProse: (String) -> List<RichSegment>,
): List<RichSegment> {
    val lines = text.split(LINE_END)
    val fences = findCodeFences(lines)
    if (fences.isEmpty()) return parseProse(text)

    val pieces =
        fences.flatMapIndexed { index, fence ->
            val from = fences.getOrNull(index - 1)?.end ?: 0
            listOf(parseProse(lines.subList(from, fence.start).joinToString("\n")), listOf(inlineCode(fence.code)))
        } + listOf(parseProse(lines.subList(fences.last().end, lines.size).joinToString("\n")))

    return pieces
        .filter { piece -> piece.any { it.text.isNotBlank() } }
        .flatMapIndexed { index, piece -> if (index == 0) piece else listOf(SPACE_SEGMENT) + piece }
}

private fun List<RichSegment>.shownText(): String = joinToString("") { it.text }

/** Only words can be cut; a formula or code is marked whole once the quote reaches into it. */
private fun RichSegment.canSplit(): Boolean = kind == SegmentKind.Text || kind == SegmentKind.Bold || kind == SegmentKind.Italic

private fun markSegment(
    segment: RichSegment,
    start: Int,
    end: Int,
    mark: (RichSegment) -> RichSegment,
): List<RichSegment> {
    val from = maxOf(0, start)
    val to = minOf(segment.text.length, end)

    return when {
        from >= to -> {
            listOf(segment)
        }

        !segment.canSplit() -> {
            listOf(mark(segment))
        }

        else -> {
            listOf(
                segment.copy(text = segment.text.substring(0, from)),
                mark(segment.copy(text = segment.text.substring(from, to))),
                segment.copy(text = segment.text.substring(to)),
            ).filter { it.text.isNotEmpty() }
        }
    }
}

private fun markLine(
    segments: List<RichSegment>,
    quote: String,
    mark: (RichSegment) -> RichSegment,
): List<RichSegment>? {
    val start = segments.shownText().indexOf(quote)
    if (start == -1) return null

    val end = start + quote.length
    var offset = 0

    return segments.flatMap { segment ->
        markSegment(segment, start - offset, end - offset, mark).also { offset += segment.text.length }
    }
}

private fun markLines(
    lines: List<List<RichSegment>>,
    quote: String,
    mark: (RichSegment) -> RichSegment,
): List<List<RichSegment>>? {
    lines.forEachIndexed { index, line ->
        val marked = markLine(line, quote, mark)
        if (marked != null) return lines.mapIndexed { at, other -> if (at == index) marked else other }
    }

    return null
}

private fun markBlock(
    block: RichBlock,
    quote: String,
    mark: (RichSegment) -> RichSegment,
): RichBlock? =
    when (block) {
        is RichBlock.Paragraph -> markLines(block.lines, quote, mark)?.let { block.copy(lines = it) }
        is RichBlock.ListBlock -> markLines(block.items, quote, mark)?.let { block.copy(items = it) }
        is RichBlock.Table, is RichBlock.Code -> null
    }

/**
 * A quote is written like lesson text, Markdown marks included, so it's compared by the words it
 * shows, read as its line is: a list item without its marker ("- ", "1. "). One that cuts a mark
 * in two shows the mark itself, which no line shows.
 */
private fun shownQuote(quote: String): String =
    when (val line = classifyLine(quote.trim())) {
        Line.Blank -> ""
        is Line.Item -> parseRichInline(line.text).shownText()
        is Line.Text -> parseRichInline(line.text).shownText()
    }

fun markRichInline(
    segments: List<RichSegment>,
    quote: String,
): List<RichSegment> {
    val shown = shownQuote(quote)
    return shown.takeIf { it.isNotEmpty() }?.let { markLine(segments, it) { segment -> segment.copy(marked = true) } } ?: segments
}

/**
 * The blocks with one sentence marked: the first paragraph line or list item that shows the
 * quote's words. A quote no line shows marks nothing.
 */
fun markRichBlocks(
    blocks: List<RichBlock>,
    quote: String,
): List<RichBlock> = markBlocks(blocks, quote) { it.copy(marked = true) }

/** The blocks with a teaching screen's main idea phrase underlined, found as [markRichBlocks] finds its quote. */
fun underlineRichBlocks(
    blocks: List<RichBlock>,
    phrase: String,
): List<RichBlock> = markBlocks(blocks, phrase) { it.copy(underlined = true) }

private fun markBlocks(
    blocks: List<RichBlock>,
    quote: String,
    mark: (RichSegment) -> RichSegment,
): List<RichBlock> {
    val shown = shownQuote(quote).takeIf { it.isNotEmpty() } ?: return blocks

    blocks.forEachIndexed { index, block ->
        val marked = markBlock(block, shown, mark)
        if (marked != null) return blocks.mapIndexed { at, other -> if (at == index) marked else other }
    }

    return blocks
}
