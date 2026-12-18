package com.zoonk.android.feature.player.engine

import com.zoonk.android.feature.player.model.CaseBeat
import com.zoonk.android.feature.player.model.CaseMeter
import com.zoonk.android.feature.player.model.CaseMove
import com.zoonk.android.feature.player.model.CaseNote
import com.zoonk.android.feature.player.model.CaseSkill
import com.zoonk.android.feature.player.model.CaseSlot
import com.zoonk.android.feature.player.model.ChapterCase
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.Situation.Choice
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.api.models.PlayableLibraryStepSimulationContentCaseScreenCaseBeatsInnerMovesInner.Quality
import com.zoonk.api.models.PlayableLibraryStepSimulationContentCaseScreenCaseBeatsInnerMovesInnerNotesInner.Kind as NoteKind

data class CaseStep(
    val beat: CaseBeat,
    val move: CaseMove,
)

sealed interface CaseProgress {
    data object Intro : CaseProgress

    sealed interface Playing : CaseProgress {
        val confirmed: List<Choice>
        val steps: List<CaseStep>
    }

    data class Deciding(
        override val confirmed: List<Choice>,
        override val steps: List<CaseStep>,
        val beat: CaseBeat,
        val pendingMoveId: String?,
    ) : Playing {
        fun pick(moveId: String?): LessonAnswer.Simulation? {
            val choices = if (moveId == null) confirmed else confirmed + Choice(beat.id, moveId)
            return choices.takeIf { it.isNotEmpty() }?.let { LessonAnswer.Simulation(it) }
        }
    }

    data class Ended(
        override val confirmed: List<Choice>,
        override val steps: List<CaseStep>,
        val outcome: String,
    ) : Playing {
        val score: Double get() =
            steps
                .map {
                    when (it.move.quality) {
                        Quality.STRONG -> 1.0
                        Quality.FAIR -> 0.5
                        Quality.WEAK -> 0.0
                        Quality.UNKNOWN_DEFAULT_OPEN_API -> error("Unknown move quality")
                    }
                }.average()
    }
}

fun StepContent.Case.progress(
    answer: LessonAnswer?,
    shown: Int,
): CaseProgress {
    if (shown == 0) return CaseProgress.Intro
    val picks = (answer as? LessonAnswer.Simulation)?.choices.orEmpty()
    val confirmed = picks.take(shown - 1)
    val run = scene.runSituation(confirmed)
    if (run is SituationRun.Invalid) return CaseProgress.Intro
    val steps =
        confirmed.map { choice ->
            val beat = content.beats.first { it.id == choice.beat }
            CaseStep(beat, beat.moves.first { it.id == choice.move })
        }
    if (run is SituationRun.Ended) {
        return CaseProgress.Ended(confirmed, steps, content.outcomes.first { it.id == run.outcome }.text)
    }
    val beat = content.beats.first { it.id == (run as SituationRun.Awaiting).beat.id }
    val pending = picks.getOrNull(confirmed.size)?.takeIf { it.beat == beat.id }?.move
    return CaseProgress.Deciding(confirmed, steps, beat, pending?.takeIf { id -> beat.moves.any { it.id == id } })
}

data class CaseMeterState(
    val meter: CaseMeter,
    val value: Long,
    val change: Long,
)

fun StepContent.Case.meterHistory(confirmed: List<Choice>): List<List<CaseMeterState>> {
    val start = content.meters.map { CaseMeterState(it, it.start, 0) }
    return confirmed.indices.runningFold(start) { before, index ->
        val values =
            when (val run = scene.runSituation(confirmed.take(index + 1))) {
                is SituationRun.Ended -> run.values
                is SituationRun.Awaiting -> run.values
                SituationRun.Invalid -> error("Invalid confirmed path")
            }
        before.map {
            val value = values.getValue(it.meter.id).toLong()
            CaseMeterState(it.meter, value, value - it.value)
        }
    }
}

data class CaseDebrief(
    val good: List<CaseNote>,
    val improve: List<CaseNote>,
    /** The skill most notes said to improve, offered as practice. */
    val practice: CaseSkill?,
)

fun caseDebrief(
    content: ChapterCase,
    moves: List<CaseStep>,
): CaseDebrief {
    val notes = moves.flatMap { it.move.notes }
    val improve = notes.filter { it.kind == NoteKind.IMPROVE }
    val counts = improve.groupingBy { it.skill }.eachCount()
    val practice =
        content.skills.fold<CaseSkill, CaseSkill?>(null) { weakest, skill ->
            if ((counts[skill.id] ?: 0) > (weakest?.let { counts[it.id] } ?: 0)) skill else weakest
        }

    return CaseDebrief(notes.filter { it.kind == NoteKind.GOOD }, improve, practice)
}

private val CASE_NAME = Regex("\\{\\{([\\w-]+)\\}\\}")

fun caseNames(
    slots: List<CaseSlot>,
    team: List<String>?,
): Map<String, String> {
    val people = slots.filterNot { it.ai }
    return slots.associate { slot ->
        val name = if (slot.ai) null else team?.getOrNull(people.indexOf(slot))
        slot.id to (name ?: slot.role)
    }
}

fun fillCaseNames(
    text: String,
    names: Map<String, String>,
): String = CASE_NAME.replace(text) { match -> names[match.groupValues[1]] ?: match.value }
