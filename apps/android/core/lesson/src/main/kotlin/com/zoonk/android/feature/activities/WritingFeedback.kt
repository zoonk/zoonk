package com.zoonk.android.feature.activities

import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.style.TextDecoration
import com.zoonk.android.R
import com.zoonk.android.ui.components.FeedbackTone
import com.zoonk.android.ui.theme.zoonk

/** What the learner wrote or said, with the words the feedback is about marked in it. */
@Composable
fun markedWords(
    text: String,
    quote: String?,
    isStrength: Boolean,
): AnnotatedString {
    val start = quote?.let(text::indexOf) ?: -1
    val tone = if (isStrength) MaterialTheme.colorScheme.tertiary else MaterialTheme.zoonk.warning
    return buildAnnotatedString {
        append(text)
        if (quote != null && start >= 0) {
            val mark = SpanStyle(background = tone.copy(alpha = MARK_ALPHA), textDecoration = TextDecoration.Underline)
            addStyle(mark, start, start + quote.length)
        }
    }
}

/**
 * The one thing to say about words with no right answer: what works in them or what to change. When nobody could read them, a good
 * example takes its place.
 */
@Composable
fun writingResult(
    explanation: String?,
    isStrength: Boolean,
    sample: String,
): ToolResult {
    if (explanation == null) {
        return ToolResult(stringResource(R.string.player_example), AnnotatedString(sample), FeedbackTone.Neutral)
    }
    val word = if (isStrength) R.string.player_this_works else R.string.player_one_thing_to_change
    return ToolResult(stringResource(word), AnnotatedString(explanation), if (isStrength) FeedbackTone.Right else FeedbackTone.Almost)
}

private const val MARK_ALPHA = 0.15f
