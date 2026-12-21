package com.zoonk.android.ui.components

import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.compositeOver
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.Placeable
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextGeometricTransform
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.richtext.RichInlineText
import com.zoonk.android.ui.richtext.RichTextLine
import com.zoonk.android.ui.richtext.SpokenText
import com.zoonk.android.ui.richtext.drawWordBox
import com.zoonk.android.ui.richtext.richLine
import com.zoonk.android.ui.richtext.withWordBoxRoom
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType

private val LocalVerdictTone = compositionLocalOf { FeedbackTone.Neutral }

/**
 * Main's `VerdictBar`, for a task bar's `band` with the same tone on the bar ([TaskScaffold]'s `barTone`). What the learner reads
 * to learn is its strongest line: the right answer on a miss ([VerdictAnswer]), then one reason ([VerdictReason]). The verdict's
 * word is a small label over them ([VerdictHeader]): the bar's tint, its rise, the marks on the learner's answer, the sound and the
 * haptic already say the check is done.
 */
@Composable
fun VerdictBar(
    tone: FeedbackTone,
    modifier: Modifier = Modifier,
    content: @Composable ColumnScope.() -> Unit,
) {
    CompositionLocalProvider(LocalVerdictTone provides tone) {
        Column(modifier.fillMaxWidth(), content = content)
    }
}

/**
 * The verdict's line: its mark, the word, and what ends it ([end]: a count, a streak, the notebook's mark). Beside an [action]
 * the word stays whole, and an action too wide for what's left takes the next line, at its end (main's header).
 */
@Composable
fun VerdictHeader(
    word: String,
    modifier: Modifier = Modifier,
    action: @Composable () -> Unit = {},
    end: @Composable RowScope.() -> Unit = {},
) {
    val tone = LocalVerdictTone.current

    Layout(
        contents =
            listOf(
                { VerdictMark(tone) },
                {
                    Text(
                        text = word,
                        modifier = Modifier.semantics { heading() },
                        color = tone.wordColor(),
                        style = MaterialTheme.zoonkType.verdictLabel,
                    )
                },
                {
                    Row(
                        horizontalArrangement = Arrangement.spacedBy(END_GAP),
                        verticalAlignment = Alignment.CenterVertically,
                        content = end,
                    )
                },
                { Box { action() } },
            ),
        modifier = modifier.fillMaxWidth().heightIn(min = VERDICT_MARK),
    ) { (mark, text, ending, act), constraints ->
        val width = constraints.maxWidth
        val gap = 8.dp.roundToPx()
        val loose = constraints.copy(minWidth = 0, minHeight = 0)
        val markPlaceable = mark.single().measure(loose)
        val endPlaceable = ending.single().measure(loose)
        val actionWide = act.single().maxIntrinsicWidth(Constraints.Infinity)
        val endRoom = if (endPlaceable.width > 0) gap + endPlaceable.width else 0
        val actionGap = if (endPlaceable.width > 0) END_GAP.roundToPx() else gap
        val actionRoom = if (actionWide > 0) actionGap + actionWide else 0
        val wordRoom = (width - markPlaceable.width - gap - endRoom).coerceAtLeast(0)
        val beside = text.single().maxIntrinsicWidth(Constraints.Infinity) + actionRoom <= wordRoom
        val wordPlaceable = text.single().measure(loose.copy(maxWidth = if (beside) wordRoom - actionRoom else wordRoom))
        val actionPlaceable = act.single().measure(loose)
        val line = listOf(markPlaceable, wordPlaceable, endPlaceable) + if (beside) listOf(actionPlaceable) else emptyList()
        val lineHeight = line.maxOf { it.height }
        val under = actionWide > 0 && !beside
        val height = if (under) lineHeight + gap + actionPlaceable.height else lineHeight

        layout(width, height.coerceAtLeast(constraints.minHeight)) {
            fun Placeable.inLine(x: Int) = placeRelative(x, (lineHeight - this.height) / 2)
            markPlaceable.inLine(0)
            wordPlaceable.inLine(markPlaceable.width + gap)
            endPlaceable.inLine((if (beside) width - actionRoom else width) - endPlaceable.width)
            if (under) {
                actionPlaceable.placeRelative(width - actionPlaceable.width, lineHeight + gap)
            } else {
                actionPlaceable.inLine(width - actionPlaceable.width)
            }
        }
    }
}

