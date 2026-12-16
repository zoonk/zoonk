package com.zoonk.android.ui.richtext

import androidx.annotation.StringRes
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withStyle

@Composable
fun FeedbackLine(
    @StringRes message: Int,
    value: SpokenText,
    modifier: Modifier = Modifier,
    label: SpanStyle =
        MaterialTheme.typography.titleSmall
            .toSpanStyle()
            .copy(color = MaterialTheme.colorScheme.onSurfaceVariant),
    style: TextStyle = MaterialTheme.typography.bodyLarge,
) {
    RichTextLine(feedbackText(message, value, label), modifier, style)
}

private const val VALUE = "\uE000"

@Composable
fun feedbackText(
    @StringRes message: Int,
    value: SpokenText,
    label: SpanStyle,
): SpokenText {
    val format = stringResource(message, VALUE)
    val before = format.substringBefore(VALUE)
    val after = format.substringAfter(VALUE)
    val text =
        buildAnnotatedString {
            withStyle(label) { append(before) }
            append("\u2068")
            append(value.text)
            append("\u2069")
            withStyle(label) { append(after) }
        }
    return SpokenText(text, before + (value.spoken ?: value.text.text) + after)
}
