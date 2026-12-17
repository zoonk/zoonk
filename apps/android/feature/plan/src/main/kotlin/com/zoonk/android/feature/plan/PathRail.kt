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
import com.zoonk.api.models.PlanPathStage

/**
 * Main's `findPlaceStage`: the stage that holds the learner's place, the one they're in or the one with the next chapter
 * when that comes first, so a next chapter in a later stage never draws the stage still being worked through as done.
 */
internal fun findPlaceStage(stages: List<PlanPathStage>): Long? =
    listOfNotNull(
        stages.firstOrNull { stage -> stage.chapters.any { it.state == PathChapter.State.CURRENT } }?.number,
        stages.firstOrNull { it.state == PlanPathStage.State.CURRENT }?.number,
    ).minOrNull()

/** Main's `usePathStageRail`: where a stage sits against the learner's [place] ([findPlaceStage]). */
internal fun stageRail(
    stage: PlanPathStage,
    place: Long?,
): RailState =
    when {
        stage.state == PlanPathStage.State.DONE || (place != null && stage.number < place) -> RailState.Walked
        stage.number == place -> RailState.Place
        else -> RailState.Ahead
    }

/** Main's `getChapterRail`: inside the place's stage, a done chapter is walked and the next one is the place. */
internal fun chapterRail(
    stageRail: RailState?,
    state: PathChapter.State,
): RailState? =
    when {
        stageRail != RailState.Place -> stageRail
        state == PathChapter.State.DONE -> RailState.Walked
        state == PathChapter.State.CURRENT -> RailState.Place
        else -> RailState.Ahead
    }

/** A row under a stage's own rows (a fold, its end): walked behind the place, ahead from it. */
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
