package com.zoonk.android.feature.plan

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.components.markSize
import com.zoonk.api.models.PlanPhase
import com.zoonk.api.models.PlanPhaseChaptersInner
import com.zoonk.api.models.PlanPhaseCheckpoint

/**
 * Where a row sits against the learner's place on the path: [Walked] is behind it (the line blue above and below),
 * [Place] is the place itself (blue above, gray below), [Ahead] is still to come.
 */
internal enum class RailState { Ahead, Place, Walked }

internal enum class RailEdge { Start, End }

/**
 * Main's `findPlacePhase`: the phase that holds the learner's place, the one they're in or the one with the next chapter
 * when that comes first, so a next chapter in a later phase never draws the phase still being worked through as done.
 */
internal fun findPlacePhase(phases: List<PlanPhase>): Long? =
    listOfNotNull(
        phases.firstOrNull { phase -> phase.chapters.any { it.state == PlanPhaseChaptersInner.State.CURRENT } }?.index,
        phases.firstOrNull { it.state == PlanPhase.State.CURRENT }?.index,
    ).minOrNull()

internal enum class PhaseEventPlace { Lessons, Mock, Checkpoint }

/**
 * Main's `orderPhaseEvents`: the phase's next mock and its Trickster in the order the learner meets them, a won Trickster
 * first, then by day, the mock first on the same day.
 */
internal fun PlanPhase.orderedEvents(): List<PhaseEventPlace> {
    val mockDay = mocks.nextDate
    val trickster = checkpoint ?: return listOfNotNull(mockDay?.let { PhaseEventPlace.Mock })
    if (mockDay == null) return listOf(PhaseEventPlace.Checkpoint)
    val tricksterDay = trickster.date
    val tricksterFirst =
        trickster.state == PlanPhaseCheckpoint.State.DONE || (tricksterDay != null && tricksterDay < mockDay)
    return if (tricksterFirst) {
        listOf(PhaseEventPlace.Checkpoint, PhaseEventPlace.Mock)
    } else {
        listOf(PhaseEventPlace.Mock, PhaseEventPlace.Checkpoint)
    }
}

/**
 * Main's `findPhaseEventPlace`: the row inside the phase under way that holds the learner's place, its lessons until
 * they're done, then the first of its next mock and its Trickster still ahead; none once all of them are behind the
 * learner.
 */
internal fun PlanPhase.eventPlace(): PhaseEventPlace? {
    if (lessonsDone < lessonsTotal) return PhaseEventPlace.Lessons
    return orderedEvents().firstOrNull { it == PhaseEventPlace.Mock || checkpoint?.state == PlanPhaseCheckpoint.State.UPCOMING }
}

/** Main's `usePhaseRail`: where a phase sits against the learner's [place] ([findPlacePhase]). */
internal fun phaseRail(
    phase: PlanPhase,
    place: Long?,
): RailState =
    when {
        phase.state == PlanPhase.State.DONE || (place != null && phase.index < place) -> RailState.Walked
        phase.index == place -> RailState.Place
        else -> RailState.Ahead
    }

/** Main's `getChapterRail`: inside the place's phase, a done chapter is walked and the next one is the place. */
internal fun chapterRail(
    phaseRail: RailState?,
    state: PlanPhaseChaptersInner.State,
): RailState? =
    when {
        phaseRail != RailState.Place -> phaseRail
        state == PlanPhaseChaptersInner.State.DONE -> RailState.Walked
        state == PlanPhaseChaptersInner.State.CURRENT -> RailState.Place
        else -> RailState.Ahead
    }

/** A row under a phase's own rows (a fold, the challenge): walked behind the place, ahead from it. */
internal fun RailState?.under(): RailState? = if (this == RailState.Walked) RailState.Walked else this?.let { RailState.Ahead }

/**
 * Main's rail: the path drawn as one line through every row's mark, blue as far as the learner has come. A row draws its
 * own half above and half below its mark, stopping [gap] from the mark's center, so a row that opens or folds keeps
 * the line whole; the first row has no half above and the last none below ([edge]).
 */
