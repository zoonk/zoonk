package com.zoonk.android.ui.components

import androidx.compose.foundation.text.InlineTextContent
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.theme.LocalMoreContrast

private const val LINE_ALPHA = 0.3f
private const val HOVER_ALPHA = 0.12f
private const val PRESS_ALPHA = 0.24f

private fun AnnotatedString.interactiveLinks(colors: ColorScheme): AnnotatedString =
    mapAnnotations { range ->
        val link = range.item as? LinkAnnotation ?: return@mapAnnotations range
        val styles =
            TextLinkStyles(
                style = link.styles?.style,
                focusedStyle = SpanStyle(color = colors.onPrimary, background = colors.primary),
                hoveredStyle = SpanStyle(color = colors.onSurface, background = colors.onSurface.copy(alpha = HOVER_ALPHA)),
                pressedStyle = SpanStyle(color = colors.onSurface, background = colors.onSurface.copy(alpha = PRESS_ALPHA)),
            )
        val styled =
            when (link) {
                is LinkAnnotation.Clickable -> link.copy(styles = styles)
                is LinkAnnotation.Url -> link.copy(styles = styles)
                else -> return@mapAnnotations range
            }
        AnnotatedString.Range(styled, range.start, range.end, range.tag)
    }

/** A button owns the whole label's action. Inline actions stay on Compose's link annotations. */
@Composable
fun LinkLabel(
    text: String,
    modifier: Modifier = Modifier,
    color: Color = Color.Unspecified,
    textAlign: TextAlign? = null,
    style: TextStyle = LocalTextStyle.current,
) {
    var layout by remember { mutableStateOf<TextLayoutResult?>(null) }
    val ink = linkInk()
    Text(
        text,
        modifier.drawBehind { layout?.let { drawLink(it, 0, it.layoutInput.text.length, ink) } },
        color = color,
        textAlign = textAlign,
        style = style,
        onTextLayout = { layout = it },
    )
}

@Composable
fun LinkText(
    text: AnnotatedString,
    modifier: Modifier = Modifier,
    color: Color = Color.Unspecified,
    style: TextStyle = LocalTextStyle.current,
    inlineContent: Map<String, InlineTextContent> = emptyMap(),
    maxLines: Int = Int.MAX_VALUE,
    softWrap: Boolean = true,
    overflow: TextOverflow = TextOverflow.Clip,
    onTextLayout: ((TextLayoutResult) -> Unit)? = null,
) {
    val links = remember(text) { text.getLinkAnnotations(0, text.length) }
    val colors = MaterialTheme.colorScheme
    val shownText = remember(text, colors) { if (links.isEmpty()) text else text.interactiveLinks(colors) }
    var layout by remember(text.text) { mutableStateOf<TextLayoutResult?>(null) }
    val ink = linkInk()
    Text(
        shownText,
        modifier =
            if (links.isEmpty()) {
                modifier
            } else {
                modifier.drawBehind {
                    val shown = layout ?: return@drawBehind
                    links.forEach { drawLink(shown, it.start, it.end, ink) }
                }
            },
        color = color,
        style = style,
        inlineContent = inlineContent,
        maxLines = maxLines,
        softWrap = softWrap,
        overflow = overflow,
        onTextLayout = {
            if (links.isNotEmpty()) layout = it
            onTextLayout?.invoke(it)
        },
    )
}

@Composable
private fun linkInk(): Color = MaterialTheme.colorScheme.onSurface.copy(alpha = if (LocalMoreContrast.current) 1f else LINE_ALPHA)

/** A logical range can occupy several visual runs on one line. Clip to the same selection path Compose uses. */
private fun DrawScope.drawLink(
    layout: TextLayoutResult,
    start: Int,
    end: Int,
    ink: Color,
) {
    if (start >= end) return
    val width = 1.dp.toPx()
    for (line in layout.getLineForOffset(start)..layout.getLineForOffset(end - 1)) {
        val from = maxOf(start, layout.getLineStart(line))
        val to = minOf(end, layout.getLineEnd(line, visibleEnd = true))
        if (from >= to) continue
        val y = minOf(layout.getLineBaseline(line) + 4.dp.toPx() * fontScale, layout.getLineBottom(line) - width / 2)
        clipPath(layout.getPathForRange(from, to)) {
            drawLine(ink, Offset(0f, y), Offset(size.width, y), strokeWidth = width)
        }
    }
}