/** Main's `VerdictBarWord`: the verdict's word alone, for a band that shows its tone another way (a duel's Trickster). */
@Composable
fun VerdictWord(
    word: String,
    modifier: Modifier = Modifier,
) {
    Text(
        text = word,
        modifier = modifier.semantics { heading() },
        color = LocalVerdictTone.current.wordColor(),
        style = MaterialTheme.zoonkType.verdictLabel,
    )
}

@Composable
private fun VerdictMark(tone: FeedbackTone) {
    val size = VERDICT_MARK * glyphScale()
    Box(
        Modifier.size(size).background(tone.markColor(), CircleShape),
        contentAlignment = Alignment.Center,
    ) {
        if (tone == FeedbackTone.Neutral) {
            Box(Modifier.size(size * 0.3f).background(MaterialTheme.colorScheme.background, CircleShape))
        } else {
            Icon(
                painter = painterResource(tone.glyph()),
                contentDescription = null,
                modifier = Modifier.size(size * 0.7f),
                tint = MaterialTheme.colorScheme.background,
            )
        }
    }
}

/**
 * A quiet action at the end of the verdict's line ([VerdictHeader]'s `action`), such as "I said it right": small muted words,
 * underlined. It keeps the line's height, since Compose answers a tap within the minimum touch target around a smaller
 * control. [busy] holds it while what it asked is out.
 */
@Composable
fun VerdictHeaderAction(
    label: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    busy: Boolean = false,
) {
    BusyContent(busy) {
        LinkLabel(
            text = label,
            modifier = modifier.busyClickable(busy, onClick = onClick),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            textAlign = TextAlign.End,
            style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Medium),
        )
    }
}

@Composable
fun VerdictCount(
    right: Int,
    total: Int,
    spokenPrefix: String? = null,
) {
    val locale = currentLocale()
    val colors = MaterialTheme.colorScheme
    val count = stringResource(R.string.verdict_count_of, formatNumber(right.toDouble(), locale), formatNumber(total.toDouble(), locale))
    Text(
        count,
        modifier = if (spokenPrefix == null) Modifier else Modifier.semantics { contentDescription = "$spokenPrefix $count" },
        color = if (colors.background.luminance() < HALF) colors.onSurface else colors.onSurfaceVariant,
        style = MaterialTheme.zoonkType.data.copy(fontWeight = FontWeight.Medium),
    )
}

@Composable
fun VerdictStreak(count: Int) {
    val said = pluralStringResource(R.plurals.verdict_streak, count, count)
    VerdictEndMark(R.drawable.ic_bolt, count.toString(), said)
}

enum class VerdictSave { Fixed, Later, Pending, Saved }

/**
 * What the answer did to the notebook, as its mark and one word: a miss is saved, a right answer fixes it, and one on the day of
 * the miss waits for another day. [VerdictSave.Pending] keeps the mark's room empty until the save is known, so its arrival
 * moves nothing and is never read out on its own.
 */
@Composable
fun VerdictSaveMark(save: VerdictSave) {
    VerdictEndMark(
        icon =
            when (save) {
                VerdictSave.Fixed -> R.drawable.ic_check
                VerdictSave.Later -> R.drawable.ic_calendar_month
                VerdictSave.Pending, VerdictSave.Saved -> LearnKind.Mistakes.icon
            },
        word =
            stringResource(
                when (save) {
                    VerdictSave.Fixed -> R.string.verdict_fixed
                    VerdictSave.Later -> R.string.verdict_later
                    VerdictSave.Pending, VerdictSave.Saved -> R.string.verdict_saved
                },
            ),
        said =
            when (save) {
                VerdictSave.Pending -> null
                VerdictSave.Fixed -> pluralStringResource(R.plurals.story_mistakes_fixed, 1, 1)
                VerdictSave.Later -> stringResource(R.string.mistakes_practice_later_day)
                VerdictSave.Saved -> stringResource(R.string.verdict_saved_said)
            },
        modifier = if (save == VerdictSave.Pending) Modifier.alpha(0f) else Modifier,
    )
}

