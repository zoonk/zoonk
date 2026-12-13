package com.zoonk.android.feature.plan

import com.zoonk.api.models.PathChapter
import com.zoonk.api.models.PathPhase
import com.zoonk.api.models.PathPhaseCheckpoint
import com.zoonk.api.models.Plan
import java.text.Normalizer
import kotlin.math.max
import kotlin.math.min

/** The phases the path walks through: one whose every subject the learner took out has nothing to walk. */
val Plan.walkedPhases: List<PathPhase>
    get() = phases.filter { it.lessonsTotal > 0 || it.checkpoint != null }

/** How much of a phase's lessons are studied or known. */
fun PathPhase.doneShare(): Float =
    when {
        state == PathPhase.State.DONE -> 1f
        lessonsTotal > 0 -> min(1f, lessonsDone.toFloat() / lessonsTotal)
        else -> 0f
    }

/** A phase's mark: its own progress, so one the learner started stays marked after the plan's place moves on. */
enum class PhaseProgress { NotStarted, Started, Finished }

/** Finished once done; started while it's the learner's place or once a lesson in it is done; not started otherwise. */
val PathPhase.progress: PhaseProgress
    get() =
        when {
            state == PathPhase.State.DONE -> PhaseProgress.Finished
            state == PathPhase.State.CURRENT || lessonsDone > 0 -> PhaseProgress.Started
            else -> PhaseProgress.NotStarted
        }

fun findOpenPhase(phases: List<PathPhase>): Long? =
    (
        phases.firstOrNull { phase -> phase.chapters.any { it.state == PathChapter.State.CURRENT } }
            ?: phases.firstOrNull { it.state == PathPhase.State.CURRENT }
    )?.index

/** A phase whose only chapter carries its name shows as that chapter. */
fun PathPhase.ownChapter(name: String): PathChapter? {
    val rows = chapters.filter { !it.writing || it.far }
    val only = rows.singleOrNull() ?: return null
    return only.takeIf { it.chapterId != null && sameName(it.title, name) }
}

/**
 * Old plans keep phase names their skill graph's checks now prevent, and Library chapters are named
 * after the graph, so a phase can share a chapter's name.
 */
fun PathPhase.isNamedLikeAChapter(name: String): Boolean = chapters.any { sameName(it.title, name) }

private fun sameName(
    first: String,
    second: String,
) = normalize(first) == normalize(second)

private fun normalize(text: String) =
    Normalizer
        .normalize(text, Normalizer.Form.NFD)
        .replace(COMBINING_MARKS, "")
        .lowercase()
        .replace(SPACES, " ")
        .trim()

private val COMBINING_MARKS = Regex("\\p{M}+")
private val SPACES = Regex("\\s+")

val PathChapter.isSkipped: Boolean get() = skills.isNotEmpty() || testedOut

/** Lessons on the way inside the next two weeks: said in a line under the phase, not as a row. */
val PathChapter.isWritingAhead: Boolean get() = writing && !far && skills.isEmpty()

fun chapterWindow(states: List<PathChapter.State>): IntRange {
    val current = states.indexOf(PathChapter.State.CURRENT)
    val focus = if (current == -1) states.indexOfFirst { it != PathChapter.State.DONE } else current
    val anchor = max(0, focus - 1)
    val start = max(0, min(anchor, states.size - SHOWN_CHAPTERS))
    return start until min(states.size, start + SHOWN_CHAPTERS)
}

private const val SHOWN_CHAPTERS = 4

private val Plan.phasesAhead: List<PathPhase>
    get() = phases.filter { it.state == PathPhase.State.CURRENT || it.state == PathPhase.State.UPCOMING }

val Plan.nextCheckpoint: PathPhaseCheckpoint?
    get() = phasesAhead.firstNotNullOfOrNull { phase -> phase.checkpoint?.takeIf { it.state == PathPhaseCheckpoint.State.UPCOMING } }

val Plan.nextChapter: PathChapter?
    get() = phases.flatMap { it.chapters }.firstOrNull { it.state == PathChapter.State.CURRENT }

/** Far topics aren't being written, so reading them again would change nothing. */
val Plan.isPhaseBeingWritten: Boolean
    get() =
        phases.any { phase ->
            phase.state == PathPhase.State.CURRENT && phase.chapters.any { it.writing && !it.far }
        }
