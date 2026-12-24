package com.zoonk.android.feature.guide

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withLink
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.richtext.drawWordBox
import com.zoonk.android.ui.richtext.drawWordLine
import com.zoonk.android.ui.richtext.withWordBoxRoom
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.GuidePartState
import com.zoonk.api.models.GuidePassage
import com.zoonk.api.models.GuidePassageMark

/** A text to read, with the parts that can be pressed underlined as links are. */
@Composable
internal fun PassageBlock(
    block: GuidePassage,
    taps: BlockTaps,
) {
    val rule = MaterialTheme.zoonk.vizAccent
    val by = factsLine(block.title, block.author)
    val isLit = block.marks.any { it.state == GuidePartState.NOW }

    Column(
        Modifier
            .fillMaxWidth()
            .litPart(if (isLit) GuidePartState.NOW else GuidePartState.PLAIN)
            .drawBehind {
                val width = RULE.toPx()
                val x = if (layoutDirection == LayoutDirection.Ltr) width / 2 else size.width - width / 2
                drawLine(rule, Offset(x, 0f), Offset(x, size.height), width)
            }.padding(start = 17.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        if (by.isNotEmpty()) {
            Text(
                by,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                fontWeight = FontWeight.Medium,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
        MarkedText(block, taps)
    }
}

private data class MarkLook(
    val fill: Color = Color.Transparent,
    val ink: Color = Color.Unspecified,
    val line: Color = Color.Transparent,
    val isStruck: Boolean = false,
)

@Composable
private fun markLook(
    mark: GuidePassageMark,
    taps: BlockTaps,
): MarkLook {
    val look =
        when (taps.stateOf(mark.id, mark.state)) {
            GuidePartState.DONE -> MarkLook(MaterialTheme.zoonk.vizAccentSoft, MaterialTheme.zoonk.vizAccentText)
            GuidePartState.NOW -> MarkLook(MaterialTheme.zoonk.vizHighlightSoft)
            GuidePartState.WRONG -> MarkLook(MaterialTheme.zoonk.destructive.copy(alpha = STRUCK_ALPHA), isStruck = true)
            GuidePartState.DIM -> MarkLook(ink = MaterialTheme.colorScheme.onSurface.copy(alpha = DIM_ALPHA))
            else -> MarkLook()
        }
    return if (taps.canTap(mark.id)) look.copy(line = MaterialTheme.colorScheme.onSurface.copy(alpha = LINK_ALPHA)) else look
}

/** Each part that can be pressed is a link, so TalkBack finds it in the text and reads it by its own words. */
@Composable
private fun MarkedText(
    block: GuidePassage,
    taps: BlockTaps,
) {
    val isMarking = taps.names.isNotEmpty()
    val base =
        if (block.text.length <= SHORT_TEXT) MaterialTheme.typography.headlineSmall else MaterialTheme.zoonkType.lessonText
    val style = if (isMarking) base.copy(lineHeight = base.fontSize * MARKING_LINE) else base
    val marks = block.marks.sortedBy { it.start }
    val looks = marks.map { it to markLook(it, taps) }
    val text =
        buildAnnotatedString {
            var from = 0
            looks.forEach { (mark, look) ->
                val start = mark.start.toInt().coerceIn(from, block.text.length)
                val end = mark.end.toInt().coerceIn(start, block.text.length)
                append(block.text.substring(from, start))
                val words = block.text.substring(start, end)
                val span = SpanStyle(color = look.ink, textDecoration = TextDecoration.LineThrough.takeIf { look.isStruck })
                if (taps.canTap(mark.id)) {
                    val pressed = SpanStyle(background = MaterialTheme.zoonk.vizAccentSoft)
                    val link =
                        LinkAnnotation.Clickable(mark.id, TextLinkStyles(span, pressed, pressed, pressed)) { taps.onTap(mark.id) }
                    withLink(link) { append(words) }
                } else {
                    withStyle(span) { append(words) }
                }
                from = end
            }
            append(block.text.substring(from))
        }
    val shown = remember(text) { withRoom(text, marks) }
    var layout by remember { mutableStateOf<TextLayoutResult?>(null) }

    Text(
        shown,
        Modifier
            .nudged(taps.isNudged && taps.isLive)
            .drawWithContent {
                val result = layout
                looks.forEach { (mark, look) ->
                    if (result != null && look.fill != Color.Transparent) {
                        drawWordBox(result, mark.start.toInt(), mark.end.toInt(), look.fill)
                    }
                }
                drawContent()
                looks.forEach { (mark, look) ->
                    if (result != null && look.line != Color.Transparent) {
                        drawWordLine(result, mark.start.toInt(), mark.end.toInt(), look.line)
                    }
                }
            },
        style = style,
        onTextLayout = { layout = it },
    )
}

private fun withRoom(
    text: AnnotatedString,
    marks: List<GuidePassageMark>,
) = withWordBoxRoom(text, marks.map { it.start.toInt() to it.end.toInt() })

private val RULE = 3.dp
private const val MARKING_LINE = 1.9f
private const val LINK_ALPHA = 0.6f
private const val STRUCK_ALPHA = 0.15f