@Composable
private fun VerdictEndMark(
    @DrawableRes icon: Int,
    word: String,
    said: String?,
    modifier: Modifier = Modifier,
) {
    val color = MaterialTheme.colorScheme.onSurfaceVariant
    Row(
        modifier.clearAndSetSemantics { said?.let { contentDescription = it } },
        horizontalArrangement = Arrangement.spacedBy(4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(painterResource(icon), contentDescription = null, modifier = Modifier.size(16.dp * glyphScale()), tint = color)
        Text(word, color = color, style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Medium))
    }
}

/**
 * The bar's heaviest line, three lines at most on any screen, since a cut answer loses its fix and the band scrolls past half
 * the window: plain text on the reason's edge, the right answer, or
 * with [missing] the point a part-right answer left out. It takes no mark of its own: a check under "Not quite" would read as
 * "you were right", so the verdict's mark is the bar's only one.
 */
@Composable
fun VerdictAnswer(
    text: String,
    modifier: Modifier = Modifier,
    missing: Boolean = false,
) {
    val line = richLine(text)
    val description =
        stringResource(
            if (missing) R.string.verdict_missing else R.string.questions_right_answer,
            line.spoken ?: line.text.text,
        )
    RichInlineText(
        text = text,
        modifier = modifier.padding(top = 12.dp).clearAndSetSemantics { contentDescription = description },
        style = verdictAnswerStyle(),
        maxLines = ANSWER_LINES,
    )
}

@Composable
fun VerdictAnswer(
    parts: List<AnswerDiffPart>,
    modifier: Modifier = Modifier,
    /** What a screen reader says in place of "Right answer" and the right sentence, such as what a take was heard as. */
    spoken: String? = null,
) {
    val description = spoken ?: answerDiffDescription(parts)
    AnswerDiffText(
        parts,
        modifier.padding(top = 12.dp).clearAndSetSemantics {
            contentDescription = description
        },
        style = verdictAnswerStyle(),
    )
}

/**
 * A sentence the learner wrote, built or said, against the right one (main's `VerdictBarStruck` and `VerdictBarFix`): what
 * they got wrong struck, and what replaces it in a rounded band, which follows it onto the next line.
 */
@Composable
fun AnswerDiffText(
    parts: List<AnswerDiffPart>,
    modifier: Modifier = Modifier,
    style: TextStyle = LocalTextStyle.current,
) {
    val fixes = remember(parts) { parts.fixes() }
    val text = withWordBoxRoom(answerDiffText(parts), fixes)
    val band = MaterialTheme.colorScheme.tertiary.copy(alpha = FIX_TINT)
    BoxWithConstraints(modifier) {
        val measurer = rememberTextMeasurer()
        val width = constraints.maxWidth
        val wrapped =
            remember(text, parts, style, measurer, width) {
                val paired = text.keepShortPairs(parts) { measurer.measure(it, style).size.width <= width }
                measurer.fitWords(paired, style, width)
            }
        var layout by remember { mutableStateOf<TextLayoutResult?>(null) }
        Text(
            text = wrapped,
            modifier =
                Modifier.drawBehind {
                    val laid = layout ?: return@drawBehind
                    fixes.forEach { (start, end) -> drawWordBox(laid, start, end, band) }
                },
            style = style,
            onTextLayout = { layout = it },
        )
    }
}

private fun AnnotatedString.keepShortPairs(
    parts: List<AnswerDiffPart>,
    fits: (AnnotatedString) -> Boolean,
): AnnotatedString {
    val result = StringBuilder(text)
    var offset = 0
    parts.forEachIndexed { index, part ->
        val start = offset
        offset += part.text.length
        if (part.kind != AnswerDiffKind.Wrong || parts.getOrNull(index + 1)?.text != " ") return@forEachIndexed
        val fix = parts.getOrNull(index + 2) ?: return@forEachIndexed
        if (fix.kind != AnswerDiffKind.Right || part.text.length + fix.text.length > SHORT_PAIR) return@forEachIndexed
        val end = offset + 1 + fix.text.length
        val pair = subSequence(start, end)
        val joined = AnnotatedString(pair.text.replace(' ', '\u00a0'), pair.spanStyles)
        if (fits(joined)) result.replace(start, end, joined.text)
    }
    return AnnotatedString(result.toString(), spanStyles)
}

