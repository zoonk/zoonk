package com.zoonk.android.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp

/**
 * Main's `AllowanceCells`: a cell for each use, the used ones in ink (never progress blue) and the ones left pale.
 * In a row ([screen] false) more than ten are a short meter instead, and one used up draws nothing: all ink reads as
 * full, and the row's "Back on …" says it. On a screen they are rows of ten across the column. Hidden from TalkBack:
 * the words beside them say the count.
 */
@Composable
fun AllowanceCells(
    left: Int,
    total: Int,
    modifier: Modifier = Modifier,
    screen: Boolean = false,
) {
    val used = (total - left).coerceIn(0, total)
    if (total <= 0 || (!screen && used == total)) return
    val ink = MaterialTheme.colorScheme.onSurface.copy(alpha = USED_ALPHA)
    val track = MaterialTheme.colorScheme.surfaceContainerHighest
    val hidden = modifier.clearAndSetSemantics {}

    if (screen) {
        val rows = (total + MOST_CELLS - 1) / MOST_CELLS
        Column(hidden.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            repeat(rows) { row ->
                val start = row * MOST_CELLS
                val count = minOf(MOST_CELLS, total - start)
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(CELL_GAP)) {
                    repeat(if (rows > 1) MOST_CELLS else count) { index ->
                        val shown = index < count
                        Box(
                            Modifier
                                .weight(1f)
                                .height(8.dp)
                                .alpha(if (shown) 1f else 0f)
                                .background(if (start + index < used) ink else track, CELL_SHAPE),
                        )
                    }
                }
            }
        }
        return
    }

    if (total > MOST_CELLS) {
        Meter(used.toFloat() / total, hidden.width(48.dp), color = ink)
        return
    }

    Row(hidden, horizontalArrangement = Arrangement.spacedBy(CELL_GAP)) {
        repeat(total) { index ->
            Box(Modifier.size(width = 14.dp, height = 6.dp).background(if (index < used) ink else track, CELL_SHAPE))
        }
    }
}

/**
 * Main's `AllowanceReadout`: what's left ("0 of 20 left") and when more comes back ("more on Dec 31") over the
 * cells, where a learner plans around them, each a [Readout] whose strong part is big.
 */
@Composable
fun AllowanceReadout(
    left: Int,
    total: Int,
    leftWords: ReadoutWords,
    modifier: Modifier = Modifier,
    back: ReadoutWords? = null,
) {
    Column(
        modifier.fillMaxWidth().semantics(mergeDescendants = true) {
            contentDescription = listOfNotNull(leftWords.text, back?.text).joinToString(", ")
        },
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        // When both don't fit on a line, as with large text, the day more come back takes the next line whole.
        FlowRow(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalArrangement = Arrangement.spacedBy(4.dp),
            itemVerticalAlignment = Alignment.Bottom,
        ) {
            Readout(leftWords.text, leftWords.strong, style = MaterialTheme.typography.headlineLarge)
            back?.let { Readout(it.text, it.strong, style = MaterialTheme.typography.headlineSmall) }
        }
        AllowanceCells(left, total, screen = true)
    }
}

private const val MOST_CELLS = 10
private const val USED_ALPHA = 0.6f
private val CELL_GAP = 2.dp
private val CELL_SHAPE = RoundedCornerShape(50)
