package com.zoonk.android.feature.plan

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.zoonk.android.R
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MeterPart
import com.zoonk.android.ui.components.MeterParts
import com.zoonk.android.ui.components.Readout
import com.zoonk.android.ui.components.listRowWordsStart
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.api.models.PlanLinkOutline
import com.zoonk.api.models.PlanLinkOutlinePhasesInner
import com.zoonk.api.models.PlanPhase
import kotlin.math.roundToInt

/** How long a shared plan is and its phases, drawn: the figures over a meter with a part per phase, sized by its time. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SharedPlanReadout(
    outline: PlanLinkOutline,
    modifier: Modifier = Modifier,
) {
    val locale = currentLocale()
    val minutes = approximateMinutes(outline.hours).coerceAtLeast(1)
    val count = outline.phases.size

    Column(modifier, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        FlowRow(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalArrangement = Arrangement.spacedBy(4.dp),
            itemVerticalAlignment = Alignment.Bottom,
        ) {
            Readout(
                if (minutes < MINUTES_PER_HOUR) {
                    stringResource(R.string.planlink_minutes_of_study, formatNumber(minutes.toDouble(), locale))
                } else {
                    stringResource(R.string.planlink_hours_of_study, formatNumber((minutes / MINUTES_PER_HOUR).toDouble(), locale))
                },
                style = MaterialTheme.typography.displayMedium,
            )
            Readout(pluralStringResource(R.plurals.planlink_phases, count, count), style = MaterialTheme.typography.headlineMedium)
        }
        MeterParts(
            outline.phases.map { MeterPart(MeterPart.Fill.Track, weight = it.hours.coerceAtLeast(1.0).toFloat()) },
            height = 8.dp,
        )
    }
}

/** Main's `SharedPlanPath`: a shared plan's phases on the rail, each one's milestone behind its chevron. Nobody has walked it yet. */
@Composable
fun SharedPlanPath(
    phases: List<PlanLinkOutlinePhasesInner>,
    modifier: Modifier = Modifier,
) {
    val alignChevron = phases.any { it.milestone != null }

    Column(modifier) {
        phases.forEachIndexed { index, phase ->
            val edge =
                when (index) {
                    0 -> RailEdge.Start
                    phases.lastIndex -> RailEdge.End
                    else -> null
                }
            SharedPhaseRow(index, phase, edge, alignChevron)
        }
    }
}

@Composable
private fun SharedPhaseRow(
    index: Int,
    phase: PlanLinkOutlinePhasesInner,
    edge: RailEdge?,
    alignChevron: Boolean,
) {
    val locale = currentLocale()
    val name = phase.name.ifEmpty { phaseKindName(PlanPhase.Kind.LEARN, index + 1) }
    val milestone = phase.milestone
    var open by rememberSaveable { mutableStateOf(false) }

    ListRow(
        modifier = Modifier.rail(RailState.Ahead, edge, gap = railNode() / 2),
        chevronSpace = alignChevron,
        headline = { Text(name, fontWeight = FontWeight.SemiBold) },
        onClick = milestone?.let { { open = !open } },
        expanded = if (milestone != null) open else null,
        leading = { PhaseNode(PlanPhase.State.UPCOMING) },
        meta = { Text(formatMinutes(approximateMinutes(phase.hours).coerceAtLeast(1), locale)) },
        // Main's PathRowBody gives its titles 9rem. Scale the base size before multiplying because Android scales text nonlinearly.
        headlineBasis = with(LocalDensity.current) { 16.sp.toDp() * 9 },
    )
    if (open && milestone != null) {
        Text(
            milestone,
            Modifier
                .fillMaxWidth()
                .railLine(if (edge == RailEdge.End) null else RailState.Ahead)
                .padding(start = listRowWordsStart(), end = LIST_ITEM_INSET, top = 6.dp, bottom = 6.dp),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyMedium,
        )
    }
}

/** Under an hour in minutes, from an hour in whole hours, as main rounds a plan's size. */
private fun approximateMinutes(hours: Double): Int {
    val minutes = (hours * MINUTES_PER_HOUR).roundToInt()
    return if (minutes < MINUTES_PER_HOUR) minutes else hours.roundToInt() * MINUTES_PER_HOUR
}

private const val MINUTES_PER_HOUR = 60
