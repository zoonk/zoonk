package com.zoonk.android.ui.components

import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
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
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.compositeOver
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
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.richtext.RichInlineText
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType

/** The tone of a [VerdictBar], for the marks and words inside it. */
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
 * The verdict's line: its mark, the [word] as a small label in the tone's color, and what ends it ([end]: a count, a streak, the
 * notebook's mark).
 */
@Composable
fun VerdictHeader(
    word: String,
    modifier: Modifier = Modifier,
    end: @Composable RowScope.() -> Unit = {},
) {
    val tone = LocalVerdictTone.current

    Row(
        modifier.fillMaxWidth().heightIn(min = VERDICT_MARK),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        VerdictMark(tone)
        Text(
            text = word,
            modifier = Modifier.weight(1f).semantics { heading() },
            color = tone.wordColor(),
            style = MaterialTheme.zoonkType.verdictLabel,
        )
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically, content = end)
    }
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

/** A count at the verdict's end ("2 of 3"), in the data face. */
@Composable
fun VerdictCount(text: String) {
    Text(
        text,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.zoonkType.data.copy(fontWeight = FontWeight.Medium),
    )
}

/** Answers right in a row, as a bolt and its number. */
@Composable
fun VerdictStreak(count: Int) {
    val said = pluralStringResource(R.plurals.verdict_streak, count, count)
    VerdictEndMark(R.drawable.ic_bolt, count.toString(), said)
}

enum class VerdictSave { Fixed, Pending, Saved }

/**
 * What the miss did to the notebook, as its mark and one word. [VerdictSave.Pending] keeps the mark's room empty until the save
 * is known, so its arrival moves nothing and is never read out on its own.
 */
@Composable
fun VerdictSaveMark(save: VerdictSave) {
    val fixed = save == VerdictSave.Fixed
    VerdictEndMark(
        icon = if (fixed) R.drawable.ic_check else R.drawable.ic_edit_square,
        word = stringResource(if (fixed) R.string.verdict_fixed else R.string.verdict_saved),
        said =
            if (save ==
                VerdictSave.Pending
            ) {
                null
            } else {
                stringResource(if (fixed) R.string.verdict_fixed_said else R.string.verdict_saved_said)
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
 * The bar's heaviest line, three lines at most (one on a short screen), plain text on the reason's edge: the right answer, or
 * with [missing] the point a part-right answer left out. It takes no mark of its own: a check under "Not quite" would read as
 * "you were right", so the verdict's mark is the bar's only one.
 */
@Composable
fun VerdictAnswer(
    text: String,
    modifier: Modifier = Modifier,
    missing: Boolean = false,
) {
    val prefix = stringResource(if (missing) R.string.verdict_missing else R.string.verdict_right_answer)
    RichInlineText(
        text = text,
        modifier = modifier.padding(top = 12.dp).answerPrefix(prefix, text),
        style = verdictAnswerStyle(),
        maxLines = if (isShortForText()) 1 else ANSWER_LINES,
    )
}

/** [VerdictAnswer] for a sentence the learner wrote, built or said: the right sentence with their slip struck and its fix marked. */
@Composable
fun VerdictAnswer(
    parts: List<AnswerDiffPart>,
    modifier: Modifier = Modifier,
) {
    val prefix = stringResource(R.string.verdict_right_answer)
    val text = answerDiffText(parts)
    Text(
        text = text,
        modifier = modifier.padding(top = 12.dp).answerPrefix(prefix, parts.spoken()),
        style = verdictAnswerStyle(),
        maxLines = if (isShortForText()) 1 else ANSWER_LINES,
        overflow = TextOverflow.Ellipsis,
    )
}

/** What a screen reader says for a diff: the right sentence, which is what the learner needs to hear. */
private fun List<AnswerDiffPart>.spoken(): String =
    filter {
        it.kind != AnswerDiffKind.Wrong
    }.joinToString("") { it.text }.replace(Regex("\\s+"), " ").trim()

private fun Modifier.answerPrefix(
    prefix: String,
    text: String,
): Modifier = clearAndSetSemantics { contentDescription = "$prefix $text" }

/** The struck words in the miss's color, the fix on a soft tint of the right one's. */
@Composable
fun answerDiffText(parts: List<AnswerDiffPart>): AnnotatedString {
    val struck =
        SpanStyle(color = MaterialTheme.colorScheme.error, fontWeight = FontWeight.Medium, textDecoration = TextDecoration.LineThrough)
    val fix =
        SpanStyle(
            color = MaterialTheme.colorScheme.onTertiaryContainer,
            background = MaterialTheme.colorScheme.tertiaryContainer,
        )
    return buildAnnotatedString {
        parts.forEach { part ->
            when (part.kind) {
                AnswerDiffKind.Same -> append(part.text)
                AnswerDiffKind.Wrong -> withStyle(struck) { append(part.text) }
                AnswerDiffKind.Right -> withStyle(fix) { append(part.text) }
            }
        }
    }
}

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
) {
    if (inExplain && isShortForText()) return
    RichInlineText(
        text = text,
        modifier = modifier.padding(top = 8.dp),
        style = MaterialTheme.typography.bodyLarge.copy(color = MaterialTheme.colorScheme.onSurface),
        maxLines = REASON_LINES,
    )
}

/** What follows the verdict's lines, under one hairline: the row that opens Explain, full width for the thumb. */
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
 * A screen short for its text (a phone on its side, the largest text size): the bar keeps the verdict's line, the answer on one
 * line, Explain and the buttons. Main's `height < 36em`, where `em` is the reader's own text size, so one rule holds both.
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

/** The bar's top line and the verdict's mark. */
@Composable
fun FeedbackTone.markColor(): Color =
    when (this) {
        FeedbackTone.Almost -> MaterialTheme.zoonk.warning
        FeedbackTone.Neutral -> MaterialTheme.colorScheme.onSurfaceVariant
        FeedbackTone.Right -> MaterialTheme.colorScheme.tertiary
        FeedbackTone.Wrong -> MaterialTheme.zoonk.destructive
    }

@Composable
private fun FeedbackTone.wordColor(): Color =
    when (this) {
        FeedbackTone.Almost -> MaterialTheme.zoonk.warningText
        FeedbackTone.Neutral -> MaterialTheme.colorScheme.onSurfaceVariant
        FeedbackTone.Right -> MaterialTheme.colorScheme.onTertiaryContainer
        FeedbackTone.Wrong -> MaterialTheme.colorScheme.error
    }

@DrawableRes
private fun FeedbackTone.glyph(): Int =
    when (this) {
        FeedbackTone.Right -> R.drawable.ic_check
        FeedbackTone.Almost -> R.drawable.ic_remove
        FeedbackTone.Neutral, FeedbackTone.Wrong -> R.drawable.ic_close
    }

/** Main's `size-5` verdict mark: about 20 at the default text size. */
private val VERDICT_MARK = 20.dp
private const val ANSWER_LINES = 3
private const val REASON_LINES = 4
private const val SHORT_SCREEN_EMS = 36
private const val BODY_EM = 16
