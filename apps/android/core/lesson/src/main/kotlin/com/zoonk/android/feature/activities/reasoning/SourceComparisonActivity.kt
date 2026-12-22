package com.zoonk.android.feature.activities.reasoning

import androidx.annotation.DrawableRes
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withLink
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.activities.ActivityCanvas
import com.zoonk.android.feature.activities.ActivityProps
import com.zoonk.android.feature.activities.ActivityRenderer
import com.zoonk.android.feature.activities.rememberWork
import com.zoonk.android.feature.activities.selectionAnswer
import com.zoonk.android.feature.activities.selectionIds
import com.zoonk.android.ui.components.LinkText
import com.zoonk.android.ui.components.reservesRoom
import com.zoonk.android.ui.format.joinSentences
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.PlayableLibraryStepActivityContentSourceComparisonFieldsSourcesInner
import com.zoonk.api.models.ActivityCheck.ActivityCheckInteractionValue as InteractionCheckValue
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentSourceComparisonValue as SourceComparisonContent

val sourceComparisonRenderer =
    ActivityRenderer(
        badge = { null },
        canvas = { SourceComparisonActivity(it) },
    )

private typealias Source = PlayableLibraryStepActivityContentSourceComparisonFieldsSourcesInner

private enum class PassageState { Unmarked, Marked, Correct, Incorrect, Missed }

@Composable
private fun SourceComparisonActivity(props: ActivityProps) {
    val content = (props.content as SourceComparisonContent).value
    val fields = content.fields
    // Null when a checked screen's answer doesn't hold the learner's marks (a choice check): it shows what to mark (main's `startingMarks`).
    var learnerMarks by rememberWork("learnerMarks") {
        mutableStateOf(props.answer.selectionIds ?: if (props.isChecked) null else emptyList())
    }
    val isKey = learnerMarks == null
    val marked =
        learnerMarks ?: fields.sources
            .flatMap { it.passages }
            .filter { it.isTarget }
            .map { it.id }

    fun toggle(id: String) {
        if (props.isLocked) return
        val current = learnerMarks ?: return
        val next = if (id in current) current - id else current + id
        learnerMarks = next
        if (content.check is InteractionCheckValue) props.onAnswerChange(next.takeIf { it.isNotEmpty() }?.let(::selectionAnswer))
    }

    ActivityCanvas {
        Text(fields.markPrompt, style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium))
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            fields.sources.forEachIndexed { index, source ->
                SourceCard(
                    source = source,
                    icon = if (index % 2 == 0) R.drawable.ic_history_edu else R.drawable.ic_menu_book,
                    marked = marked,
                    isChecked = props.isChecked,
                    isKey = isKey,
                    onToggle = ::toggle,
                )
            }
        }
        // The key the current marks would show is laid out from the start, held unseen and unsaid, so the check moves nothing.
        val passages = fields.sources.flatMap { it.passages }
        Legend(
            found = passages.any { it.isTarget && it.id in marked },
            missed = passages.any { it.isTarget && it.id !in marked },
            wrong = passages.any { !it.isTarget && it.id in marked },
            modifier = if (props.isChecked) Modifier else Modifier.reservesRoom(),
        )
    }
}

@Composable
private fun SourceCard(
    source: Source,
    @DrawableRes icon: Int,
    marked: List<String>,
    isChecked: Boolean,
    isKey: Boolean,
    onToggle: (String) -> Unit,
) {
    val accent = MaterialTheme.zoonk.vizAccent
    val citation = source.citation
    val details = listOfNotNull(citation.title, citation.publisher, citation.year?.toString()).joinToString(", ")

    Surface(
        shape = RoundedCornerShape(ZoonkRadius.xl),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                Box(
                    Modifier.size(32.dp).clip(CircleShape).background(MaterialTheme.zoonk.vizAccentSoft),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(painterResource(icon), contentDescription = null, modifier = Modifier.size(16.dp), tint = accent)
                }
                Column {
                    Text(source.author, style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold))
                    Text(source.date, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
                }
            }
            MarkedExcerpt(
                source.excerpt,
                source.passages.map { ExcerptPassage(it.id, it.text, isTarget = it.isTarget) },
                marked,
                isChecked,
                isKey,
                onToggle,
            )
            val url = citation.url
            LinkText(
                if (url == null) {
                    buildAnnotatedString { append(details) }
                } else {
                    buildAnnotatedString {
                        withLink(
                            LinkAnnotation.Url(url.toString()),
                        ) { append(details) }
                    }
                },
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodySmall,
            )
        }
    }
}

