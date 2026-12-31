package com.zoonk.android.feature.essay

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.player.language.countWords
import com.zoonk.android.ui.components.Meter
import com.zoonk.android.ui.components.MeterTick
import com.zoonk.android.ui.format.rangeText
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.WritingLengthOutput
import com.zoonk.api.models.WritingPromptOutput

/** The length the exam asks for, left out when it counts in a unit this version doesn't know. */
internal val WritingPromptOutput.askedLength: WritingLengthOutput?
    get() = answerLength?.takeIf { it.unit == WritingLengthOutput.Unit.LINES || it.unit == WritingLengthOutput.Unit.WORDS }

/** The length as a count reads it: "30", "20–30", or "250+" with no maximum. */
@Composable
private fun writingLimits(length: WritingLengthOutput): String {
    val max = length.max ?: return "${length.min}+"
    return length.min?.let { rangeText("$it", "$max") } ?: "$max"
}

/** The length as a fact of its own: "Up to 30 lines", "20–30 lines", "At least 250 words". */
@Composable
internal fun writingLengthFact(length: WritingLengthOutput): String {
    val lines = length.unit == WritingLengthOutput.Unit.LINES
    val min = length.min?.toInt()
    val max = length.max?.toInt()
    return when {
        min != null && max != null -> {
            stringResource(if (lines) R.string.essay_length_lines else R.string.essay_length_words, writingLimits(length))
        }

        max != null -> {
            pluralStringResource(if (lines) R.plurals.essay_up_to_lines else R.plurals.essay_up_to_words, max, max)
        }

        else -> {
            pluralStringResource(if (lines) R.plurals.essay_at_least_lines else R.plurals.essay_at_least_words, min ?: 0, min ?: 0)
        }
    }
}

/**
 * How long an answer is against that length: "about 23 of 20–30 lines", "120 of 250+ words". An answer past a minimum
 * with no maximum has nothing left to reach, so it's only its own count.
 */
@Composable
internal fun writingCountLine(
    used: Int,
    unit: WritingLengthOutput.Unit,
    length: WritingLengthOutput?,
): String {
    val lines = unit == WritingLengthOutput.Unit.LINES
    val met = length?.max == null && used >= (length?.min ?: 0)
    if (length == null || met) {
        return pluralStringResource(if (lines) R.plurals.essay_about_lines else R.plurals.essay_words, used, used)
    }
    val limits = writingLimits(length)
    return when {
        !lines -> stringResource(R.string.essay_words_used, "$used", limits)
        used == 0 -> stringResource(R.string.essay_lines_empty, limits)
        else -> stringResource(R.string.essay_lines_used, "$used", limits)
    }
}

/** An answer's count line, whether it's past the line limit, and where it and the minimum sit on the most the exam takes. */
internal data class WritingCount(
    val line: String,
    val over: Boolean = false,
    /** Null without a maximum, where a bar would be full too soon. */
    val share: Float? = null,
    val minimumShare: Float? = null,
    val inLines: Boolean = false,
)

@Composable
internal fun writingCount(
    text: String,
    writing: WritingPromptOutput,
): WritingCount {
    val length = writing.askedLength
    val max = length?.max?.toInt()
    val inLines = length?.unit == WritingLengthOutput.Unit.LINES
    val lines =
        remember(text, writing.charactersPerLine, writing.maxCharactersPerLine, max, inLines) {
            if (inLines) countWritingLines(text, writing.charactersPerLine.toInt(), writing.maxCharactersPerLine.toInt(), max) else null
        }
    val used = if (lines == null) countWords(text) else lines.estimated.takeIf { text.isNotBlank() } ?: 0
    val over = lines != null && max != null && used > max
    val line =
        if (over) {
            stringResource(
                if (lines.ignoredFrom != null) R.string.essay_lines_end_unread else R.string.essay_lines_may_not_fit,
                "$used",
                writingLimits(length),
            )
        } else {
            writingCountLine(used, length?.unit ?: WritingLengthOutput.Unit.WORDS, length)
        }
    return WritingCount(
        line,
        over,
        share = max?.let { used.toFloat() / it },
        minimumShare = max?.let { length.min?.toFloat()?.div(it) },
        inLines = inLines,
    )
}

/**
 * Main's `WritingLineCount`: "about 23 of 20–30 lines" under a meter that fills as the answer grows, with a tick at the
 * exam's minimum, warning once it's past the line limit; the words alone without a maximum. Kept in view while the
 * answer is written, since it says how much is left.
 */
@Composable
internal fun WritingLineCount(
    count: WritingCount,
    modifier: Modifier = Modifier,
    meter: Boolean = true,
) {
    Column(modifier, verticalArrangement = Arrangement.spacedBy(6.dp)) {
        if (meter && count.share != null) {
            Box {
                Meter(
                    count.share,
                    color = if (count.over) MaterialTheme.zoonk.warning else MaterialTheme.colorScheme.tertiary,
                    height = 4.dp,
                )
                count.minimumShare?.let { MeterTick(it, Modifier.matchParentSize()) }
            }
        }
        Text(
            count.line,
            // Lines change a few times an answer; words would announce every word.
            if (count.inLines) Modifier.semantics { liveRegion = LiveRegionMode.Polite } else Modifier,
            color = if (count.over) MaterialTheme.zoonk.warningText else MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.zoonkType.data,
        )
    }
}
