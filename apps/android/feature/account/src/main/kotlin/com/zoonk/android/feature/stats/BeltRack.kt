package com.zoonk.android.feature.stats

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.Belt
import com.zoonk.android.ui.components.BeltMark
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonk

/**
 * Main's `BeltRack`: every belt in order in equal columns, those earned knotted and the rest folded,
 * the current one on the selected tint. Labels stay with their belts when the row wraps.
 */
@Composable
internal fun BeltRack(current: Belt) {
    val earned = stringResource(R.string.stats_belt_earned)
    val coming = stringResource(R.string.stats_belt_coming)
    val now = stringResource(R.string.stats_belt_current)
    val tint = MaterialTheme.zoonk.selectedTint

    val style = MaterialTheme.typography.labelSmall
    val measurer = rememberTextMeasurer()
    val names = Belt.entries.map { stringResource(it.shortLabel) }
    val widest = names.maxOf { measurer.measure(it, style.copy(fontWeight = FontWeight.Medium)).size.width }

    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val columns =
            with(LocalDensity.current) {
                beltColumns(constraints.maxWidth, maxOf(RACK_WIDTH.roundToPx(), widest), NAME_GAP.roundToPx(), Belt.entries.size)
            }
        Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
            Belt.entries.chunked(columns).forEach { row ->
                Row(Modifier.fillMaxWidth()) {
                    row.forEach { entry ->
                        val name = stringResource(entry.label)
                        val tied = entry <= current
                        val selected =
                            if (entry == current) Modifier.background(tint, RoundedCornerShape(ZoonkRadius.sm)) else Modifier

                        Column(
                            Modifier.weight(1f).clearAndSetSemantics {
                                contentDescription = name
                                stateDescription =
                                    when {
                                        entry == current -> now
                                        tied -> earned
                                        else -> coming
                                    }
                            },
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            Box(
                                Modifier
                                    .size(RACK_WIDTH, RACK_HEIGHT)
                                    .then(selected),
                                contentAlignment = Alignment.Center,
                            ) {
                                BeltMark(entry, Modifier.fillMaxWidth(RACK_FILL), tied = tied)
                            }
                            Text(
                                names[entry.ordinal],
                                color =
                                    when {
                                        entry == current -> MaterialTheme.colorScheme.onSurface
                                        tied -> MaterialTheme.colorScheme.onSurfaceVariant
                                        else -> MaterialTheme.zoonk.faint
                                    },
                                style = style,
                                fontWeight = if (entry == current) FontWeight.Medium else null,
                            )
                        }
                    }
                    if (row.size < columns) Spacer(Modifier.weight((columns - row.size).toFloat()))
                }
            }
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

private val NAME_GAP = 8.dp