/**
 * The excerpt with its passages: a tap or a key marks one. TalkBack reads the whole excerpt with
 * what's marked (and, once checked, what was marked by mistake or missed), and marks a passage
 * through its actions.
 */
@Composable
internal fun MarkedExcerpt(
    excerpt: String,
    passages: List<ExcerptPassage>,
    marked: List<String>,
    isChecked: Boolean,
    isKey: Boolean,
    onToggle: (String) -> Unit,
) {
    val segments = remember(excerpt, passages) { splitExcerpt(excerpt, passages) }
    val ranges = mutableListOf<Pair<TextRange, PassageState>>()
    val text =
        buildAnnotatedString {
            segments.forEach { segment ->
                val passage = passages.find { it.id == segment.passageId }
                if (passage == null) {
                    append(segment.text)
                    return@forEach
                }
                val start = length
                val state = passageState(isChecked, passage.id in marked, passage.isTarget)
                if (isChecked) {
                    append(segment.text)
                } else {
                    val link =
                        LinkAnnotation.Clickable(
                            passage.id,
                            TextLinkStyles(focusedStyle = SpanStyle(textDecoration = TextDecoration.Underline)),
                        ) { onToggle(passage.id) }
                    withLink(link) { append(segment.text) }
                }
                if (!isChecked || state != PassageState.Unmarked) ranges += TextRange(start, length) to state
            }
        }
    val markedTexts = passages.filter { it.id in marked }.map { it.text }
    val wrongTexts = passages.filter { isChecked && !it.isTarget && it.id in marked }.map { it.text }
    val missedTexts = passages.filter { isChecked && it.isTarget && it.id !in marked }.map { it.text }
    val summary =
        listOfNotNull(
            when {
                isKey -> {
                    markedTexts.takeIf { it.isNotEmpty() }?.let {
                        stringResource(
                            R.string.activities_reasoning_source_to_mark,
                            it.joinToString("; "),
                        )
                    }
                }

                markedTexts.isEmpty() -> {
                    stringResource(R.string.activities_reasoning_source_nothing_marked)
                }

                else -> {
                    stringResource(R.string.activities_reasoning_source_you_marked, markedTexts.joinToString("; "))
                }
            },
            wrongTexts.takeIf { it.isNotEmpty() }?.let {
                stringResource(R.string.activities_reasoning_source_wrong_passages, it.joinToString("; "))
            },
            missedTexts.takeIf { it.isNotEmpty() }?.let {
                stringResource(
                    R.string.activities_reasoning_source_missed_passages,
                    it.joinToString("; "),
                )
            },
        ).joinSentences()
    val labels =
        passages.map { passage ->
            val repeated = passages.count { it.text == passage.text } > 1
            val name = if (repeated) "${passage.text} (${passage.occurrence})" else passage.text
            val action =
                if (passage.id in marked) {
                    R.string.activities_reasoning_source_unmark
                } else {
                    R.string.activities_reasoning_source_mark
                }
            stringResource(action, name)
        }
    val colors = passageColors()
    var layout by remember { mutableStateOf<TextLayoutResult?>(null) }
    val style = MaterialTheme.typography.bodyLarge

    Text(
        text,
        modifier =
            Modifier
                .drawWithContent {
                    val shown = layout
                    shown?.let { drawPassages(it, ranges, colors, style.fontSize.toPx()) }
                    drawContent()
                    shown?.let { drawPassageMarks(it, ranges, colors, style.fontSize.toPx()) }
                }.clearAndSetSemantics {
                    contentDescription = excerpt
                    stateDescription = summary
                    if (!isChecked) {
                        customActions =
                            passages.mapIndexed { index, passage ->
                                CustomAccessibilityAction(labels[index]) {
                                    onToggle(passage.id)
                                    true
                                }
                            }
                    }
                },
        style = style.copy(lineHeight = style.fontSize * LINE_HEIGHT),
        onTextLayout = { layout = it },
    )
}

