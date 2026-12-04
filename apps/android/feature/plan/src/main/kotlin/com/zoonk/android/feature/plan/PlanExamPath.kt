package com.zoonk.android.feature.plan

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkStatus
import com.zoonk.android.ui.components.StatusMark
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatProgressShare
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.PlanPhase
import kotlinx.datetime.toJavaLocalDate

/**
 * Main's `JourneyPath`, the exam's path sheet: the whole path as one rail, each phase with when it ends and how many
 * mocks it holds, the phase under way open on its lessons, its next mock and its Trickster, and the exam as the flag.
 * Every other phase opens what it holds.
 */
@Composable
internal fun ExamPath(
    page: PlanPageState,
    links: PlanLinks,
    modifier: Modifier = Modifier,
) {
    val phases = page.plan.phases
    val place = findPlacePhase(phases)
    val before = phases.filter { it.kind != PlanPhase.Kind.AFTER_EXAM }
    val afterExam = phases.filter { it.kind == PlanPhase.Kind.AFTER_EXAM }
    var details by rememberSaveable { mutableStateOf<Long?>(null) }

    Column(modifier.fillMaxWidth().bleed(LIST_ITEM_INSET)) {
        before.forEachIndexed { position, phase ->
            ExamPathPhase(page, phase, links, phaseRail(phase, place), RailEdge.Start.takeIf { position == 0 }) { details = phase.index }
        }
        FinishItem(
            page,
            links,
            alignChevron = true,
            rail = if (phases.all { it.state == PlanPhase.State.DONE }) RailState.Walked else RailState.Ahead,
            edge = RailEdge.End.takeIf { afterExam.isEmpty() },
        )
        afterExam.forEachIndexed { position, phase ->
            ExamPathPhase(page, phase, links, phaseRail(phase, place), RailEdge.End.takeIf { position == afterExam.lastIndex }) {
                details = phase.index
            }
        }
    }

    phases.firstOrNull { it.index == details }?.let { PhaseDetailsSheet(page, it, links, onDismiss = { details = null }) }
}

@Composable
private fun ExamPathPhase(
    page: PlanPageState,
    phase: PlanPhase,
    links: PlanLinks,
    rail: RailState,
    edge: RailEdge?,
    onOpen: () -> Unit,
) {
    val mocks = if (!page.isPaused && phase.state == PlanPhase.State.UPCOMING) phase.mocks.count.toInt() else 0

    if (phase.state != PlanPhase.State.CURRENT || page.isPaused) {
        PhaseRow(page.plan, phase, line = null, onClick = onOpen, paused = page.isPaused, rail = rail, edge = edge, mocks = mocks)
        return
    }

    var expanded by rememberSaveable(phase.index) { mutableStateOf(true) }
    Column {
        PhaseRow(
            page.plan,
            phase,
            line = null,
            onClick = { expanded = !expanded },
            expanded = expanded,
            rail = if (expanded) RailState.Walked else rail,
            edge = edge,
        )
        if (expanded) {
            val place = phase.eventPlace()

            fun railAt(row: PhaseEventPlace) = if (place == row) RailState.Place else RailState.Ahead
            if (phase.lessonsTotal > 0) LessonsRow(phase, isPlace = place == PhaseEventPlace.Lessons, onOpen)
            phase.mocks.nextDate?.let {
                MockRow(page, it.toJavaLocalDate(), links, phase.mocks.nextPlanItemId, rail = railAt(PhaseEventPlace.Mock))
            }
            phase.checkpoint?.let { CheckpointRow(page, phase, it, links, rail = railAt(PhaseEventPlace.Checkpoint)) }
        }
    }
}

/** How far into the phase's lessons, opening them; the place until they're done. */
@Composable
private fun LessonsRow(
    phase: PlanPhase,
    isPlace: Boolean,
    onOpen: () -> Unit,
) {
    val share = if (phase.lessonsTotal > 0) minOf(1.0, phase.lessonsDone.toDouble() / phase.lessonsTotal) else 0.0

    ListRow(
        headline = { Text(stringResource(R.string.plan_lessons)) },
        modifier = Modifier.rail(if (isPlace) RailState.Place else RailState.Walked),
        onClick = onOpen,
        highlighted = isPlace,
        leading = {
            if (isPlace) {
                StatusMark(MarkStatus.Next, contentDescription = stringResource(R.string.plan_up_next))
            } else {
                StatusMark(MarkStatus.Done, contentDescription = stringResource(R.string.plan_done))
            }
        },
        meta = {
            Text(
                formatProgressShare(share, currentLocale()),
                style = MaterialTheme.zoonkType.data,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        },
    )
}
