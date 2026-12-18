package com.zoonk.android.feature.activities

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ProvideTextStyle
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.compositeOver
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.LineBreak
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.AnswerResult
import com.zoonk.android.ui.components.answerTone
import com.zoonk.android.ui.components.reservesRoom
import com.zoonk.android.ui.richtext.RichText
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk

internal val LocalActivityNote = compositionLocalOf<@Composable () -> Unit> { {} }

/**
 * Main's `ActivityCanvas`: the panel a template draws in. [description] says what a drawing shows,
 * in words, for TalkBack; a canvas of text and controls says it all already, so it has none.
 */
@Composable
fun ActivityCanvas(
    modifier: Modifier = Modifier,
    description: String? = null,
    gap: Dp = 12.dp,
    content: @Composable ColumnScope.() -> Unit,
) {
    Column(
        modifier =
            modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(ZoonkRadius.xl + CANVAS_PADDING))
                .background(activityCanvasColor())
                .then(if (description == null) Modifier else Modifier.semantics { contentDescription = description })
                .padding(CANVAS_PADDING),
        verticalArrangement = Arrangement.spacedBy(gap),
    ) {
        content()
        LocalActivityNote.current()
    }
}

/** Main's `p-4`; the canvas's corner is its boxes' (`ZoonkRadius.xl`) plus this, so the two curves run side by side. */
private val CANVAS_PADDING = 16.dp

/** The canvas's color on the screen, for what has to blend into it, like a label's halo. */
@Composable
fun activityCanvasColor(): Color =
    MaterialTheme.colorScheme.surfaceContainerHigh
        .copy(alpha = CANVAS_ALPHA)
        .compositeOver(MaterialTheme.colorScheme.surface)

/** Main's canvas header: its labels, then the live readout beside them, or under them when they need the room. */
@Composable
fun ActivityCanvasHeader(
    readout: @Composable () -> Unit,
    itemVerticalAlignment: Alignment.Vertical = Alignment.Top,
    labels: @Composable ColumnScope.() -> Unit,
) {
    FlowRow(
        Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalArrangement = Arrangement.spacedBy(4.dp),
        itemVerticalAlignment = itemVerticalAlignment,
    ) {
        Column(Modifier.padding(end = 12.dp), verticalArrangement = Arrangement.spacedBy(2.dp), content = labels)
        readout()
    }
}

/**
 * Main's `LineMarker`: a small icon centered on the first line of [style]'s text beside it. Main sizes it with the text,
 * so here the learner's font size grows its sizes too, and a mark stays as large as the words it leads.
 */
@Composable
fun LineMarker(
    style: TextStyle,
    content: @Composable () -> Unit,
) {
    val density = LocalDensity.current
    val height = with(density) { style.lineHeight.toDp() }
    Box(Modifier.height(height), contentAlignment = Alignment.Center) {
        CompositionLocalProvider(LocalDensity provides Density(density.density * density.fontScale, 1f), content = content)
    }
}

/** Main's `ActivityReadout`: the big live number. */
@Composable
fun ActivityReadout(
    text: String,
    modifier: Modifier = Modifier,
    color: Color = Color.Unspecified,
    style: TextStyle = activityReadoutStyle(),
) {
    Text(text, modifier, color, style = style)
}

@Composable
fun activityReadoutStyle(): TextStyle =
    MaterialTheme.typography.headlineSmall
        .withTabularFigures()
        .copy(fontWeight = FontWeight.Medium)

/**
 * A total the question asks for: [unknown] until the check, then [total], in the room the wider of the two takes all along,
 * so the number lands without moving the line it ends or the board under it. What isn't showing is never drawn.
 */
@Composable
fun AskedTotal(
    hidden: Boolean,
    total: @Composable () -> Unit,
    unknown: @Composable () -> Unit,
) {
    Box(contentAlignment = Alignment.CenterStart) {
        Box(if (hidden) Modifier.reservesRoom() else Modifier) { total() }
        Box(if (hidden) Modifier else Modifier.reservesRoom()) { unknown() }
    }
}

@Composable
fun ActivityCanvasLabel(
    text: String,
    modifier: Modifier = Modifier,
    textAlign: TextAlign? = null,
) {
    Text(
        text,
        modifier,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.labelMedium,
        textAlign = textAlign,
    )
}