private fun TextMeasurer.fitWords(
    text: AnnotatedString,
    style: TextStyle,
    width: Int,
): AnnotatedString {
    if (width <= 0) return text
    val layout = measure(text, style, constraints = Constraints(maxWidth = width))
    val fitted = AnnotatedString.Builder(text)
    var last = 0
    for (line in 0 until layout.lineCount) {
        val end = layout.getLineEnd(line, visibleEnd = true)
        if (end <= last) continue
        val overflow = layout.getLineRight(line) - layout.getLineLeft(line) - width
        val word = layout.getWordBoundary(end - 1)
        if (word.end <= end && overflow <= 0) continue
        val needed = measure(text.subSequence(word.start, word.end), style).size.width
        val room = if (word.end > end) width.toFloat() else needed - overflow
        if (room > 0 && needed > room) {
            val fit = TextGeometricTransform(scaleX = WORD_FIT * room / needed)
            fitted.addStyle(SpanStyle(textGeometricTransform = fit), word.start, word.end)
            last = word.end
        }
    }
    return fitted.toAnnotatedString()
}

/** Where each fix's words start and end in [answerDiffText], without the spaces around them. */
private fun List<AnswerDiffPart>.fixes(): List<Pair<Int, Int>> {
    var end = 0
    return mapNotNull { part ->
        val start = end
        end += part.text.length
        if (part.kind != AnswerDiffKind.Right || part.text.isBlank()) return@mapNotNull null
        val lead = part.text.length - part.text.trimStart().length
        val trail = part.text.length - part.text.trimEnd().length
        start + lead to end - trail
    }
}

/** What a screen reader says for a diff: the right sentence, then each part the learner wrote that it strikes and what replaces it. */
@Composable
fun answerDiffDescription(parts: List<AnswerDiffPart>): String {
    val yours = stringResource(R.string.player_correction_yours)
    val correct = stringResource(R.string.player_correction_right)
    val changes =
        parts.mapNotNull { part ->
            val words = part.text.trim().takeIf(String::isNotEmpty) ?: return@mapNotNull null
            when (part.kind) {
                AnswerDiffKind.Same -> null
                AnswerDiffKind.Wrong -> stringResource(R.string.diff_line_spoken, yours, words)
                AnswerDiffKind.Right -> stringResource(R.string.diff_line_spoken, correct, words)
            }
        }
    return (listOf(stringResource(R.string.questions_right_answer, parts.spoken())) + changes).joinToString(". ")
}

private fun List<AnswerDiffPart>.spoken(): String =
    filter {
        it.kind != AnswerDiffKind.Wrong
    }.joinToString("") { it.text }.replace(Regex("\\s+"), " ").trim()

@Composable
private fun answerDiffText(parts: List<AnswerDiffPart>): AnnotatedString {
    val struck =
        SpanStyle(color = MaterialTheme.colorScheme.error, fontWeight = FontWeight.Medium, textDecoration = TextDecoration.LineThrough)
    val fix = SpanStyle(color = MaterialTheme.colorScheme.onTertiaryContainer)
    return buildAnnotatedString {
        parts.forEach { part ->
            when (part.kind) {
                AnswerDiffKind.Same -> {
                    append(part.text)
                }

                AnswerDiffKind.Wrong -> {
                    withStyle(struck) { append(part.text) }
                }

                AnswerDiffKind.Right -> {
                    withStyle(fix) { append(part.text) }
                }
            }
        }
    }
}

/** Main's `bg-success/15` behind a fix. */
private const val FIX_TINT = 0.15f
private const val SHORT_PAIR = 32

/** Leave room for Android to round glyph widths when a single word exceeds a line at large text sizes. */
private const val WORD_FIT = 0.98f

@Composable
private fun verdictAnswerStyle(): TextStyle =
    MaterialTheme.typography.titleLarge.copy(
        lineHeight =
            MaterialTheme.typography.titleLarge.fontSize * 1.4f,
    )

