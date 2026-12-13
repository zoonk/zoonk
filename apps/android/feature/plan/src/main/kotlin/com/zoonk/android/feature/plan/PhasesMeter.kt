package com.zoonk.android.feature.plan

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.MeterPart
import com.zoonk.android.ui.components.MeterParts
import com.zoonk.api.models.PathPhase

/** Main's `PhasesMeter`: a plan's phases as one meter, a part per phase as wide as its share of the plan's lessons, filled as far as it's done. */
@Composable
internal fun PhasesMeter(
    phases: List<PathPhase>,
    modifier: Modifier = Modifier,
) {
    MeterParts(
        parts = phases.map { MeterPart(MeterPart.Fill.Phase(it.doneShare()), weight = it.lessonShare.toFloat()) },
        modifier = modifier,
        minimumWidth = 24.dp,
    )
}

/** What TalkBack hears after a phase's name: the learner's place, or its mark ([progress]). */
@Composable
internal fun phaseStateWords(phase: PathPhase): String =
    when {
        phase.state == PathPhase.State.CURRENT -> stringResource(R.string.plan_you_are_here_suffix)
        phase.progress == PhaseProgress.Finished -> stringResource(R.string.plan_done_suffix)
        phase.progress == PhaseProgress.Started -> stringResource(R.string.plan_in_progress_suffix)
        else -> ""
    }