/** Main's `ActivitySelectGrid`: tiles in equal columns, each row as tall as its tallest tile. */
@Composable
fun <T> ActivitySelectGrid(
    items: List<T>,
    label: String,
    modifier: Modifier = Modifier,
    columns: Int = 2,
    tile: @Composable RowScope.(T) -> Unit,
) {
    Column(modifier.semantics { contentDescription = label }, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        items.chunked(columns).forEach { row ->
            Row(Modifier.height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                row.forEach { tile(it) }
                repeat(columns - row.size) { Spacer(Modifier.weight(1f)) }
            }
        }
    }
}

/**
 * Main's `ActivitySelectGridItem`: a pick is ink, and checking marks it right or wrong with a
 * symbol as well as a color. A [Role.Checkbox] tile toggles, a [Role.RadioButton] one is picked,
 * and a [Role.Button] one acts at once. A [reserveMarker] tile starts its words at its edge and keeps the
 * verdict's room after them, so a check moves no word.
 */
@Composable
fun RowScope.ActivityTile(
    picked: Boolean,
    result: AnswerResult?,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    role: Role = Role.Checkbox,
    reserveMarker: Boolean = false,
    content: @Composable RowScope.() -> Unit,
) {
    val tone = answerTone(picked, result)
    // A tile has no mark of its own, so its pick also takes the text color's line.
    val border = if (picked && result == null) BorderStroke(1.dp, MaterialTheme.colorScheme.onSurface) else tone.border
    val shape = RoundedCornerShape(ZoonkRadius.option)
    val choice =
        when (role) {
            Role.Checkbox -> Modifier.toggleable(value = picked, enabled = enabled, role = role, onValueChange = { onClick() })
            Role.RadioButton -> Modifier.selectable(selected = picked, enabled = enabled, role = role, onClick = onClick)
            else -> Modifier.clickable(enabled = enabled, role = role, onClick = onClick)
        }

    Row(
        modifier =
            modifier
                .weight(1f)
                .fillMaxHeight()
                .heightIn(min = 48.dp)
                .clip(shape)
                .background(tone.container)
                .border(border, shape)
                .then(choice)
                .padding(horizontal = 12.dp, vertical = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp, if (reserveMarker) Alignment.Start else Alignment.CenterHorizontally),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        val mark = result?.takeIf { it == AnswerResult.Right || it == AnswerResult.Wrong }
        if (mark != null && !reserveMarker) ActivityResultMark(mark)
        CompositionLocalProvider(LocalContentColor provides tone.contentColor) {
            // Main balances a wrapped tile label, so no word is left alone on its last line.
            val style = MaterialTheme.typography.bodyMedium.copy(lineBreak = LineBreak.Heading)
            Row(if (reserveMarker) Modifier.weight(1f, fill = false) else Modifier, verticalAlignment = Alignment.CenterVertically) {
                ProvideTextStyle(if (picked || result == AnswerResult.Right) style.copy(fontWeight = FontWeight.Medium) else style) {
                    content()
                }
            }
        }
        if (reserveMarker) {
            if (mark != null) ActivityResultMark(mark) else Spacer(Modifier.size(16.dp))
        }
    }
}

/** A checked piece's ✓ or ✕, in its verdict's color. */
@Composable
fun ActivityResultMark(result: AnswerResult) {
    val right = result == AnswerResult.Right
    Icon(
        painter = painterResource(if (right) R.drawable.ic_check else R.drawable.ic_close),
        contentDescription = null,
        modifier = Modifier.size(16.dp),
        tint = if (right) MaterialTheme.colorScheme.tertiary else MaterialTheme.colorScheme.error,
    )
}

/** Main's takeaway line: what to remember, after its lightbulb. */
@Composable
fun ActivityTakeaway(
    text: String,
    modifier: Modifier = Modifier,
) {
    val style = MaterialTheme.typography.bodyMedium
    Row(modifier, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        LineMarker(style) {
            Icon(
                painterResource(R.drawable.ic_lightbulb),
                contentDescription = null,
                modifier = Modifier.size(16.dp),
                tint = MaterialTheme.zoonk.vizHighlight,
            )
        }
        RichText(text, style = style)
    }
}

/** Main's canvas is half-strength muted, so its controls' muted tracks still stand out on it. */
private const val CANVAS_ALPHA = 0.5f
