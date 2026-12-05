package com.zoonk.android.feature.stats

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.Belt
import com.zoonk.android.ui.components.BeltMark
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonk

/**
 * Main's `BeltRack`: every belt in order in equal columns, those earned knotted and the rest folded,
 * the current one on the selected tint and named under it (every belt named where all the names fit).
 */
@Composable
internal fun BeltRack(current: Belt) {
    val earned = stringResource(R.string.stats_belt_earned)
    val coming = stringResource(R.string.stats_belt_coming)
    val now = stringResource(R.string.stats_belt_current)
    val tint = MaterialTheme.zoonk.selectedTint

    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Row(Modifier.fillMaxWidth()) {
            Belt.entries.forEach { entry ->
                val name = stringResource(entry.label)
                val tied = entry <= current

                Box(
                    Modifier.weight(1f).clearAndSetSemantics {
                        contentDescription = name
                        stateDescription =
                            when {
                                entry == current -> now
                                tied -> earned
                                else -> coming
                            }
                    },
                    contentAlignment = Alignment.Center,
                ) {
                    Box(
                        Modifier
                            .size(RACK_WIDTH, RACK_HEIGHT)
                            .then(if (entry == current) Modifier.background(tint, RoundedCornerShape(ZoonkRadius.sm)) else Modifier),
                        contentAlignment = Alignment.Center,
                    ) {
                        BeltMark(entry, Modifier.fillMaxWidth(RACK_FILL), tied = tied)
                    }
                }
            }
        }

        BeltNames(current)
    }
}

/** Each belt's one-word name under its column, never cut: a long one spills past its column, as main's does. */
@Composable
private fun BeltNames(current: Belt) {
    val ink = MaterialTheme.colorScheme.onSurface

    Layout(
        content = {
            Belt.entries.forEach { entry ->
                Text(
                    stringResource(entry.shortLabel),
                    color =
                        when {
                            entry == current -> ink
                            entry < current -> MaterialTheme.colorScheme.onSurfaceVariant
                            else -> MaterialTheme.zoonk.faint
                        },
                    style = MaterialTheme.typography.labelSmall,
                    fontWeight = if (entry == current) FontWeight.Medium else null,
                    maxLines = 1,
                    softWrap = false,
                )
            }
        },
        modifier = Modifier.fillMaxWidth().clearAndSetSemantics {},
    ) { measurables, constraints ->
        val names = measurables.map { it.measure(Constraints()) }
        val spots = beltNameSpots(constraints.maxWidth, names.map { it.width }, current.ordinal, NAME_GAP.roundToPx())
        layout(constraints.maxWidth, spots.maxOfOrNull { (index, _) -> names[index].height } ?: 0) {
            spots.forEach { (index, x) -> names[index].placeRelative(x, 0) }
        }
    }
}

/** A belt's one-word name under it in the rack, as main's: "Yellow". */
internal val Belt.shortLabel: Int
    get() =
        when (this) {
            Belt.White -> R.string.stats_belt_white
            Belt.Yellow -> R.string.stats_belt_yellow
            Belt.Orange -> R.string.stats_belt_orange
            Belt.Green -> R.string.stats_belt_green
            Belt.Blue -> R.string.stats_belt_blue
            Belt.Purple -> R.string.stats_belt_purple
            Belt.Brown -> R.string.stats_belt_brown
            Belt.Red -> R.string.stats_belt_red
            Belt.Gray -> R.string.stats_belt_gray
            Belt.Black -> R.string.stats_belt_black
        }

private const val RACK_FILL = 0.8f
private val RACK_WIDTH = 32.dp
private val RACK_HEIGHT = 26.dp

/** The least room between two belts' names before only the current belt keeps its name. */
private val NAME_GAP = 8.dp