private fun passageState(
    isChecked: Boolean,
    isMarked: Boolean,
    isTarget: Boolean,
): PassageState =
    when {
        !isChecked -> if (isMarked) PassageState.Marked else PassageState.Unmarked
        isTarget -> if (isMarked) PassageState.Correct else PassageState.Missed
        else -> if (isMarked) PassageState.Incorrect else PassageState.Unmarked
    }

private class PassageColors(
    val unmarked: Color,
    val marked: Color,
    val correct: Color,
    val incorrect: Color,
    val missed: Color,
    val right: Color,
    val wrong: Color,
    val glyph: Color,
)

@Composable
private fun passageColors() =
    PassageColors(
        unmarked = MaterialTheme.zoonk.vizAccent,
        marked = MaterialTheme.zoonk.vizHighlight.copy(alpha = SOFT),
        correct = MaterialTheme.colorScheme.tertiary.copy(alpha = PASSAGE_TINT),
        incorrect = MaterialTheme.zoonk.destructive.copy(alpha = PASSAGE_TINT),
        missed = MaterialTheme.colorScheme.onTertiaryContainer,
        right = MaterialTheme.colorScheme.tertiary,
        wrong = MaterialTheme.zoonk.destructive,
        glyph = MaterialTheme.colorScheme.surface,
    )

/**
 * Main's `PassageMark`: a checked pick's ✓ or ✕ in a small disc on its tint's end corner, over the text, so a check
 * never rewraps a source.
 */
private fun DrawScope.drawPassageMarks(
    layout: TextLayoutResult,
    ranges: List<Pair<TextRange, PassageState>>,
    colors: PassageColors,
    fontSize: Float,
) {
    val pad = 2.dp.toPx()
    val radius = MARK_DISC.toPx() / 2
    val glyph = MARK_GLYPH.toPx() / 2
    val stroke = Stroke(MARK_STROKE.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round)
    ranges.forEach { (range, state) ->
        val isRight =
            when (state) {
                PassageState.Correct -> true
                PassageState.Incorrect -> false
                else -> return@forEach
            }
        val spans = lineSpans(layout, range)
        val last = spans.lastOrNull() ?: return@forEach
        val rtl = layoutDirection == LayoutDirection.Rtl
        val end = if (rtl) spans.filter { it.baseline == last.baseline }.minOf { it.left } - pad else last.right + pad
        val bottom = last.baseline + fontSize * DESCENT + pad
        val center = Offset(end, bottom + MARK_DROP.toPx())
        drawCircle(if (isRight) colors.right else colors.wrong, radius, center)
        val path =
            Path().apply {
                if (isRight) {
                    moveTo(center.x + glyph, center.y - glyph * CHECK_HIGH)
                    lineTo(center.x - glyph * CHECK_LOW, center.y + glyph * CHECK_HIGH)
                    lineTo(center.x - glyph, center.y)
                } else {
                    moveTo(center.x - glyph, center.y - glyph)
                    lineTo(center.x + glyph, center.y + glyph)
                    moveTo(center.x + glyph, center.y - glyph)
                    lineTo(center.x - glyph, center.y + glyph)
                }
            }
        drawPath(path, colors.glyph, style = stroke)
    }
}

/**
 * Main's passage marks: a dotted line under a passage to mark, a tint once marked or checked, a
 * dashed line under a missed one. A tint covers the letters, not the roomy line spacing.
 */
private fun DrawScope.drawPassages(
    layout: TextLayoutResult,
    ranges: List<Pair<TextRange, PassageState>>,
    colors: PassageColors,
    fontSize: Float,
) {
    val line = 2.dp.toPx()
    val pad = 2.dp.toPx()
    ranges.forEach { (range, state) ->
        lineSpans(layout, range).forEach { (left, right, baseline) ->
            val fill =
                when (state) {
                    PassageState.Marked -> colors.marked
                    PassageState.Correct -> colors.correct
                    PassageState.Incorrect -> colors.incorrect
                    else -> null
                }
            if (fill != null) {
                val top = baseline - fontSize * ASCENT
                drawRoundRect(
                    fill,
                    topLeft = Offset(left - pad, top - pad),
                    size = Size(right - left + 2 * pad, fontSize * (ASCENT + DESCENT) + 2 * pad),
                    cornerRadius = CornerRadius(pad),
                )
            } else {
                val y = baseline + fontSize * DESCENT + line
                val dash = if (state == PassageState.Missed) line * 2 else line
                drawLine(
                    if (state == PassageState.Missed) colors.missed else colors.unmarked,
                    Offset(left, y),
                    Offset(right, y),
                    strokeWidth = line,
                    pathEffect = PathEffect.dashPathEffect(floatArrayOf(dash, dash)),
                )
            }
        }
    }
}

