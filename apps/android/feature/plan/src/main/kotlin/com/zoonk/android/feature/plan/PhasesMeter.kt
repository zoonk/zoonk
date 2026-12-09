package com.zoonk.android.feature.plan

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.height
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.api.models.PlanPhase

/**
 * Main's `PhasesMeter`: a plan's phases as one meter, a part per phase as wide as its share of the plan's lessons,
 * filled as far as it's done; the current phase's done share is drawn lighter.
 */
@Composable
internal fun PhasesMeter(
    phases: List<PlanPhase>,
    modifier: Modifier = Modifier,
) {
    val track = MaterialTheme.colorScheme.surfaceContainerHighest
    val fill = MaterialTheme.colorScheme.tertiary
    val rtl = LocalLayoutDirection.current == LayoutDirection.Rtl

    Canvas(
        modifier
            .height(6.dp)
            .clearAndSetSemantics {},
    ) {
        val gap = minOf(2.dp.toPx(), size.width / (phases.size * 2))
        val available = size.width - (phases.size - 1) * gap
        val minimum = minOf(24.dp.toPx(), available / phases.size)
        val radius = CornerRadius(size.height / 2)
        val widths = weightedWidths(phases.map { (it.lessonShare ?: 0.0).toFloat() }, size.width, List(phases.size) { minimum }, gap)
        var start = 0f

        phases.forEachIndexed { index, phase ->
            val width = widths[index]
            val left = if (rtl) size.width - start - width else start
            val current = phase.state == PlanPhase.State.CURRENT
            drawRoundRect(track, Offset(left, 0f), Size(width, size.height), radius)
            val share = phase.doneShare()
            if (share > 0) {
                val done = (width * share).coerceAtLeast(size.height).coerceAtMost(width)
                drawRoundRect(
                    if (current) fill.copy(alpha = CURRENT_FILL_ALPHA) else fill,
                    Offset(if (rtl) left + width - done else left, 0f),
                    Size(done, size.height),
                    radius,
                )
            }
            start += width + gap
        }
    }
}

private const val CURRENT_FILL_ALPHA = 0.3f

/** Each part gets its minimum, then its share of what's left by weight, as main's flex rows do. */
internal fun weightedWidths(
    weights: List<Float>,
    total: Float,
    minimums: List<Float>,
    gap: Float,
): List<Float> {
    val shared = (total - minimums.sum() - (weights.size - 1).coerceAtLeast(0) * gap).coerceAtLeast(0f)
    val sum = weights.sum()
    return weights.mapIndexed { index, weight -> minimums[index] + if (sum > 0) shared * weight / sum else 0f }
}

@Composable
internal fun phaseStateWords(state: PlanPhase.State): String =
    when (state) {
        PlanPhase.State.CURRENT -> stringResource(R.string.plan_you_are_here_suffix)
        PlanPhase.State.DONE -> stringResource(R.string.plan_done_suffix)
        else -> ""
    }
