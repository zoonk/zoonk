package com.zoonk.android.ui.richtext

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.intl.LocaleList
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextDirection
import androidx.compose.ui.text.withStyle
import com.zoonk.android.ui.theme.zoonk

@Immutable
data class SentencePart(
    val text: String,
    val marked: Boolean,
)

/** Never read as lesson text, so a `$5` or a `*` in the sentence stays what it is. */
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
    val marks = remember(text) { textMarks(text) }
    val ink = MaterialTheme.zoonk.warning
    val measurer = rememberTextMeasurer(cacheSize = 1)
    var layout by remember { mutableStateOf<TextLayoutResult?>(null) }

    Text(
        text,
        modifier
            .drawBehind { layout?.let { drawTextMarks(it, marks, Color.Transparent, ink, Color.Transparent) } }
            .fallbackWeight(measurer) { layout },
        style = inLanguage(style, language),
        onTextLayout = { layout = it },
    )
}

fun inLanguage(
    style: TextStyle,
    language: String?,
): TextStyle = if (language == null) style else style.copy(localeList = LocaleList(language), textDirection = TextDirection.Content)
