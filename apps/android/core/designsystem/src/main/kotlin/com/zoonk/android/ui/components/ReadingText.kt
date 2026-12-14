package com.zoonk.android.ui.components

import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.ContentDrawScope
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.layout.layout
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.LineBreak
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Constraints
import com.zoonk.android.ui.theme.balanced
import kotlin.math.ceil

@Composable
fun ReadingText(
    text: String,
    modifier: Modifier = Modifier,
    color: Color = Color.Unspecified,
    style: TextStyle = LocalTextStyle.current,
) {
    ReadingText(AnnotatedString(text), modifier, color, style)
}

/** Fill the line. If just one word spills, move a whole word down with it without adding a line. */
@Composable
fun ReadingText(
    text: AnnotatedString,
    modifier: Modifier = Modifier,
    color: Color = Color.Unspecified,
    style: TextStyle = LocalTextStyle.current,
    maxLines: Int = Int.MAX_VALUE,
    softWrap: Boolean = true,
    drawOverlay: (ContentDrawScope.(TextLayoutResult) -> Unit)? = null,
    drawMarks: (DrawScope.(TextLayoutResult) -> Unit)? = null,
) {
    val readingStyle = if (style.textAlign == TextAlign.Center) style.balanced() else style
    val paragraph = modifier.paragraphWidth(text, readingStyle, maxLines)
    val layout = if (drawMarks == null && drawOverlay == null) null else remember(text) { mutableStateOf<TextLayoutResult?>(null) }
    Text(
        text,
        if (layout == null) {
            paragraph
        } else {
            paragraph.drawWithContent {
                val result = layout.value
                if (result != null) drawMarks?.invoke(this, result)
                drawContent()
                if (result != null) drawOverlay?.invoke(this, result)
            }
        },
        color = color,
        style = readingStyle,
        maxLines = maxLines,
        softWrap = softWrap,
        overflow = if (maxLines == Int.MAX_VALUE) TextOverflow.Clip else TextOverflow.Ellipsis,
        onTextLayout = { layout?.value = it },
    )
}

@Composable
private fun Modifier.paragraphWidth(
    text: AnnotatedString,
    style: TextStyle,
    maxLines: Int,
): Modifier {
    if (style.lineBreak.strategy != LineBreak.Strategy.HighQuality || maxLines != Int.MAX_VALUE) return this
    if (text.text.lastIndexOf(' ') <= text.text.indexOf(' ')) return this
    val measurer = rememberTextMeasurer(cacheSize = 2)
    return layout { measurable, constraints ->
        val limit =
            if (measurable.maxIntrinsicWidth(Constraints.Infinity) <= constraints.maxWidth) {
                constraints.maxWidth
            } else {
                measurer.sentenceWidth(text, style, constraints.maxWidth)
            }
        val child = measurable.measure(constraints.copy(minWidth = minOf(limit, constraints.minWidth), maxWidth = limit))
        val width = maxOf(child.width, constraints.minWidth)
        layout(width, child.height) {
            val room = width - child.width
            when (style.textAlign) {
                TextAlign.Right -> child.place(room, 0)
                TextAlign.Left -> child.place(0, 0)
                TextAlign.End -> child.placeRelative(room, 0)
                else -> child.placeRelative(0, 0)
            }
        }
    }
}

private fun TextMeasurer.sentenceWidth(
    text: AnnotatedString,
    style: TextStyle,
    width: Int,
): Int {
    val lines = measure(text, style, constraints = Constraints(maxWidth = width))
    val last = lines.lineCount - 1
    val gap = text.text.lastIndexOf(' ')
    if (last < 1 || lines.getLineStart(last) != gap + 1) return width

    // Let one more word spill. Narrowing to the penultimate line can add a line earlier in a long paragraph.
    val widest = (0 until last).maxOf { lines.getLineRight(it) - lines.getLineLeft(it) }
    val narrower = ceil(widest).toInt() - 1
    if (narrower !in 1 until width) return width
    val trial = measure(text, style, constraints = Constraints(maxWidth = narrower))
    if (trial.lineCount != lines.lineCount) return width
    val start = trial.getLineStart(last)
    return if (start in 1 until gap && text[start - 1] == ' ') narrower else width
}
