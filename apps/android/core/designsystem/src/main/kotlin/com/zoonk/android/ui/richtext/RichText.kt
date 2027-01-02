package com.zoonk.android.ui.richtext

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.takeOrElse
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.semantics.CollectionInfo
import androidx.compose.ui.semantics.CollectionItemInfo
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.collectionInfo
import androidx.compose.ui.semantics.collectionItemInfo
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import com.zoonk.android.feature.activities.code.CodeLanguages
import com.zoonk.android.ui.code.CodeBlock
import com.zoonk.android.ui.code.CodeSnippet
import com.zoonk.android.ui.code.currentCodeLanguages
import com.zoonk.android.ui.code.isProgramOutput
import com.zoonk.android.ui.code.readCommands
import com.zoonk.android.ui.code.withBreakPoints
import com.zoonk.android.ui.components.ReadingText
import com.zoonk.android.ui.components.arrowKeyScroll
import com.zoonk.android.ui.components.fadingHorizontalScroll
import com.zoonk.android.ui.components.focusRing
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.theme.GeistMono
import com.zoonk.android.ui.theme.layoutEnd
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk
import java.util.Locale

/**
 * Lesson text with paragraphs, short lists and tables of data, as the step contract allows, and
 * the `mark` sentence highlighted where the text shows it (main's `RichTextBlocks`). Paragraphs
 * take `style` (the surrounding `LocalTextStyle` by default); tables use the smaller body size.
 * `literalNumbers` keeps numbers as written, for text whose digits are characters (main's
 * `LessonRichText`). A teaching screen also draws its `underline` phrase with a hand-drawn line and,
 * with [marksTerms], its bold term on a highlighter, so the term stays bold and the marks are only
 * drawing. [canCopy] puts a button on its code, for what someone takes to their own editor.
 */
@Composable
fun RichText(
    text: String,
    modifier: Modifier = Modifier,
    mark: String? = null,
    style: TextStyle = LocalTextStyle.current,
    literalNumbers: Boolean = false,
    underline: String? = null,
    marksTerms: Boolean = false,
    canCopy: Boolean = false,
) {
    val locale = currentLocale()
    val languages = currentCodeLanguages()
    val blocks =
        remember(text, mark, underline, locale, literalNumbers) {
            val parsed = parseRichBlocks(text)
            val marked = if (mark.isNullOrEmpty()) parsed else markRichBlocks(parsed, mark)
            val underlined = if (underline.isNullOrEmpty()) marked else underlineRichBlocks(marked, underline)
            if (literalNumbers) underlined else underlined.map { typesetBlock(it, locale) }
        }

    val shown = remember(blocks, languages) { joinOutputs(blocks, languages) }

    Column(modifier, verticalArrangement = Arrangement.spacedBy(BLOCK_GAP)) {
        shown.forEach { (block, output) ->
            when (block) {
                is RichBlock.Paragraph -> {
                    RichLines(block.lines, style, marksTerms)
                }

                is RichBlock.ListBlock -> {
                    RichList(block, style, marksTerms)
                }

                is RichBlock.Table -> {
                    RichTable(
                        block.align,
                        block.header.map { richText(it) },
                        block.rows.map { row ->
                            row.map { richText(it) }
                        },
                    )
                }

                is RichBlock.Code -> {
                    CodeBlock(block.code, block.language, marked = block.marked, title = block.title, output = output, canCopy = canCopy)
                }
            }
        }
    }
}

/** Each block with what the terminal prints after it, which goes with the commands right above. */
private fun joinOutputs(
    blocks: List<RichBlock>,
    languages: CodeLanguages,
): List<Pair<RichBlock, String?>> {
    val outputs =
        blocks.mapIndexed { index, block ->
            val above = blocks.getOrNull(index - 1) as? RichBlock.Code
            (block as? RichBlock.Code)?.code?.takeIf {
                isProgramOutput(block.language, block.title) && above != null &&
                    readCommands(above.code, above.language, above.title, languages) != null
            }
        }
    return blocks.indices.filter { outputs[it] == null }.map { blocks[it] to outputs.getOrNull(it + 1) }
}

/**
 * One line of lesson text (a question, an option, a label) with its emphasis and math, and the
 * `mark` sentence highlighted when the line shows it (main's `LessonRichText`). Past [maxLines] it
 * ends in an ellipsis. A line that is one code block, such as an option that is a program, shows it
 * as code; a code block among words reads as inline code.
 */