@Composable
internal fun Modifier.rail(
    state: RailState?,
    edge: RailEdge? = null,
    gap: Dp = markSize() / 2,
): Modifier {
    if (state == null) return this
    val walked = MaterialTheme.colorScheme.tertiary
    val ahead = MaterialTheme.colorScheme.surfaceContainerHighest
    val center = LIST_ITEM_INSET + markSize() / 2
    return drawWithContent {
        drawContent()
        val x = if (layoutDirection == LayoutDirection.Rtl) size.width - center.toPx() else center.toPx()
        val middle = size.height / 2
        val width = RAIL_WIDTH.toPx()
        if (edge != RailEdge.Start) {
            drawLine(if (state == RailState.Ahead) ahead else walked, Offset(x, 0f), Offset(x, middle - gap.toPx()), width)
        }
        if (edge != RailEdge.End) {
            drawLine(if (state == RailState.Walked) walked else ahead, Offset(x, middle + gap.toPx()), Offset(x, size.height), width)
        }
    }
}

/** The line beside a row that isn't a path row, such as a fold's names, so the path doesn't break there. */
@Composable
internal fun Modifier.railLine(state: RailState?): Modifier {
    if (state == null) return this
    val color = if (state == RailState.Walked) MaterialTheme.colorScheme.tertiary else MaterialTheme.colorScheme.surfaceContainerHighest
    val center = LIST_ITEM_INSET + markSize() / 2
    return drawWithContent {
        drawContent()
        val x = if (layoutDirection == LayoutDirection.Rtl) size.width - center.toPx() else center.toPx()
        drawLine(color, Offset(x, 0f), Offset(x, size.height), RAIL_WIDTH.toPx())
    }
}

@Composable
internal fun railNode(): Dp = NODE * glyphScale()

/** Main's `PhaseNode`: a blue check once done, a blue ring while the learner is in it, a gray ring after. */
@Composable
internal fun PhaseNode(state: PlanPhase.State) {
    val node = railNode()
    val walked = MaterialTheme.colorScheme.tertiary
    val ahead = MaterialTheme.colorScheme.surfaceContainerHighest
    val ground = MaterialTheme.colorScheme.background

    Box(Modifier.size(markSize()), contentAlignment = Alignment.Center) {
        when (state) {
            PlanPhase.State.LEFT_OUT -> {
                Icon(
                    painterResource(R.drawable.ic_fast_forward_filled),
                    contentDescription = null,
                    modifier = Modifier.size(node * NODE_GLYPH),
                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }

            PlanPhase.State.DONE -> {
                Canvas(Modifier.size(node)) { drawCircle(walked) }
                Icon(
                    painterResource(R.drawable.ic_check),
                    contentDescription = null,
                    modifier = Modifier.size(node * NODE_GLYPH),
                    tint = ground,
                )
            }

            else -> {
                val ring = if (state == PlanPhase.State.CURRENT) walked else ahead
                Canvas(Modifier.size(node * RING_SHARE)) {
                    val stroke = RING_STROKE.toPx() * (size.minDimension / (NODE * RING_SHARE).toPx())
                    drawCircle(ground)
                    drawCircle(ring, radius = (size.minDimension - stroke) / 2, style = Stroke(stroke))
                }
            }
        }
    }
}

@Composable
internal fun ChapterNode() {
    val color = MaterialTheme.colorScheme.surfaceContainerHighest
    Box(Modifier.size(markSize()), contentAlignment = Alignment.Center) {
        Canvas(Modifier.size(CHAPTER_NODE * glyphScale())) { drawCircle(color) }
    }
}

@Composable
internal fun chapterNodeGap(): Dp = CHAPTER_NODE * glyphScale() / 2 + 2.dp

private val NODE = 16.dp
private const val RING_SHARE = 14f / 16f
private val RING_STROKE = 2.5.dp
private const val NODE_GLYPH = 0.75f
private val CHAPTER_NODE = 6.dp
private val RAIL_WIDTH = 2.dp
