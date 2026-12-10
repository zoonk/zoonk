package com.zoonk.android.ui.richtext

import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.isSpecified

/**
 * Text heavier than regular, with the weight filled in where Geist has no glyph (Chinese, Japanese, Hebrew, Arabic…):
 * Android draws those from fonts that come in regular and bold only, so a medium sentence would show them regular. An
 * outline over just those characters thickens them, as a synthetic weight; layout doesn't change.
 */
fun Modifier.fallbackWeight(
    measurer: TextMeasurer,
    layout: () -> TextLayoutResult?,
): Modifier =
    drawWithContent {
        drawContent()
        val laid = layout() ?: return@drawWithContent
        val input = laid.layoutInput
        val weight = input.style.fontWeight ?: FontWeight.Normal
        val size = input.style.fontSize
        if (weight <= FontWeight.Normal || !size.isSpecified) return@drawWithContent
        val outline = fallbackOutline(input.text) ?: return@drawWithContent
        val copy =
            measurer.measure(
                outline,
                input.style,
                input.overflow,
                input.softWrap,
                input.maxLines,
                input.placeholders,
                input.constraints,
                input.layoutDirection,
                input.density,
                input.fontFamilyResolver,
            )
        val width = size.toPx() * OUTLINE_PER_WEIGHT_EM * (weight.weight - FontWeight.Normal.weight)
        drawText(copy, drawStyle = Stroke(width, join = StrokeJoin.Round))
    }

/** [text] with only the characters Geist lacks left visible, or null when it has none. */
private fun fallbackOutline(text: AnnotatedString): AnnotatedString? {
    val lacks = BooleanArray(text.length)
    var index = 0
    while (index < text.length) {
        val point = text.text.codePointAt(index)
        val next = index + Character.charCount(point)
        lacks.fill(!inGeist(point), index, next)
        index = next
    }
    if (lacks.none { it }) return null
    return AnnotatedString
        .Builder(text)
        .apply {
            addStyle(SpanStyle(textDecoration = TextDecoration.None), 0, text.length)
            var start = 0
            while (start < text.length) {
                var end = start
                while (end < text.length && lacks[end] == lacks[start]) end++
                if (!lacks[start]) addStyle(SpanStyle(color = Color.Transparent), start, end)
                start = end
            }
        }.toAnnotatedString()
}

private fun inGeist(point: Int): Boolean =
    when (Character.UnicodeScript.of(point)) {
        Character.UnicodeScript.LATIN,
        Character.UnicodeScript.GREEK,
        Character.UnicodeScript.CYRILLIC,
        Character.UnicodeScript.INHERITED,
        -> true

        Character.UnicodeScript.COMMON -> point < CJK_SYMBOLS

        else -> false
    }

private const val CJK_SYMBOLS = 0x2E80

// Geist's stems grow about this much per weight unit, from regular up.
private const val OUTLINE_PER_WEIGHT_EM = 0.00025f