@Composable
fun RichInlineText(
    text: String,
    modifier: Modifier = Modifier,
    mark: String? = null,
    style: TextStyle = LocalTextStyle.current,
    maxLines: Int = Int.MAX_VALUE,
) {
    val code = remember(text) { readWholeCodeFence(text) }
    if (code != null) {
        CodeSnippet(code.code, code.language, modifier)
        return
    }

    RichTextLine(richLine(text, mark), modifier, style, maxLines)
}

@Composable
fun richLine(
    text: String,
    mark: String? = null,
): SpokenText {
    val locale = currentLocale()
    val segments =
        remember(text, mark, locale) {
            val parsed = parseRichLine(text) { parseRichInline(toOneLine(it)) }
            typeset(if (mark.isNullOrEmpty()) parsed else markRichInline(parsed, mark), locale)
        }

    return richText(segments)
}

/**
 * A formula on its own, such as a worked example's `math` (main draws these as display math):
 * typeset as text, centered, and scrolling sideways when it's wider than the screen. TalkBack reads
 * it in words ("1 over 4").
 */
@Composable
fun MathText(
    latex: String,
    modifier: Modifier = Modifier,
    style: TextStyle = LocalTextStyle.current,
) {
    val words = rememberMathWords()
    val math = remember(latex, words) { typesetMath(latex, words) }
    DisplayMath(SpokenText(math.text, math.spoken), modifier, style)
}

internal val BLOCK_GAP = 12.dp
internal val ITEM_GAP = 6.dp
private val MARKER_WIDTH = 20.dp
internal val MARKER_GAP = 4.dp

@Composable
fun rememberMathWords(): MathWords {
    val resources = LocalResources.current
    return remember(resources) { MathWords.from(resources) }
}

@Immutable
data class SpokenText(
    val text: AnnotatedString,
    val spoken: String? = null,
)

private fun typeset(
    segments: List<RichSegment>,
    locale: Locale,
    group: Boolean = true,
): List<RichSegment> =
    segments.mapIndexed { index, segment ->
        if (!segment.isProse) return@mapIndexed segment

        val before =
            segments
                .getOrNull(index - 1)
                ?.takeIf { it.isProse }
                ?.text
                .orEmpty()
        val after =
            segments
                .getOrNull(index + 1)
                ?.takeIf { it.isProse }
                ?.text
                .orEmpty()
        var text = typesetNumbers(locale, segment.text, group)
        if (before.lastOrNull()?.let { it in '0'..'9' } == true && STARTS_WITH_WORD.containsMatchIn(text.trimStart())) {
            text = text.replaceFirst(LEADING_SPACE, "\u00A0")
        }
        if (STARTS_WITH_WORD.containsMatchIn(after)) {
            text = text.replace(NUMBER_AT_END, "\u00A0")
        }
        if (STARTS_WITH_AMOUNT.containsMatchIn(after)) {
            text = text.replace(EQUALS_AT_END, "\u00A0")
        }
        segment.copy(text = keepSpacedMarks(text))
    }

private val RichSegment.isProse: Boolean
    get() = kind != SegmentKind.Math && kind != SegmentKind.DisplayMath && kind != SegmentKind.Code

private val STARTS_WITH_WORD = Regex("^[\\p{L}%°]")
private val LEADING_SPACE = Regex("^[ \t]+")
private val NUMBER_AT_END = Regex("(?<=[0-9])[ \t]+$")
private val EQUALS_AT_END = Regex("(?<=[=≈])[ \t]+$")
private val STARTS_WITH_AMOUNT = Regex("^[−-]?(?:\\p{Lu}{0,2}\\p{Sc}[ \\u00A0]?)?[0-9]")

/** Keep a question's digits as written while keeping its numbers with their words. */
fun typesetMoney(
    segments: List<RichSegment>,
    locale: Locale,
): List<RichSegment> = typeset(segments, locale, group = false)

private fun typesetBlock(
    block: RichBlock,
    locale: Locale,
): RichBlock =
    when (block) {
        is RichBlock.Paragraph -> {
            block.copy(lines = block.lines.map { typeset(it, locale) })
        }

        is RichBlock.ListBlock -> {
            block.copy(items = block.items.map { typeset(it, locale) })
        }

        is RichBlock.Table -> {
            block.copy(
                header = block.header.map { typeset(it, locale) },
                rows =
                    block.rows.map { row ->
                        row.map { typeset(it, locale) }
                    },
            )
        }

        is RichBlock.Code -> {
            block
        }
    }

/** Main's `bg-warning/15`. */
private const val MARK_ALPHA = 0.15f

