package com.zoonk.android.feature.plan

import com.zoonk.api.models.PathChapter
import com.zoonk.api.models.Plan
import com.zoonk.api.models.PlanPathStage

val PathChapter.isSkipped: Boolean get() = skills.isNotEmpty() || (lessonsTotal > 0 && lessonsKnown == lessonsTotal)

/**
 * One row of the Plan's path: a run of two or more finished stages folded into one row, a stage of its own, or the far
 * stages folded behind their count.
 */
sealed interface PathStageRow<S> {
    data class Finished<S>(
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
 * Main's `foldFinishedStages`: each run of finished stages becomes one row where it sits; a lone finished stage, and every
 * other stage, keeps its own, since a fold around one stage would only repeat its name.
 */
fun <S> foldFinishedStages(
    stages: List<S>,
    done: (S) -> Boolean,
): List<PathStageRow<S>> =
    stages.fold(emptyList()) { rows, stage ->
        val last = rows.lastOrNull()
        when {
            done(stage) && last is PathStageRow.Finished -> {
                rows.dropLast(1) + PathStageRow.Finished(last.stages + stage)
            }

            done(stage) && last is PathStageRow.Stage && done(last.stage) -> {
                rows.dropLast(1) + PathStageRow.Finished(listOf(last.stage, stage))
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
    done: (S) -> Boolean,
): List<PathStageRow<S>> {
    val open = stages.indexOfFirst { !done(it) }
    val farStart =
        if (open == -1) {
            stages.size
        } else {
            stages.indices
                .filter { it > open && !done(stages[it]) }
                .getOrNull(NEAR_STAGES) ?: stages.size
        }
    val nearEnd = if (stages.size - farStart < SMALLEST_FAR_FOLD) stages.size else farStart
    val near = foldFinishedStages(stages.take(nearEnd), done)
    val far = stages.drop(nearEnd)
    return if (far.isEmpty()) near else near + PathStageRow.Far(far)
}

private const val NEAR_STAGES = 2
private const val SMALLEST_FAR_FOLD = 3

val PlanPathStage.isDone: Boolean get() = state == PlanPathStage.State.DONE

val Plan.nextChapter: PathChapter?
    get() = stages.flatMap { it.chapters }.firstOrNull { it.state == PathChapter.State.CURRENT }

/** Far topics aren't being written, so reading them again would change nothing. */
val Plan.isStageBeingWritten: Boolean
    get() =
        stages.any { stage ->
            stage.state == PlanPathStage.State.CURRENT && stage.chapters.any { it.writing && !it.far }
        }
