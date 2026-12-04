package com.zoonk.android.ui.richtext

import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.style.ResolvedTextDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.isSpecified
import androidx.compose.ui.unit.sp
import com.zoonk.android.ui.theme.ZoonkRadius
import kotlin.math.PI
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.pow
import kotlin.math.sin

/**
 * A mark drawn behind or under lesson text: the highlighter (a quoted sentence, a teaching screen's term), inline
 * code's chip, or a hand-drawn underline.
 */
internal enum class TextMarkKind(
    val tag: String,
) {
    Highlight("zoonk.highlight"),
    Code("zoonk.code"),
    Underline("zoonk.underline"),
}

internal data class TextMark(
    val kind: TextMarkKind,
    val start: Int,
    val end: Int,
)

/** Boxes first, so an underline inside a highlighted run draws over it. */
internal fun textMarks(text: AnnotatedString): List<TextMark> =
    TextMarkKind.entries.flatMap { kind ->
        text.getStringAnnotations(kind.tag, 0, text.length).map { TextMark(kind, it.start, it.end) }
    }

/** Inline code is Geist Mono at this share of the text around it, as main's `text-[0.85em]`. */
internal const val CODE_SIZE = 0.85f

/** Main's chip: its padding beside the run, kept clear in the text, and above and below Geist Mono's own height. */
private val CODE_PADDING = 4.sp
private val CODE_PADDING_Y = 2.sp

/** Geist Mono's ascent and descent, the height main's chip fills around a run. */
private const val MONO_ASCENT = 1.005f
private const val MONO_DESCENT = 0.295f

/**
 * [text] with a chip's padding kept between each inline code run and the characters beside it, as
 * main's padding pushes them away. Android spreads a character's letter spacing half before and
 * half after it, so a space beside a run takes the padding once, and the chip covers the half on
 * the run's side, while anything else takes it twice, which keeps the chip clear of it.
 */
internal fun withCodeRoom(text: AnnotatedString): AnnotatedString {
    val runs = text.getStringAnnotations(TextMarkKind.Code.tag, 0, text.length)
    if (runs.isEmpty()) return text
    val inCode = { index: Int -> runs.any { index >= it.start && index < it.end } }
    val beside =
        runs
            .flatMap { listOf(it.start - 1, it.end) }
            .filter { it in text.indices && text[it] != '\n' && !inCode(it) }
            .distinct()

    return AnnotatedString
        .Builder(text)
        .apply {
            beside.forEach { index ->
                val room = if (text[index].isWhitespace()) CODE_PADDING else CODE_PADDING * 2
                addStyle(SpanStyle(letterSpacing = room), index, index + 1)
            }
        }.toAnnotatedString()
}

/** A mark's part on one line: its edges, its baseline, and whether the line reads right to left. */
internal data class LineSpan(
    val left: Float,
    val right: Float,
    val baseline: Float,
    val rtl: Boolean = false,
)

/** A mark's part on each line it covers, so it follows the text across line breaks. */
private fun TextLayoutResult.lineSpans(
    start: Int,
    end: Int,
): List<LineSpan> {
    if (end <= start || start >= layoutInput.text.length) return emptyList()
    val last = end.coerceAtMost(layoutInput.text.length) - 1

    return (getLineForOffset(start)..getLineForOffset(last)).mapNotNull { line ->
        val from = maxOf(start, getLineStart(line))
        val to = minOf(last, getLineEnd(line, visibleEnd = true) - 1)
        if (to < from) return@mapNotNull null
        val first = getBoundingBox(from)
        val final = getBoundingBox(to)
        LineSpan(
            minOf(first.left, final.left),
            maxOf(first.right, final.right),
            getLineBaseline(line),
            getParagraphDirection(from) == ResolvedTextDirection.Rtl,
        )
    }
}

internal fun DrawScope.drawTextMarks(
    layout: TextLayoutResult,
    marks: List<TextMark>,
    highlight: Color,
    ink: Color,
    code: Color,
) {
    val em = layout.em()

    marks.forEach { mark ->
        val spans = layout.lineSpans(mark.start, mark.end)
        when (mark.kind) {
            TextMarkKind.Highlight -> spans.forEach { drawHighlight(it, em, highlight) }
            TextMarkKind.Code -> drawCodeChip(spans, em, code)
            TextMarkKind.Underline -> drawUnderline(underlineStroke(spans, em), em, ink)
        }
    }
}

