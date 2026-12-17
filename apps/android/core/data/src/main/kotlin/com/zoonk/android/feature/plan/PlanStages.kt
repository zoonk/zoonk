package com.zoonk.android.feature.plan

import com.zoonk.api.models.PathChapter
import com.zoonk.api.models.Plan
import com.zoonk.api.models.PlanPathStage
import kotlin.math.max
import kotlin.math.min

/** A stage's mark: its own progress, so one the learner started stays marked after the plan's place moves on. */
enum class PlanStageProgress { NotStarted, Started, Finished }

/** Finished once done; started while it's the learner's place or once a lesson in it is done; not started otherwise. */
val PlanPathStage.progress: PlanStageProgress
    get() =
        when {
            state == PlanPathStage.State.DONE -> PlanStageProgress.Finished
            state == PlanPathStage.State.CURRENT || lessonsDone > 0 -> PlanStageProgress.Started
            else -> PlanStageProgress.NotStarted
        }

val PathChapter.isSkipped: Boolean get() = skills.isNotEmpty() || (lessonsTotal > 0 && lessonsKnown == lessonsTotal)

fun chapterWindow(states: List<PathChapter.State>): IntRange {
    val current = states.indexOf(PathChapter.State.CURRENT)
    val focus = if (current == -1) states.indexOfFirst { it != PathChapter.State.DONE } else current
    val anchor = max(0, focus - 1)
    val start = max(0, min(anchor, states.size - SHOWN_CHAPTERS))
    return start until min(states.size, start + SHOWN_CHAPTERS)
}

private const val SHOWN_CHAPTERS = 4

val Plan.nextChapter: PathChapter?
    get() = stages.flatMap { it.chapters }.firstOrNull { it.state == PathChapter.State.CURRENT }

/** Far topics aren't being written, so reading them again would change nothing. */
val Plan.isStageBeingWritten: Boolean
    get() =
        stages.any { stage ->
            stage.state == PlanPathStage.State.CURRENT && stage.chapters.any { it.writing && !it.far }
        }
