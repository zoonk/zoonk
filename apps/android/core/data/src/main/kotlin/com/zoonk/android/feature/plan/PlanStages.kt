package com.zoonk.android.feature.plan

import com.zoonk.api.models.PathChapter
import com.zoonk.api.models.Plan
import com.zoonk.api.models.PlanPathStage

val PathChapter.isSkipped: Boolean get() = skills.isNotEmpty() || (lessonsTotal > 0 && lessonsKnown == lessonsTotal)

/** How a stage is over: studied, or known before it was studied. Main's `getStageOver`. */
enum class StageOver { Done, Known }

/**
 * One row of the Plan's path: a run of two or more stages over the same way folded into one row, a stage of its own, or
 * the far stages folded behind their count.
 */
sealed interface PathStageRow<S> {
    data class Finished<S>(
        val over: StageOver,
        val stages: List<S>,
    ) : PathStageRow<S>

    data class Stage<S>(
        val stage: S,
    ) : PathStageRow<S>

    data class Far<S>(
        val stages: List<S>,
    ) : PathStageRow<S>
}

/**
 * Main's `foldFinishedStages`: each run of stages over the same way becomes one row where it sits; a lone one, and every
 * other stage, keeps its own, since a fold around one stage would only repeat its name.
 */
fun <S> foldFinishedStages(
    stages: List<S>,
    over: (S) -> StageOver?,
): List<PathStageRow<S>> =
    stages.fold(emptyList()) { rows, stage ->
        val last = rows.lastOrNull()
        val stageOver = over(stage)
        when {
            stageOver != null && last is PathStageRow.Finished && last.over == stageOver -> {
                rows.dropLast(1) + PathStageRow.Finished(stageOver, last.stages + stage)
            }

            stageOver != null && last is PathStageRow.Stage && over(last.stage) == stageOver -> {
                rows.dropLast(1) + PathStageRow.Finished(stageOver, listOf(last.stage, stage))
            }

            else -> {
                rows + PathStageRow.Stage(stage)
            }
        }
    }

/**
 * Main's `listPathStageRows`: finished stages folded where they sit, the stage that holds the learner's place, the next two,
 * then the rest behind one row, since a long plan has more than a hundred stages. Folding fewer than three saves no room.
 */
fun <S> listPathStageRows(
    stages: List<S>,
    over: (S) -> StageOver?,
): List<PathStageRow<S>> {
    val open = stages.indexOfFirst { over(it) == null }
    val farStart =
        if (open == -1) {
            stages.size
        } else {
            stages.indices
                .filter { it > open && over(stages[it]) == null }
                .getOrNull(NEAR_STAGES) ?: stages.size
        }
    val nearEnd = if (stages.size - farStart < SMALLEST_FAR_FOLD) stages.size else farStart
    val near = foldFinishedStages(stages.take(nearEnd), over)
    val far = stages.drop(nearEnd)
    return if (far.isEmpty()) near else near + PathStageRow.Far(far)
}

private const val NEAR_STAGES = 2
private const val SMALLEST_FAR_FOLD = 3

val PlanPathStage.over: StageOver?
    get() =
        when {
            state != PlanPathStage.State.DONE -> null
            lessonsKnown == lessonsTotal -> StageOver.Known
            else -> StageOver.Done
        }

val Plan.nextChapter: PathChapter?
    get() = stages.flatMap { it.chapters }.firstOrNull { it.state == PathChapter.State.CURRENT }

/** Far topics aren't being written, so reading them again would change nothing. */
val Plan.isStageBeingWritten: Boolean
    get() =
        stages.any { stage ->
            stage.state == PlanPathStage.State.CURRENT && stage.chapters.any { it.writing && !it.far }
        }