/**
 * Main's chip behind a run of inline code, on each line it covers: Geist Mono's height and a little
 * more, with the padding [withCodeRoom] keeps at the run's start and end. Where the run splits, each
 * piece ends flush, and no piece passes the column's edges.
 */
private fun DrawScope.drawCodeChip(
    spans: List<LineSpan>,
    em: Float,
    color: Color,
) {
    val pad = CODE_PADDING.toPx()
    val padY = CODE_PADDING_Y.toPx()
    val code = em * CODE_SIZE

    spans.forEachIndexed { index, span ->
        val opens = if (index == 0) pad else 0f
        val closes = if (index == spans.lastIndex) pad else 0f
        val left = (span.left - if (span.rtl) closes else opens).coerceAtLeast(0f)
        val right = (span.right + if (span.rtl) opens else closes).coerceAtMost(size.width)
        val top = span.baseline - code * MONO_ASCENT - padY
        drawRoundRect(
            color = color,
            topLeft = Offset(left, top),
            size = Size(right - left, code * (MONO_ASCENT + MONO_DESCENT) + padY * 2),
            cornerRadius = CornerRadius(ZoonkRadius.sm.toPx()),
        )
    }
}

/**
 * [text] with room in the spaces beside each word [drawWordBox] boxes, given as start and end offsets, as main's `<mark>`
 * padding keeps a whole space between the box and the next word. Punctuation and unspaced scripts stay where they are:
 * Android spreads letter spacing on both sides of a character, which would open a gap inside them.
 */
fun withWordBoxRoom(
    text: AnnotatedString,
    words: List<Pair<Int, Int>>,
): AnnotatedString {
    val spaces = words.flatMap { (start, end) -> listOf(start - 1, end) }.filter { it in text.indices && text[it] == ' ' }.distinct()
    if (spaces.isEmpty()) return text
    return AnnotatedString
        .Builder(text)
        .apply { spaces.forEach { addStyle(SpanStyle(letterSpacing = HIGHLIGHT_OUTSET.em), it, it + 1) } }
        .toAnnotatedString()
}

/** Main's `<mark>` behind a word inside a sentence: the highlighter's box on each line from [start] until [end]. */
fun DrawScope.drawWordBox(
    layout: TextLayoutResult,
    start: Int,
    end: Int,
    color: Color,
) {
    val em = layout.em()
    layout.lineSpans(start, end).forEach { drawHighlight(it, em, color) }
}

/**
 * A line under a word from [start] until [end], clear of the descenders as main's `underline-offset-4`: straight and
 * 2dp as `decoration-2`, or [wavy] as `decoration-wavy`, which marks a word heard as another.
 */
fun DrawScope.drawWordLine(
    layout: TextLayoutResult,
    start: Int,
    end: Int,
    color: Color,
    wavy: Boolean = false,
) {
    val em = layout.em()
    layout.lineSpans(start, end).forEach { span ->
        if (!wavy) {
            val y = span.baseline + em * LINE_DROP
            drawLine(color, Offset(span.left, y), Offset(span.right, y), strokeWidth = 2.dp.toPx())
            return@forEach
        }
        val center = span.baseline + em * WAVE_DROP
        val length = em * WAVE_LENGTH
        val step = length / WAVE_SAMPLES
        val path = Path().apply { moveTo(span.left, center) }
        var x = span.left
        while (x < span.right) {
            x = minOf(x + step, span.right)
            path.lineTo(x, center + em * WAVE_HEIGHT * sin(TAU * (x - span.left) / length))
        }
        drawPath(path, color, style = Stroke(maxOf(em * WAVE_WIDTH, 1.5.dp.toPx()), cap = StrokeCap.Round, join = StrokeJoin.Round))
    }
}

private fun TextLayoutResult.em(): Float {
    val fontSize = layoutInput.style.fontSize
    return with(layoutInput.density) { (if (fontSize.isSpecified) fontSize else 16.sp).toPx() }
}

