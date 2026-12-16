package com.zoonk.android.feature.session

import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import com.zoonk.android.R
import com.zoonk.android.ui.components.MeterPart
import com.zoonk.android.ui.components.MeterParts
import com.zoonk.android.ui.components.studyTrackColor
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber

/**
 * One equal part per stop of the set: filled once done or known, a ring that fills as the next one is answered, the track for
 * the rest. A skipped stop has no part, so skipping never leaves a gap, and a set of one stop has no meter.
 */
@Composable
fun SetMeter(
    set: GoalSetView,
    nextKey: String?,
    modifier: Modifier = Modifier,
) {
    val stops = set.stops.filter { it.status != StopStatus.Skipped }
    if (stops.size < 2) return

    val ahead = studyTrackColor()
    val done = MaterialTheme.colorScheme.tertiary
    // The set's own place: while the day's Review comes next, the stop that follows it.
    val open = stops.filter { it.isOpen }
    val lesson = open.firstOrNull { it.kind == StopKind.Lesson && it.hold == null }
    val place = (stops.firstOrNull { it.key == nextKey } ?: lesson ?: open.firstOrNull())?.key
    MeterParts(
        stops.map { stop ->
            MeterPart(
                when {
                    stop.isOver -> MeterPart.Fill.Solid(done)
                    stop.key == place -> MeterPart.Fill.Place(stop.answeredShare)
                    else -> MeterPart.Fill.Solid(ahead)
                },
            )
        },
        modifier,
        contentDescription = setProgressWords(stops.map { it.status }),
    )
}

@Composable
fun setProgressWords(stops: List<StopStatus>): String {
    val counted = stops.filter { it != StopStatus.Skipped }
    val done = counted.count { it == StopStatus.Done || it == StopStatus.Known }
    val locale = currentLocale()
    return pluralStringResource(
        R.plurals.session_day_done_caption,
        done,
        formatNumber(done.toDouble(), locale),
        formatNumber(counted.size.toDouble(), locale),
    )
}

private val SetStop.isOpen: Boolean get() = status == StopStatus.Active || status == StopStatus.Todo
