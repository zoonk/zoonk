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
private val CODE_PADDING = 2.sp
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
    val start: Int,
    val end: Int,
    val left: Float,
    val right: Float,
    val baseline: Float,
    val rtl: Boolean = false,
)

/** A mark's part on each line it covers, so it follows the text across line breaks. */
internal fun TextLayoutResult.lineSpans(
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
            from,
            to + 1,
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
            TextMarkKind.Underline -> drawUnderline(underlineStroke(spans, em, underlineWidth(em)), ink)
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
 * Only spaces take the room: Android spreads letter spacing on both sides of a character, which would open a gap
 * inside punctuation or an unspaced script.
 */
fun withWordBoxRoom(
    text: AnnotatedString,
    words: List<Pair<Int, Int>>,
): AnnotatedString {
    val spaces =
        words
            .flatMap { (start, end) -> listOf(start - 1, end) }
            .filter {
                it in text.indices &&
                    (text[it] == ' ' || text[it] == '\u00a0')
            }.distinct()
    if (spaces.isEmpty()) return text
    return AnnotatedString
        .Builder(text)
        .apply { spaces.forEach { addStyle(SpanStyle(letterSpacing = HIGHLIGHT_OUTSET.em), it, it + 1) } }
        .toAnnotatedString()
}

/**
 * Characters keep their own advance, so a chip's padding draws over the room beside its run, except a lone space
 * between two runs: it takes both paddings, so the two chips never touch.
 */
fun withChipRoom(
    text: AnnotatedString,
    runs: List<Pair<Int, Int>>,
): AnnotatedString {
    val ends = runs.map { it.second }.toSet()
    val between = runs.map { it.first - 1 }.filter { it in ends && text[it].isWhitespace() }
    if (between.isEmpty()) return text
    return AnnotatedString
        .Builder(text)
        .apply { between.forEach { addStyle(SpanStyle(letterSpacing = CHIP_PADDING * 2), it, it + 1) } }
        .toAnnotatedString()
}

fun DrawScope.drawChip(
    layout: TextLayoutResult,
    start: Int,
    end: Int,
    color: Color,
) {
    val em = layout.em()
    val pad = CHIP_PADDING.toPx()
    layout.lineSpans(start, end).forEach { span ->
        val left = (span.left - pad).coerceAtLeast(0f)
        val right = (span.right + pad).coerceAtMost(size.width)
        val top = span.baseline - em * GEIST_ASCENT
        drawRoundRect(
            color = color,
            topLeft = Offset(left, top),
            size = Size(right - left, em * (GEIST_ASCENT + GEIST_DESCENT)),
            cornerRadius = CornerRadius(CHIP_RADIUS.toPx()),
        )
    }
}

fun DrawScope.drawWordBox(
    layout: TextLayoutResult,
    start: Int,
    end: Int,
    color: Color,
) {
    val em = layout.em()
    layout.lineSpans(start, end).forEach { drawHighlight(it, em, color) }
}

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
            val y = span.baseline + em * WORD_LINE_DROP_EM
            drawLine(color, Offset(span.left, y), Offset(span.right, y), strokeWidth = 2.dp.toPx())
            return@forEach
        }
        val center = span.baseline + em * WORD_WAVE_DROP_EM
        val length = em * WORD_WAVE_LENGTH_EM
        val step = length / WAVE_SAMPLES_PER_LENGTH
        val path = Path().apply { moveTo(span.left, center) }
        var x = span.left
        while (x < span.right) {
            x = minOf(x + step, span.right)
            path.lineTo(x, center + em * WORD_WAVE_HEIGHT_EM * sin(TAU * (x - span.left) / length))
        }
        drawPath(
            path,
            color,
            style = Stroke(maxOf(em * WORD_WAVE_STROKE_EM, 1.5.dp.toPx()), cap = StrokeCap.Round, join = StrokeJoin.Round),
        )
    }
}

