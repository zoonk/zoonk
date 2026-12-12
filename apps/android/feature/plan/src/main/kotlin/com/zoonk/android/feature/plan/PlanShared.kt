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
import com.zoonk.android.ui.format.formatTotalDuration
import com.zoonk.api.models.PathPhase
import com.zoonk.api.models.PlanLinkOutline
import com.zoonk.api.models.PlanLinkOutlinePhasesInner

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SharedPlanReadout(
    outline: PlanLinkOutline,
    modifier: Modifier = Modifier,
) {
    if (outline.estimatedMinutes == 0L) return

    val lessons = outline.lessons.toInt()
    val count = outline.phases.size

    Column(modifier, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        FlowRow(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalArrangement = Arrangement.spacedBy(4.dp),
            itemVerticalAlignment = Alignment.Bottom,
        ) {
            Readout(pluralStringResource(R.plurals.plan_lesson_count, lessons, lessons), style = MaterialTheme.typography.displayMedium)
            val duration = outline.estimatedMinutes?.let { formatTotalDuration(it, currentLocale()) }
            Readout(
                duration ?: pluralStringResource(R.plurals.planlink_phases, count, count),
                style = MaterialTheme.typography.headlineMedium,
            )
        }
        MeterParts(
            outline.phases.map { MeterPart(MeterPart.Fill.Track, weight = it.lessons.coerceAtLeast(1).toFloat()) },
            height = 8.dp,
        )
    }
}

/** Main's `SharedPlanPath`: a shared plan's phases on the rail, each one's milestone behind its chevron. Nobody has walked it yet. */
@Composable
fun SharedPlanPath(
    outline: PlanLinkOutline,
    modifier: Modifier = Modifier,
) {
    val phases = outline.phases
    val alignChevron = phases.any { it.milestone != null }

    Column(modifier) {
        phases.forEachIndexed { index, phase ->
            val edge =
                when (index) {
                    0 -> RailEdge.Start
                    phases.lastIndex -> RailEdge.End
                    else -> null
                }
            SharedPhaseRow(index, phase, edge, alignChevron, showLessonCounts = outline.estimatedMinutes == null)
        }
    }
}

@Composable
private fun SharedPhaseRow(
    index: Int,
    phase: PlanLinkOutlinePhasesInner,
    edge: RailEdge?,
    alignChevron: Boolean,
    showLessonCounts: Boolean,
) {
    val lessons = phase.lessons.toInt()
    val name = phase.name.ifEmpty { phaseKindName(PathPhase.Kind.LEARN, index + 1) }
    val milestone = phase.milestone
    var open by rememberSaveable { mutableStateOf(false) }

    ListRow(
        modifier = Modifier.rail(RailState.Ahead, edge, gap = railNode() / 2),
        chevronSpace = alignChevron,
        headline = { Text(name, fontWeight = FontWeight.SemiBold) },
        onClick = milestone?.let { { open = !open } },
        expanded = if (milestone != null) open else null,
        leading = { PhaseNode(PhaseProgress.NotStarted) },
        meta = if (showLessonCounts) ({ Text(pluralStringResource(R.plurals.plan_lesson_count, lessons, lessons)) }) else null,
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