private data class LineSpan(
    val left: Float,
    val right: Float,
    val baseline: Float,
)

/** Where [range]'s glyphs sit on each line it spans. */
private fun lineSpans(
    layout: TextLayoutResult,
    range: TextRange,
): List<LineSpan> =
    (layout.getLineForOffset(range.start)..layout.getLineForOffset(range.end - 1)).flatMap { line ->
        val from = maxOf(range.start, layout.getLineStart(line))
        val to = minOf(range.end, layout.getLineEnd(line, visibleEnd = true)) - 1
        val glyphs = (from..to).map { layout.getBoundingBox(it).let { box -> box.left..box.right } }
        visualRuns(glyphs).map { LineSpan(it.start, it.endInclusive, layout.getLineBaseline(line)) }
    }

/**
 * A passage's glyphs on one line as the stretches they cover, left to right: in mixed-direction text
 * a passage can split around words that aren't part of it.
 */
internal fun visualRuns(glyphs: List<ClosedFloatingPointRange<Float>>): List<ClosedFloatingPointRange<Float>> =
    glyphs.sortedBy { it.start }.fold(emptyList()) { runs, glyph ->
        val last = runs.lastOrNull()
        if (last != null && glyph.start <= last.endInclusive + TOUCHING) {
            runs.dropLast(1) + (last.start..maxOf(last.endInclusive, glyph.endInclusive))
        } else {
            runs + glyph
        }
    }

@Composable
private fun Legend(
    found: Boolean,
    missed: Boolean,
    wrong: Boolean,
    modifier: Modifier = Modifier,
) {
    val dash = MaterialTheme.colorScheme.onTertiaryContainer

    FlowRow(
        modifier.clearAndSetSemantics {},
        horizontalArrangement = Arrangement.spacedBy(16.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        if (found) {
            LegendEntry(stringResource(R.string.activities_reasoning_source_what_to_mark)) {
                Box(Modifier.tint(MaterialTheme.colorScheme.tertiary))
            }
        }
        if (missed) {
            LegendEntry(stringResource(R.string.activities_reasoning_source_missed)) {
                Box(
                    Modifier.width(16.dp).height(2.dp).drawBehind {
                        drawLine(
                            dash,
                            Offset(0f, size.height / 2),
                            Offset(size.width, size.height / 2),
                            strokeWidth = size.height,
                            pathEffect = PathEffect.dashPathEffect(floatArrayOf(size.height * 2, size.height * 2)),
                        )
                    },
                )
            }
        }
        if (wrong) {
            LegendEntry(stringResource(R.string.activities_reasoning_source_wrong_mark)) {
                Box(Modifier.tint(MaterialTheme.colorScheme.error))
            }
        }
    }
}

@Composable
private fun LegendEntry(
    label: String,
    swatch: @Composable () -> Unit,
) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        swatch()
        Text(label, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
    }
}

private fun Modifier.tint(color: Color) =
    size(width = 16.dp, height = 12.dp).clip(RoundedCornerShape(2.dp)).background(color.copy(alpha = SWATCH_TINT))

private const val SOFT = 0.16f
private val MARK_DISC = 12.dp
private val MARK_GLYPH = 6.dp
private val MARK_STROKE = 1.5.dp
private val MARK_DROP = 2.dp
private const val CHECK_HIGH = 0.75f
private const val CHECK_LOW = 0.25f
private const val PASSAGE_TINT = 0.15f
private const val SWATCH_TINT = 0.25f
private const val TOUCHING = 1f
private const val LINE_HEIGHT = 1.9f

/** Roughly how far the font's letters reach above and below the baseline, as shares of its size. */
private const val ASCENT = 0.9f
private const val DESCENT = 0.25f
