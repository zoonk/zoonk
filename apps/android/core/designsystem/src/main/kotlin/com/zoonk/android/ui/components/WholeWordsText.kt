package com.zoonk.android.ui.components

import androidx.compose.foundation.text.TextAutoSize
import androidx.compose.foundation.text.modifiers.TextAutoSizeLayoutScope
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em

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
) {
    Text(
        text,
        modifier,
        color = color,
        textAlign = textAlign,
        style = style.lineHeightInEm(),
        maxLines = maxLines,
        overflow = TextOverflow.Ellipsis,
        autoSize = WholeWords(style.fontSize),
    )
}

private fun TextStyle.lineHeightInEm(): TextStyle =
    if (lineHeight.isSp && fontSize.isSp) copy(lineHeight = (lineHeight.value / fontSize.value).em) else this

internal data class WholeWords(
    val size: TextUnit,
    val avoidLoneWord: Boolean = false,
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
            val layout = performLayout(constraints, text, fontSize)
            if (!layout.breaksAWord(text) && (!avoidLoneWord || !layout.hasLoneLastWord(text))) return fontSize
            candidate *= STEP
        }
        return floor.toSp()
    }
}

private fun TextLayoutResult.hasLoneLastWord(text: AnnotatedString): Boolean {
    if (lineCount < 2) return false
    val last = lineCount - 1
    val start = getLineStart(last)
    if (start == 0 || text[start - 1] == '\n') return false
    val line = text.substring(start, getLineEnd(last, visibleEnd = true))
    return line.any(Char::isWordLetter) && line.none(Char::isWhitespace)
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
