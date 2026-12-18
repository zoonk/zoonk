package com.zoonk.android.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.FlowRowScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.layout
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.scaffold.pageTitle

/**
 * Main's `PageHeader`: a page's title with what sits at its end (actions, a readout). It is the page's
 * title for TalkBack and the keyboard ([pageTitle]), and on a `PageScaffold` the bar names the page
 * only once it scrolls away. A readout's words share the title's baseline; actions
 * ([verticalAlignment] `CenterVertically`) sit centered on the title's line, not on its baseline.
 */
@Composable
fun PageTitleRow(
    title: String,
    modifier: Modifier = Modifier,
    verticalAlignment: Alignment.Vertical = Alignment.Bottom,
    trailing: @Composable RowScope.() -> Unit = {},
) {
    val style = MaterialTheme.typography.headlineMedium
    val readout = verticalAlignment == Alignment.Bottom
    val line = lineHeight(style)
    // Actions are laid out as tall as the title's line and centered on it, so the title stays where every page's is.
    val actions =
        Modifier.layout { measurable, constraints ->
            val placeable = measurable.measure(constraints)
            val height = line.roundToPx()
            layout(placeable.width, height) { placeable.placeRelative(0, (height - placeable.height) / 2) }
        }
    HeadingRow(
        title,
        style,
        modifier,
        if (readout) verticalAlignment else Alignment.Top,
        Modifier.pageTitle(),
        byBaseline = readout,
    ) {
        Row(
            if (readout) Modifier.alignByBaseline() else actions,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically,
            content = trailing,
        )
    }
}

/**
 * A heading with what sits at its end, which moves under it when both don't fit, so the heading
 * keeps its words whole (main's `flex-wrap`). [byBaseline] when what's at the end is words that share the
 * title's line (a readout); otherwise the title sits at [verticalAlignment] beside it, as a button's middle.
 */
@Composable
internal fun HeadingRow(
    title: String,
    style: TextStyle,
    modifier: Modifier,
    verticalAlignment: Alignment.Vertical,
    titleModifier: Modifier = Modifier.semantics { heading() },
    byBaseline: Boolean = false,
    trailing: @Composable FlowRowScope.() -> Unit,
) {
    FlowRow(
        modifier = modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalArrangement = Arrangement.spacedBy(4.dp),
        itemVerticalAlignment = verticalAlignment,
    ) {
        val line = if (byBaseline) Modifier.alignByBaseline() else Modifier.align(verticalAlignment)
        WholeWordsText(title, style, line.padding(end = 12.dp).then(titleModifier))
        trailing()
    }
}

/**
 * Main's `PageHeader` with its `PageSubtitle`: a page's title and the line under it, when it has one. [above] is a
 * detail hero's small line over the title, such as the goal a page belongs to.
 */
@Composable
fun PageHeader(
    title: String,
    supporting: String?,
    modifier: Modifier = Modifier,
    above: String? = null,
) = PageHeader(title, supporting?.let(::AnnotatedString), modifier, above)

/**
 * [PageHeader] whose line may hold a link, a [androidx.compose.ui.text.LinkAnnotation] in [supporting] (main's `PageSubtitle`
 * with a link in it): TalkBack reaches it and reads its words, and a tap runs it.
 */
@Composable
fun PageHeader(
    title: String,
    supporting: AnnotatedString?,
    modifier: Modifier = Modifier,
    above: String? = null,
) {
    Column(modifier, verticalArrangement = Arrangement.spacedBy(4.dp)) {
        if (above !=
            null
        ) {
            ReadingText(above, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
        }
        PageTitleRow(title)
        if (supporting != null) {
            ReadingText(supporting, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
        }
    }
}
