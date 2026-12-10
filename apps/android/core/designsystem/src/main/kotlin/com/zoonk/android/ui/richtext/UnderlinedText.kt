package com.zoonk.android.ui.richtext

import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.intl.LocaleList
import androidx.compose.ui.text.style.TextDirection
import androidx.compose.ui.text.withStyle

/** A run of a sentence and whether it's [marked]. */
@Immutable
data class SentencePart(
    val text: String,
    val marked: Boolean,
)

/**
 * A sentence drawn as written, each marked run under the hand-drawn underline a teaching screen gives its phrase. It's
 * never read as lesson text, so a `$5` or a `*` in it stays what it is. A sentence in [language] takes its letters,
 * its line breaks and its direction, and starts on the column's start edge, as every paragraph does.
 */
@Composable
fun UnderlinedText(
    parts: List<SentencePart>,
    style: TextStyle,
    modifier: Modifier = Modifier,
    language: String? = null,
) {
    val text =
        remember(parts, language) {
            buildAnnotatedString {
                withStyle(SpanStyle(localeList = language?.let(::LocaleList))) {
                    parts.forEach { part ->
                        val start = length
                        append(part.text)
                        if (part.marked) addStringAnnotation(TextMarkKind.Underline.tag, "", start, length)
                    }
                }
            }
        }
    RichTextLine(SpokenText(text), modifier, inLanguage(style, language))
}

/** [style] for text in [language]: its letters and line breaks, and its own direction. */
fun inLanguage(
    style: TextStyle,
    language: String?,
): TextStyle = if (language == null) style else style.copy(localeList = LocaleList(language), textDirection = TextDirection.Content)