/** [marksTerms] puts bold runs, a teaching screen's new term, on the highlighter. */
@Composable
fun richText(
    segments: List<RichSegment>,
    marksTerms: Boolean = false,
): SpokenText {
    val words = rememberMathWords()

    return remember(segments, words, marksTerms) {
        var hasMath = false
        val spoken = StringBuilder()
        var markFrom: Int? = null
        var underlineFrom: Int? = null

        val text =
            buildAnnotatedString {
                segments.forEach { segment ->
                    val start = length

                    when (segment.kind) {
                        SegmentKind.Math, SegmentKind.DisplayMath -> {
                            val math = typesetMath(segment.text, words)
                            hasMath = true
                            appendMath(math, display = segment.kind == SegmentKind.DisplayMath)
                            spoken.append(math.spoken)
                        }

                        SegmentKind.Bold -> {
                            withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append(segment.text) }
                            if (marksTerms) addStringAnnotation(TextMarkKind.Highlight.tag, "", start, length)
                        }

                        SegmentKind.Italic -> {
                            withStyle(SpanStyle(fontStyle = FontStyle.Italic)) { append(segment.text) }
                        }

                        SegmentKind.Code -> {
                            withStyle(SpanStyle(fontFamily = GeistMono, fontSize = CODE_SIZE.em)) { append(withBreakPoints(segment.text)) }
                            addStringAnnotation(TextMarkKind.Code.tag, "", start, length)
                        }

                        SegmentKind.Text -> {
                            append(segment.text)
                        }
                    }

                    if (segment.kind != SegmentKind.Math && segment.kind != SegmentKind.DisplayMath) spoken.append(segment.text)
                    // One mark per marked run, so it spans a whole sentence or phrase.
                    val from = markFrom
                    if (segment.marked && from == null) markFrom = start
                    if (!segment.marked && from != null) {
                        addStringAnnotation(TextMarkKind.Highlight.tag, "", from, start)
                        markFrom = null
                    }
                    val underlineStart = underlineFrom
                    if (segment.underlined && underlineStart == null) underlineFrom = start
                    if (!segment.underlined && underlineStart != null) {
                        addStringAnnotation(TextMarkKind.Underline.tag, "", underlineStart, start)
                        underlineFrom = null
                    }
                }

                markFrom?.let { addStringAnnotation(TextMarkKind.Highlight.tag, "", it, length) }
                underlineFrom?.let { addStringAnnotation(TextMarkKind.Underline.tag, "", it, length) }
            }

        SpokenText(isolateRightToLeft(text), if (hasMath) spoken.toString() else null)
    }
}

private val LINE_BREAK = RichSegment(SegmentKind.Text, "\n")

/**
 * A paragraph's lines, each on its own line. A display formula (`$$…$$`) stands on its own line,
 * centered, between the text around it, as main draws it.
 */
@Composable
private fun RichLines(
    lines: List<List<RichSegment>>,
    style: TextStyle,
    marksTerms: Boolean,
) {
    val segments = lines.flatMapIndexed { index, line -> if (index == 0) line else listOf(LINE_BREAK) + line }

    RichTextLine(richText(segments, marksTerms), Modifier, style)
}

internal const val DISPLAY = "zoonk.display"
private const val INLINE = "zoonk.inline"

internal fun AnnotatedString.Builder.appendMath(
    math: TypesetMath,
    display: Boolean = false,
) {
    val text = math.text
    val stackedWords =
        text.getStringAnnotations(MATH_MARK, 0, text.length).any {
            it.item.startsWith("stack:") && ' ' in text.text.substring(it.start, it.end)
        }
    val start = length
    append(text)
    addStringAnnotation(if (display || stackedWords) DISPLAY else INLINE, math.spoken, start, length)
}

internal fun splitAtDisplayMath(text: AnnotatedString): List<SpokenText> {
    val parts = mutableListOf<SpokenText>()
    var start = 0

    fun prose(end: Int) {
        val raw = text.subSequence(start, end)
        val first = raw.indexOfFirst { !it.isWhitespace() }
        if (first < 0) return
        val line = raw.subSequence(first, raw.indexOfLast { !it.isWhitespace() } + 1)
        val spoken = StringBuilder(line.text)
        line.getStringAnnotations(INLINE, 0, line.length).asReversed().forEach {
            spoken.replace(it.start, it.end, it.item)
        }
        parts += SpokenText(line, spoken.toString().takeUnless { it == line.text })
    }

    text.getStringAnnotations(DISPLAY, 0, text.length).forEach {
        prose(it.start)
        val punctuation = text.text.drop(it.end).takeWhile { char -> char in ",.;:!?" }
        start = it.end + punctuation.length
        parts += SpokenText(text.subSequence(it.start, start), it.item + punctuation)
    }
    prose(text.length)
    return parts
}

