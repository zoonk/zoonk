package com.zoonk.schools.enter

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

private val GAP = 10.dp

/** What a small finger taps, in a fill quiet enough for a whole screen of them. */
internal val tileColor: Color
    @Composable get() = MaterialTheme.colorScheme.surfaceContainerHigh.copy(alpha = 0.6f)

/** Square tiles the width of the page, as many in a row as [columns] says for it. */
@Composable
internal fun <T> TapTiles(
    items: List<T>,
    columns: (width: Dp) -> Int,
    corner: Dp?,
    label: @Composable (T) -> String,
    enabled: Boolean,
    onTap: (T, label: String) -> Unit,
    content: @Composable BoxScope.(T) -> Unit,
) {
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val inRow = columns(maxWidth)
        Column(verticalArrangement = Arrangement.spacedBy(GAP)) {
            items.chunked(inRow).forEach { row ->
                Row(horizontalArrangement = Arrangement.spacedBy(GAP)) {
                    row.forEach { item ->
                        val said = label(item)
                        Box(
                            Modifier
                                .weight(1f)
                                .aspectRatio(1f)
                                .clip(if (corner == null) CircleShape else RoundedCornerShape(corner))
                                .background(tileColor)
                                .clickable(enabled = enabled, role = Role.Button) { onTap(item, said) }
                                .semantics(mergeDescendants = true) { contentDescription = said },
                            contentAlignment = Alignment.Center,
                        ) { content(item) }
                    }
                    repeat(inRow - row.size) { Spacer(Modifier.weight(1f)) }
                }
            }
        }
    }
}

/** How many tiles of at least [size] fit in a row. */
internal fun tilesOf(size: Dp): (Dp) -> Int = { width -> ((width + GAP) / (size + GAP)).toInt().coerceAtLeast(1) }
