package com.zoonk.android.feature.plan

import com.zoonk.api.models.Plan
import com.zoonk.api.models.PlanPhase
import com.zoonk.api.models.PlanPhaseChaptersInner
import com.zoonk.api.models.PlanPhaseCheckpoint
import java.text.Normalizer
import kotlin.math.max
import kotlin.math.min

/** The phases the path walks through: one whose every subject the learner took out has nothing to walk. */
val Plan.walkedPhases: List<PlanPhase>
    get() = phases.filter { it.lessonsTotal > 0 || it.checkpoint != null }

/** How much of a phase's lessons are studied or known. */
fun PlanPhase.doneShare(): Float =
    when {
        state == PlanPhase.State.DONE -> 1f
        lessonsTotal > 0 -> min(1f, lessonsDone.toFloat() / lessonsTotal)
        else -> 0f
    }

fun findOpenPhase(phases: List<PlanPhase>): Long? =
    (
        phases.firstOrNull { phase -> phase.chapters.any { it.state == PlanPhaseChaptersInner.State.CURRENT } }
            ?: phases.firstOrNull { it.state == PlanPhase.State.CURRENT }
    )?.index

/** A phase whose only chapter carries its name shows as that chapter. */
fun PlanPhase.ownChapter(name: String): PlanPhaseChaptersInner? {
    val rows = chapters.filter { !it.writing || it.far }
    val only = rows.singleOrNull() ?: return null
    return only.takeIf { it.chapterId != null && sameName(it.title, name) }
}

/**
 * Old plans keep phase names their skill graph's checks now prevent, and Library chapters are named
 * after the graph, so a phase can share a chapter's name.
 */
fun PlanPhase.isNamedLikeAChapter(name: String): Boolean = chapters.any { sameName(it.title, name) }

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

val PlanPhaseChaptersInner.isSkipped: Boolean get() = skills.isNotEmpty() || testedOut

/** Lessons on the way inside the next two weeks: said in a line under the phase, not as a row. */
val PlanPhaseChaptersInner.isWritingAhead: Boolean get() = writing && !far && skills.isEmpty()

fun chapterWindow(states: List<PlanPhaseChaptersInner.State>): IntRange {
    val current = states.indexOf(PlanPhaseChaptersInner.State.CURRENT)
    val focus = if (current == -1) states.indexOfFirst { it != PlanPhaseChaptersInner.State.DONE } else current
    val anchor = max(0, focus - 1)
    val start = max(0, min(anchor, states.size - SHOWN_CHAPTERS))
    return start until min(states.size, start + SHOWN_CHAPTERS)
}

private const val SHOWN_CHAPTERS = 4

private val Plan.phasesAhead: List<PlanPhase>
    get() = phases.filter { it.state == PlanPhase.State.CURRENT || it.state == PlanPhase.State.UPCOMING }

val Plan.nextCheckpoint: PlanPhaseCheckpoint?
    get() = phasesAhead.firstNotNullOfOrNull { phase -> phase.checkpoint?.takeIf { it.state == PlanPhaseCheckpoint.State.UPCOMING } }

val Plan.nextChapter: PlanPhaseChaptersInner?
    get() = phases.flatMap { it.chapters }.firstOrNull { it.state == PlanPhaseChaptersInner.State.CURRENT }

/** Far topics aren't being written, so reading them again would change nothing. */
val Plan.isPhaseBeingWritten: Boolean
    get() =
        phases.any { phase ->
            phase.state == PlanPhase.State.CURRENT && phase.chapters.any { it.writing && !it.far }
        }