/**
 * One short reason in ink at reading size, a whole sentence, never a cut one; everything longer is Explain's. On a short
 * screen it leaves the bar to Explain when Explain says it too ([inExplain]).
 */
@Composable
fun VerdictReason(
    text: String,
    modifier: Modifier = Modifier,
    inExplain: Boolean = false,
    quote: String? = null,
) {
    if (inExplain && isShortForText()) return
    val style = MaterialTheme.typography.bodyLarge.copy(color = MaterialTheme.colorScheme.onSurface)
    val padding = modifier.padding(top = 8.dp)
    if (quote == null) {
        RichInlineText(text, padding, style = style)
    } else {
        val reason = richLine(text)
        RichTextLine(
            text =
                SpokenText(
                    text = AnnotatedString("$quote ") + reason.text,
                    spoken = reason.spoken?.let { "$quote $it" },
                ),
            modifier = padding,
            style = style,
        )
    }
}

@Composable
fun VerdictExplainRow(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Column(Modifier.padding(top = 12.dp)) {
        HorizontalDivider(color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.1f))
        ListRow(
            headline = { Text(stringResource(R.string.verdict_explain)) },
            modifier = modifier.bleed(LIST_ITEM_INSET),
            onClick = onClick,
        )
    }
}

/**
 * A screen short for its text (a phone on its side, the largest text size): the bar keeps the verdict's line, the answer,
 * Explain and the buttons. Main's `height < 36em`, where `em` is the reader's own text size, so one rule holds both.
 */
@Composable
fun isShortForText(): Boolean = windowHeight().value < SHORT_SCREEN_EMS * BODY_EM * LocalDensity.current.fontScale

/** The window's height, which a split screen or a free-form window makes shorter than the display. */
@Composable
fun windowHeight(): Dp =
    with(LocalDensity.current) {
        LocalWindowInfo.current.containerSize.height
            .toDp()
    }

/** The bar's tint over the page, so what scrolls under it never shows through. */
@Composable
fun FeedbackTone.barColor(): Color {
    val background = MaterialTheme.colorScheme.background
    return when (this) {
        FeedbackTone.Almost -> {
            MaterialTheme.zoonk.warning
                .copy(alpha = 0.18f)
                .compositeOver(background)
        }

        FeedbackTone.Neutral -> {
            MaterialTheme.colorScheme.surfaceContainerHigh
        }

        FeedbackTone.Right -> {
            MaterialTheme.colorScheme.tertiary
                .copy(alpha = 0.15f)
                .compositeOver(background)
        }

        FeedbackTone.Wrong -> {
            MaterialTheme.zoonk.destructive
                .copy(alpha = 0.12f)
                .compositeOver(background)
        }
    }
}

@Composable
fun FeedbackTone.markColor(): Color =
    when (this) {
        FeedbackTone.Almost -> MaterialTheme.zoonk.warning
        FeedbackTone.Neutral -> MaterialTheme.colorScheme.onSurfaceVariant
        FeedbackTone.Right -> MaterialTheme.colorScheme.tertiary
        FeedbackTone.Wrong -> MaterialTheme.zoonk.destructive
    }

/** The verdict word's color, and a verdict mark's that sits in running text, as main's `text-*-text`. */
@Composable
fun FeedbackTone.wordColor(): Color =
    when (this) {
        FeedbackTone.Almost -> MaterialTheme.zoonk.warningText
        FeedbackTone.Neutral -> MaterialTheme.colorScheme.onSurfaceVariant
        FeedbackTone.Right -> MaterialTheme.colorScheme.onTertiaryContainer
        FeedbackTone.Wrong -> MaterialTheme.colorScheme.error
    }

@DrawableRes
fun FeedbackTone.glyph(): Int =
    when (this) {
        FeedbackTone.Right -> R.drawable.ic_check
        FeedbackTone.Almost -> R.drawable.ic_remove
        FeedbackTone.Neutral, FeedbackTone.Wrong -> R.drawable.ic_close
    }

/** Main's `size-5` verdict mark: about 20 at the default text size. */
private val VERDICT_MARK = 20.dp
private val END_GAP = 12.dp
private const val ANSWER_LINES = 3
private const val HALF = 0.5f
private const val SHORT_SCREEN_EMS = 36
private const val BODY_EM = 16
