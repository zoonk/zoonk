package com.zoonk.android.feature.questions

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.zoonk.android.ui.code.CodeBlock
import com.zoonk.android.ui.code.CodeSnippet
import com.zoonk.android.ui.components.ReadingText
import com.zoonk.android.ui.components.keptWhole
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.richtext.RichSegment
import com.zoonk.android.ui.richtext.RichTable
import com.zoonk.android.ui.richtext.RichText
import com.zoonk.android.ui.richtext.RichTextLine
import com.zoonk.android.ui.richtext.SegmentKind
import com.zoonk.android.ui.richtext.SpokenText
import com.zoonk.android.ui.richtext.TableAlign
import com.zoonk.android.ui.richtext.parseRichInline
import com.zoonk.android.ui.richtext.parseRichLine
import com.zoonk.android.ui.richtext.readCodeFence
import com.zoonk.android.ui.richtext.readMarkdownTable
import com.zoonk.android.ui.richtext.readWholeCodeFence
import com.zoonk.android.ui.richtext.richText
import com.zoonk.android.ui.richtext.typesetMoney

internal sealed interface ItemBlock {
    data class Paragraph(
        val segments: List<RichSegment>,
    ) : ItemBlock

    data class Table(
        val align: List<TableAlign?>,
        val header: List<List<RichSegment>>,
        val rows: List<List<List<RichSegment>>>,
    ) : ItemBlock

    data class Code(
        val code: String,
        val language: String?,
    ) : ItemBlock
}

/**
 * A question's context, a set's passage or an explanation (main's `ItemText`): paragraphs, data
 * tables, fenced code blocks and lesson inline text (code, bold, italics and `$…$` math, found by
 * the lessons' rule, so "$5" stays money), as item writers are told. Anything else stays text.
 */
@Composable
fun ItemText(
    text: String,
    modifier: Modifier = Modifier,
    style: TextStyle = LocalTextStyle.current,
) {
    val locale = currentLocale()
    // Money set as the answers beside it are, so it reads one way on the screen; a question's other digits stay as written.
    val blocks =
        remember(text, locale) {
            parseItemText(text).map { block ->
                when (block) {
                    is ItemBlock.Paragraph -> {
                        block.copy(segments = typesetMoney(block.segments, locale))
                    }

                    is ItemBlock.Table -> {
                        block.copy(
                            header = block.header.map { typesetMoney(it, locale) },
                            rows = block.rows.map { row -> row.map { typesetMoney(it, locale) } },
                        )
                    }

                    is ItemBlock.Code -> {
                        block
                    }
                }
            }
        }

    Column(modifier, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        blocks.forEach { block ->
            when (block) {
                is ItemBlock.Paragraph -> {
                    RichTextLine(richText(block.segments), Modifier, style)
                }

                is ItemBlock.Table -> {
                    RichTable(block.align, block.header.map { richText(it) }, block.rows.map { row -> row.map { richText(it) } })
                }

                is ItemBlock.Code -> {
                    CodeBlock(block.code, block.language)
                }
            }
        }
    }
}

/**
 * One line of an option, a step or an entry, with its emphasis and math (main's `ItemLine`). A line
 * that is one code block, such as an option that is a program, shows it as code.
 */
@Composable
fun ItemLine(
    text: String,
    modifier: Modifier = Modifier,
    style: TextStyle = LocalTextStyle.current,
    maxLines: Int = Int.MAX_VALUE,
) {
    val code = remember(text) { readWholeCodeFence(text) }
    if (code != null) {
        CodeSnippet(code.code, code.language, modifier, maxLines)
        return
    }

    RichTextLine(itemLine(text), modifier, style, maxLines)
}

/** An item line as [ItemLine] shows it, with the words TalkBack says for its math. */
@Composable
fun itemLine(text: String): SpokenText = richText(remember(text) { parseItemLine(text) })

/** What TalkBack says for an item line: its words, with its math read out. */
@Composable
fun spokenItemLine(text: String): String = itemLine(text).let { it.spoken ?: it.text.text }

/**
 * The question itself, with its math, as a TalkBack heading; quiet once it's graded. A [translation]
 * reads under it in the learner's language. A verdict's reveal scrolls it away whole ([keptWhole]).
 */
@Composable
fun QuestionTitle(
    text: String,
    modifier: Modifier = Modifier,
    graded: Boolean = false,
    translation: String = "",
) {
    val style = MaterialTheme.typography.titleLarge.copy(lineHeight = 27.sp)
    Column(modifier.keptWhole(), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        RichText(
            text = text,
            modifier =
                Modifier.semantics {
                    heading()
                    liveRegion = LiveRegionMode.Polite
                },
            style = if (graded) style.copy(color = MaterialTheme.colorScheme.onSurfaceVariant) else style,
        )
        if (translation.isNotBlank()) {
            ReadingText(translation, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyLarge)
        }
    }
}

internal fun parseItemText(text: String): List<ItemBlock> {
    val lines = text.split(LINE_END)
    val blocks = mutableListOf<ItemBlock>()
    var index = 0

    while (index < lines.size) {
        if (lines[index].isBlank()) {
            index++
            continue
        }

        val fence = readCodeFence(lines, index)
        if (fence != null) {
            blocks += ItemBlock.Code(fence.code, fence.language)
            index = fence.end
            continue
        }

        val read = readMarkdownTable(lines, index)
        if (read != null) {
            blocks +=
                ItemBlock.Table(
                    align = read.table.align,
                    header = read.table.header.map(::parseInline),
                    rows = read.table.rows.map { row -> row.map(::parseInline) },
                )
            index = read.end
            continue
        }

        var end = index + 1
        while (end < lines.size && lines[end].isNotBlank() && readMarkdownTable(lines, end) == null &&
            readCodeFence(lines, end) == null
        ) {
            end++
        }
        blocks += ItemBlock.Paragraph(parseInline(lines.subList(index, end).joinToString("\n") { it.trim() }))
        index = end
    }

    return blocks
}

/** A code block in the line reads as one run of inline code. */
internal fun parseItemLine(text: String): List<RichSegment> = parseRichLine(text) { parseInline(it.trim().replace(LINE_BREAKS, " ")) }

private fun parseInline(text: String): List<RichSegment> =
    parseRichInline(text).map { if (it.kind in PROSE) it.copy(text = keepAmountsTogether(it.text)) else it }

/** "R$ 5" and "5 %" never break between the sign and the amount. */
private fun keepAmountsTogether(text: String): String =
    text
        .replace(SIGN_THEN_AMOUNT, "$1$NO_BREAK_SPACE")
        .replace(AMOUNT_THEN_SIGN, "$1$NO_BREAK_SPACE")

private val PROSE = setOf(SegmentKind.Text, SegmentKind.Bold, SegmentKind.Italic)
private val LINE_END = Regex("\\r?\n")
private val LINE_BREAKS = Regex("\\s*\\r?\\n\\s*")
private val SIGN_THEN_AMOUNT = Regex("(\\p{Sc})[ \\t](?=\\d)")
private val AMOUNT_THEN_SIGN = Regex("(\\d)[ \\t](?=[\\p{Sc}%])")
private const val NO_BREAK_SPACE = '\u00A0'

/** One line of [this] style, so a symbol beside it grows with the font. */
@Composable
internal fun TextStyle.lineHeightDp(): Dp = with(LocalDensity.current) { lineHeight.toDp() }