@Composable
fun RichTextLine(
    text: SpokenText,
    modifier: Modifier,
    style: TextStyle,
    maxLines: Int = Int.MAX_VALUE,
) {
    if (text.text.hasStringAnnotations(DISPLAY, 0, text.text.length)) {
        Column(modifier, verticalArrangement = Arrangement.spacedBy(BLOCK_GAP)) {
            remember(text) { splitAtDisplayMath(text.text) }.forEach { part ->
                if (part.text.hasStringAnnotations(DISPLAY, 0, part.text.length)) {
                    DisplayMath(part, Modifier, style)
                } else {
                    Line(part, Modifier, style, maxLines)
                }
            }
        }
    } else {
        Line(text, modifier, style, maxLines)
    }
}

@Composable
private fun Line(
    text: SpokenText,
    modifier: Modifier,
    style: TextStyle,
    maxLines: Int,
    softWrap: Boolean = true,
) {
    val spoken = text.spoken
    val shown = remember(text.text) { withCodeRoom(text.text) }
    val marks = remember(text.text) { textMarks(text.text) }
    val formulas = remember(shown) { shown.getStringAnnotations(MATH_MARK, 0, shown.length) }
    val stacks = remember(formulas) { formulas.filter { it.item.startsWith("stack:") } }
    val measured = remember(shown) { shown.reserveStacks(stacks) }
    val measurer = if (stacks.isEmpty()) null else rememberTextMeasurer()
    val color = style.color.takeOrElse { LocalContentColor.current }
    val highlight = MaterialTheme.zoonk.warning.copy(alpha = MARK_ALPHA)
    val ink = MaterialTheme.zoonk.warning
    val code = MaterialTheme.colorScheme.surfaceContainerHigh

    ReadingText(
        text = measured,
        modifier = if (spoken == null) modifier else modifier.semantics { contentDescription = spoken },
        style = style,
        maxLines = maxLines,
        softWrap = softWrap,
        drawMarks =
            if (marks.isEmpty()) {
                null
            } else {
                { drawTextMarks(it, marks, highlight, ink, code) }
            },
        drawOverlay =
            if (formulas.isEmpty()) {
                null
            } else {
                { drawFormulaMarks(it, shown, formulas, stacks, measurer, color) }
            },
    )
}

@Composable
private fun DisplayMath(
    math: SpokenText,
    modifier: Modifier,
    style: TextStyle,
) {
    val scroll = rememberScrollState()
    var focused by remember { mutableStateOf(false) }

    Box(
        modifier
            .fillMaxWidth()
            .focusRing(focused, MaterialTheme.shapes.small)
            .fadingHorizontalScroll(scroll)
            .arrowKeyScroll(scroll) { focused = it },
        contentAlignment = Alignment.Center,
    ) {
        Line(math, Modifier, style, maxLines = 1, softWrap = false)
    }
}

@Composable
private fun RichList(
    block: RichBlock.ListBlock,
    style: TextStyle,
    marksTerms: Boolean,
) {
    Column(
        modifier = Modifier.semantics { collectionInfo = CollectionInfo(rowCount = block.items.size, columnCount = 1) },
        verticalArrangement = Arrangement.spacedBy(ITEM_GAP),
    ) {
        block.items.forEachIndexed { index, item ->
            Row(
                Modifier.semantics(mergeDescendants = true) {
                    collectionItemInfo = CollectionItemInfo(rowIndex = index, rowSpan = 1, columnIndex = 0, columnSpan = 1)
                },
                horizontalArrangement = Arrangement.spacedBy(MARKER_GAP),
            ) {
                ListMarker(block.start?.let { it + index }, style)

                RichTextLine(richText(item, marksTerms), Modifier.weight(1f).alignByBaseline(), style)
            }
        }
    }
}

@Composable
internal fun RowScope.ListMarker(
    number: Int?,
    style: TextStyle,
) {
    Text(
        text = if (number == null) "•" else "$number.",
        modifier =
            Modifier
                .widthIn(min = MARKER_WIDTH)
                .alignByBaseline()
                .then(if (number == null) Modifier.clearAndSetSemantics {} else Modifier),
        style = style.withTabularFigures(),
        textAlign = layoutEnd(),
    )
}
