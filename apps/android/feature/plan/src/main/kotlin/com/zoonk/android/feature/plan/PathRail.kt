package com.zoonk.android.feature.plan

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.components.rowMarkSize
import com.zoonk.api.models.PathChapter
import com.zoonk.api.models.PathPhase

/**
 * Main's `findPlacePhase`: the phase that holds the learner's place, the one they're in or the one with the next chapter
 * when that comes first, so a next chapter in a later phase never draws the phase still being worked through as done.
 */
internal fun findPlacePhase(phases: List<PathPhase>): Long? =
    listOfNotNull(
        phases.firstOrNull { phase -> phase.chapters.any { it.state == PathChapter.State.CURRENT } }?.index,
        phases.firstOrNull { it.state == PathPhase.State.CURRENT }?.index,
    ).minOrNull()

/** Main's `usePhaseRail`: where a phase sits against the learner's [place] ([findPlacePhase]). */
internal fun phaseRail(
    phase: PathPhase,
    place: Long?,
): RailState =
    when {
        phase.state == PathPhase.State.DONE || (place != null && phase.index < place) -> RailState.Walked
        phase.index == place -> RailState.Place
        else -> RailState.Ahead
    }

/** Main's `getChapterRail`: inside the place's phase, a done chapter is walked and the next one is the place. */
internal fun chapterRail(
    phaseRail: RailState?,
    state: PathChapter.State,
): RailState? =
    when {
        phaseRail != RailState.Place -> phaseRail
        state == PathChapter.State.DONE -> RailState.Walked
        state == PathChapter.State.CURRENT -> RailState.Place
        else -> RailState.Ahead
    }

/** A row under a phase's own rows (a fold, the challenge): walked behind the place, ahead from it. */
internal fun RailState?.under(): RailState? = if (this == RailState.Walked) RailState.Walked else this?.let { RailState.Ahead }

@Composable
internal fun ChapterNode() {
    val color = MaterialTheme.colorScheme.surfaceContainerHighest
    Box(Modifier.size(rowMarkSize()), contentAlignment = Alignment.Center) {
        Canvas(Modifier.size(CHAPTER_NODE * glyphScale())) { drawCircle(color) }
    }
}

@Composable
internal fun chapterNodeGap(): Dp = CHAPTER_NODE * glyphScale() / 2 + 2.dp

private val CHAPTER_NODE = 6.dp
