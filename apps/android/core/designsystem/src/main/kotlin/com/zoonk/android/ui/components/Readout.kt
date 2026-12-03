package com.zoonk.android.ui.components

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.em
import com.zoonk.android.ui.theme.withTabularFigures

/**
 * A quantity the eye lands on (main's `BigQuantity`): its numbers in [style], semibold with
 * tabular figures, a percent sign included, and its words ("min left", "/ 5 hr") medium in
 * `onSurfaceVariant`, at 0.45 of the number's size and never under the small button's 13sp.
 */
@Composable
fun Readout(
    text: String,
    modifier: Modifier = Modifier,
    style: TextStyle = MaterialTheme.typography.headlineSmall,
    textAlign: TextAlign? = null,
) {
    Text(text = readout(text, unitStyle(style)), modifier = modifier, style = readoutStyle(style), textAlign = textAlign)
}

/** A readout whose big part is [strong] where [text] holds it ("2 of 20 left", "more on Dec 31"), the rest its words. */
@Composable
fun Readout(
    text: String,
    strong: String,
    modifier: Modifier = Modifier,
    style: TextStyle = MaterialTheme.typography.headlineSmall,
) {
    val unit = unitStyle(style).copy(fontWeight = FontWeight.Medium)
    val at = text.indexOf(strong)
    val shown =
        buildAnnotatedString {
            if (at < 0 || strong.isEmpty()) {
                append(text)
            } else {
                withStyle(unit) { append(text, 0, at) }
                append(strong)
                withStyle(unit) { append(text, at + strong.length, text.length) }
            }
        }
    Text(text = shown, modifier = modifier, style = readoutStyle(style))
}

/** A month as a readout (main's `MonthYear`): the month big and its [year] small, in the order [text] puts them. */
@Composable
fun MonthReadout(
    text: String,
    year: String,
    modifier: Modifier = Modifier,
    style: TextStyle = MaterialTheme.typography.headlineSmall,
    textAlign: TextAlign? = null,
) {
    val unit = unitStyle(style).copy(fontWeight = FontWeight.Medium)
    Text(text = monthReadout(text, year, unit), modifier = modifier, style = readoutStyle(style), textAlign = textAlign)
}

/** The [year] as the language writes it alone ("2026년") and the gap beside it are the small part, as a number's unit is. */
internal fun monthReadout(
    text: String,
    year: String,
    unit: SpanStyle,
): AnnotatedString =
    buildAnnotatedString {
        append(text)
        val at = text.indexOf(year)
        if (at >= 0) {
            val start = text.substring(0, at).trimEnd().length
            val end = text.length - text.substring(at + year.length).trimStart().length
            addStyle(unit, start, end)
        }
    }

private fun readoutStyle(style: TextStyle) = style.withTabularFigures().copy(fontWeight = FontWeight.SemiBold)

// A share of the number as drawn, so it holds at every text size: Android grows a large sp, such as the number's, far
// less than a small one.
@Composable
private fun unitStyle(style: TextStyle): SpanStyle {
    val share = maxOf(UNIT_SHARE, MaterialTheme.typography.labelMedium.fontSize.value / style.fontSize.value)
    return SpanStyle(
        fontSize = with(LocalDensity.current) { (style.fontSize.toPx() * share).toSp() },
        letterSpacing = UNIT_TRACKING.em,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
}

/** Digits in any script, and the separators between them ("1,292", "3.5", a range's "450–570"), are the number, with a "+" after them ("10+"). */
internal fun readout(
    text: String,
    unit: SpanStyle,
): AnnotatedString =
    buildAnnotatedString {
        var index = 0
        while (index < text.length) {
            val end = numberEnd(text, index)
            if (end > index) {
                append(text, index, end)
                index = end
            } else {
                val next = (index until text.length).firstOrNull { numberEnd(text, it) > it } ?: text.length
                withStyle(unit.copy(fontWeight = FontWeight.Medium)) { append(text, index, next) }
                index = next
            }
        }
    }

private fun numberEnd(
    text: String,
    start: Int,
): Int {
    val signed = text[start] in "+−-" && text.getOrNull(start + 1)?.isDigit() == true
    if (!text[start].isDigit() && !signed) return start
    var end = if (signed) start + 1 else start
    while (end < text.length &&
        (text[end].isDigit() || (text[end] in SEPARATORS && end + 1 < text.length && text[end + 1].isDigit()))
    ) {
        end++
    }
    return when {
        text.getOrNull(end) == '%' || text.getOrNull(end) == '+' -> end + 1
        text.getOrNull(end) in PERCENT_SPACES && text.getOrNull(end + 1) == '%' -> end + 2
        else -> end
    }
}

private val SEPARATORS = setOf(',', '.', ' ', ' ', '\'', '٬', '٫', '–')

/** The spaces some languages put before "%" ("70 %"), as main's `splitQuantity` reads them. */
private val PERCENT_SPACES = setOf('\u00A0', '\u202F')

private const val UNIT_SHARE = 0.45f
private const val UNIT_TRACKING = -0.01f
