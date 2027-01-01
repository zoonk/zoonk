package com.zoonk.android.ui.components

import androidx.compose.foundation.text.InlineTextContent
import androidx.compose.foundation.text.TextAutoSize
import androidx.compose.foundation.text.modifiers.TextAutoSizeLayoutScope
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp

/**
 * A title that keeps each word whole: where a word would break across lines, as at the largest text
 * sizes, it steps down a size at a time until every word fits its line, never below its size at the
 * default text scale, and wraps between words, as Apple's `PageHeader` does.
 */
@Composable
fun WholeWordsText(
    text: String,
    style: TextStyle,
    modifier: Modifier = Modifier,
    color: Color = Color.Unspecified,
    textAlign: TextAlign? = null,
    maxLines: Int = Int.MAX_VALUE,
) = WholeWordsText(AnnotatedString(text), style, emptyMap(), modifier, color, textAlign, maxLines)

/** The same with something drawn among its words, such as a check after a name. */
@Composable
fun WholeWordsText(
    text: AnnotatedString,
    style: TextStyle,
    inlineContent: Map<String, InlineTextContent>,
    modifier: Modifier = Modifier,
    color: Color = Color.Unspecified,
    textAlign: TextAlign? = null,
    maxLines: Int = Int.MAX_VALUE,
) {
    Text(
        text,
        modifier,
        color = color,
        textAlign = textAlign,
        style = style.lineHeightInEm(),
        maxLines = maxLines,
        inlineContent = inlineContent,
        overflow = TextOverflow.Ellipsis,
        autoSize = WholeWords(style.fontSize),
    )
}

/**
 * One size for a row of labels that sit side by side, each [width] wide (a bar's tabs): the size
 * [WholeWordsText] would give the label that needs the most room, so the row keeps one size. Pass
 * the result to [WholeWordsText], which still steps down a label the estimate let through.
 */
@Composable
fun rememberWholeWordsStyle(
    texts: List<String>,
    style: TextStyle,
    width: Dp,
): TextStyle {
    val measurer = rememberTextMeasurer()
    val density = LocalDensity.current

    return remember(texts, style, width, density) {
        val base = style.lineHeightInEm()
        val size = base.fontSize
        if (!size.isSp) return@remember base

        val constraints = Constraints(maxWidth = with(density) { width.roundToPx() }.coerceAtLeast(0))
        val floor = size.value / density.fontScale
        var candidate = size.value
        while (candidate > floor) {
            val shown = base.copy(fontSize = candidate.sp)
            val fits = texts.none { measurer.measure(it, shown, constraints = constraints).breaksAWord(AnnotatedString(it)) }
            if (fits) return@remember shown
            candidate *= STEP
        }
        base.copy(fontSize = floor.sp)
    }
}

private fun TextStyle.lineHeightInEm(): TextStyle =
    if (lineHeight.isSp && fontSize.isSp) copy(lineHeight = (lineHeight.value / fontSize.value).em) else this

private data class WholeWords(
    val size: TextUnit,
) : TextAutoSize {
    override fun TextAutoSizeLayoutScope.getFontSize(
        constraints: Constraints,
        text: AnnotatedString,
    ): TextUnit {
        if (!size.isSp || !constraints.hasBoundedWidth) return size

        val shown = size.toPx()
        val floor = size.value.dp.toPx()
        var candidate = shown
        while (candidate > floor) {
            val fontSize = candidate.toSp()
            if (!performLayout(constraints, text, fontSize).breaksAWord(text)) return fontSize
            candidate *= STEP
        }
        return floor.toSp()
    }
}

private fun TextLayoutResult.breaksAWord(text: AnnotatedString): Boolean =
    (0 until lineCount - 1).any { line ->
        val end = getLineEnd(line)
        end in 1 until text.length && text[end - 1].isWordLetter() && text[end].isWordLetter()
    }

/** Chinese and Japanese break between any two characters on purpose, and a hyphen is where a word may break. */
private fun Char.isWordLetter(): Boolean {
    if (isWhitespace() || this == '-' || this == '­') return false
    return when (Character.UnicodeScript.of(code)) {
        Character.UnicodeScript.HAN,
        Character.UnicodeScript.HIRAGANA,
        Character.UnicodeScript.KATAKANA,
        -> false

        else -> true
    }
}

private const val STEP = 0.9f