internal fun TextLayoutResult.em(): Float {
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
 * Main's `hand-underline`: one stroke along the whole phrase, so a phrase that wraps gives each line its slice of it
 * and only the phrase's real end gets the hook. The hook is at most a fifth of the phrase and never wider than its full
 * size, so "Is" gets a nearly straight stroke. The ink, its round ends included, stays within the phrase, so it never
 * reaches under the next character.
 */
internal fun underlineStroke(
    spans: List<LineSpan>,
    em: Float,
    width: Float = em * UNDERLINE_WIDTH_EM,
): List<Pen> {
    val inset = width / 2
    val lines = spans.map { it.copy(left = it.left + inset, right = it.right - inset) }.filter { it.right > it.left }
    val length = lines.sumOf { (it.right - it.left).toDouble() }.toFloat()
    val step = em / 12
    val starts = lines.runningFold(0f) { start, span -> start + span.right - span.left }
    val depth = { at: Float -> em * (PEN_DROP_EM + PEN_SWAY_EM * sin(TAU * at / (em * PEN_WAVE_EM))) }

    val strokes =
        lines.zip(starts).map { (span, start) ->
            val end = start + span.right - span.left
            val between = (floor(start / step).toInt() + 1..ceil(end / step).toInt() - 1).map { it * step }
            val points =
                (listOf(start) + between + end).map { at ->
                    Offset(if (span.rtl) span.right - (at - start) else span.left + (at - start), span.baseline + depth(at))
                }
            Pen(points, width)
        }

    // The hook turns the way left-to-right text runs; right-to-left text keeps the stroke alone.
    val last = lines.lastOrNull() ?: return strokes
    val hook = minOf(length * HOOK_SHARE, last.right - last.left, em * HOOK_WIDTH_EM)
    if (last.rtl || hook <= 0f) return strokes
    val unit = hook / HOOK_BOX
    val from = last.right - hook
    val bottom = last.baseline + depth(length - hook) + width / 2
    val curve = HOOK_CURVES.flatMap { it.samples() }.map { Offset(from + it.x * unit, bottom + (it.y - HOOK_FLOOR) * unit) }
    // Main's hook is a drawing that scales whole, its line included, so a small one is a fine tick.
    return strokes + Pen(curve, minOf(width, HOOK_LINE * unit))
}

internal data class Pen(
    val points: List<Offset>,
    val width: Float,
)

/** Main's hook, `M0 7C1.4 7.3 2.8 7.1 4 6.1S5.9 3.9 5.3 3.4`, in its 7.2 by 8.4 box, whose bottom sits on the stroke's lower edge. */
private val HOOK_CURVES =
    listOf(
        listOf(Offset(0f, 7f), Offset(1.4f, 7.3f), Offset(2.8f, 7.1f), Offset(4f, 6.1f)),
        listOf(Offset(4f, 6.1f), Offset(5.2f, 5.1f), Offset(5.9f, 3.9f), Offset(5.3f, 3.4f)),
    )
private const val HOOK_BOX = 7.2f
private const val HOOK_LINE = 2.8f
private const val HOOK_FLOOR = 8.4f
private const val HOOK_SHARE = 0.2f
private const val HOOK_WIDTH_EM = 0.3f

private fun List<Offset>.samples(): List<Offset> =
    (0..HOOK_SAMPLES).map { index ->
        val t = index / HOOK_SAMPLES.toFloat()
        val u = 1 - t
        this[0] * (u * u * u) + this[1] * (3 * u * u * t) + this[2] * (3 * u * t * t) + this[3] * (t * t * t)
    }

private const val HOOK_SAMPLES = 8

private fun DrawScope.underlineWidth(em: Float) = maxOf(em * UNDERLINE_WIDTH_EM, 1.5.dp.toPx())

private fun DrawScope.drawUnderline(
    pens: List<Pen>,
    color: Color,
) {
    pens.forEach { drawPath(it.points.toPath(), color, style = Stroke(it.width, cap = StrokeCap.Round, join = StrokeJoin.Round)) }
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

private const val PEN_DROP_EM = 0.29f
private const val PEN_SWAY_EM = 0.04f
private const val PEN_WAVE_EM = 4.5f
private const val UNDERLINE_WIDTH_EM = 0.117f

// Geist's ascent and descent in ems: the height a browser's inline background fills behind main's chip.
private const val GEIST_ASCENT = 1.005f
private const val GEIST_DESCENT = 0.295f
private val CHIP_PADDING = 2.sp
private val CHIP_RADIUS = 6.sp

private const val WORD_LINE_DROP_EM = 0.17f
private const val WORD_WAVE_DROP_EM = 0.24f
private const val WORD_WAVE_HEIGHT_EM = 0.07f
private const val WORD_WAVE_LENGTH_EM = 0.4f
private const val WORD_WAVE_STROKE_EM = 0.065f
private const val WAVE_SAMPLES_PER_LENGTH = 8