/** A box from the cap height to below the baseline, a little past the words, with soft corners: a marker stroke. */
private fun DrawScope.drawHighlight(
    span: LineSpan,
    em: Float,
    color: Color,
) {
    val outset = em * HIGHLIGHT_OUTSET
    val top = span.baseline - em * HIGHLIGHT_ABOVE
    drawRoundRect(
        color = color,
        topLeft = Offset(span.left - outset, top),
        size = Size(span.right - span.left + outset * 2, span.baseline + em * HIGHLIGHT_BELOW - top),
        cornerRadius = CornerRadius(em * HIGHLIGHT_CORNER),
    )
}

/**
 * A pen's underline, as the concept draws it ("Lousa"): one wavy stroke just under the descenders,
 * as points on each line the phrase covers. The stroke runs along the whole phrase and its waves
 * keep their length at the text's size, so a phrase that wraps gives each line its slice of the
 * same stroke, never a whole squiggle squeezed into a short word. The pen lifts with a small curl
 * only where the phrase ends, never at a line break.
 */
internal fun underlineStroke(
    spans: List<LineSpan>,
    em: Float,
): List<List<Offset>> {
    val length = spans.sumOf { (it.right - it.left).toDouble() }.toFloat()
    val curl = minOf(em * CURL_LENGTH, length / 3, spans.lastOrNull()?.let { it.right - it.left } ?: 0f)
    val step = em / 6
    val starts = spans.runningFold(0f) { start, span -> start + span.right - span.left }

    return spans.zip(starts).mapNotNull { (span, start) ->
        val end = start + span.right - span.left
        if (end <= start) return@mapNotNull null
        val between = (floor(start / step).toInt() + 1..ceil(end / step).toInt() - 1).map { it * step }

        (listOf(start) + between + end).map { at ->
            val lift = if (at > length - curl) em * CURL_LIFT * ((at - (length - curl)) / curl).pow(2) else 0f
            val depth =
                em * (PEN_DROP + PEN_SWAY * sin(TAU * at / (em * PEN_WAVE)) + PEN_RIPPLE * sin(TAU * at / (em * RIPPLE_WAVE) + 1.3f))
            Offset(if (span.rtl) span.right - (at - start) else span.left + (at - start), span.baseline + depth - lift)
        }
    }
}

private fun DrawScope.drawUnderline(
    lines: List<List<Offset>>,
    em: Float,
    color: Color,
) {
    val stroke = Stroke(maxOf(em * UNDERLINE_WIDTH, 1.5.dp.toPx()), cap = StrokeCap.Round, join = StrokeJoin.Round)
    lines.forEach { drawPath(it.toPath(), color, style = stroke) }
}

private fun List<Offset>.toPath() =
    Path().apply {
        moveTo(first().x, first().y)
        drop(1).forEach { lineTo(it.x, it.y) }
    }

private const val HIGHLIGHT_ABOVE = 0.9f
private const val HIGHLIGHT_BELOW = 0.28f
private const val HIGHLIGHT_OUTSET = 0.12f
private const val HIGHLIGHT_CORNER = 0.25f
private const val TAU = 2 * PI.toFloat()

// In ems: the pen's height below the baseline, its sway and the length of one wave, with a faster
// ripple over it as a hand's; the curl's length and lift.
private const val PEN_DROP = 0.27f
private const val PEN_SWAY = 0.05f
private const val PEN_WAVE = 6.5f
private const val PEN_RIPPLE = 0.015f
private const val RIPPLE_WAVE = 3.7f
private const val CURL_LENGTH = 0.7f
private const val CURL_LIFT = 0.12f
private const val UNDERLINE_WIDTH = 0.12f

// In ems below the baseline: a word's straight line, and the middle of its wave with the wave's height, length and stroke.
private const val LINE_DROP = 0.17f
private const val WAVE_DROP = 0.24f
private const val WAVE_HEIGHT = 0.07f
private const val WAVE_LENGTH = 0.4f
private const val WAVE_WIDTH = 0.065f
private const val WAVE_SAMPLES = 8
