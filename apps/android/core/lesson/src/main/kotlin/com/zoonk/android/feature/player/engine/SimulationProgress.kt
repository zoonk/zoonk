package com.zoonk.android.feature.player.engine

import com.zoonk.android.feature.player.model.LessonAnswer.Simulation
import com.zoonk.android.feature.player.model.SimulationContent.Kind
import com.zoonk.android.feature.player.model.Situation
import com.zoonk.android.feature.player.model.Situation.Choice
import com.zoonk.android.feature.player.model.StepContent

internal fun StepContent.Simulation.context() = RunContext(starts = situationStarts())

private fun StepContent.Simulation.situationStarts() =
    carried.filter { (id, value) ->
        val range =
            content.situation.quantities
                .firstOrNull { it.id == id }
                ?.carry
        range != null && onSteps(value, range.min, range.max, range.step)
    }

fun Situation.Slot.defaultRule() = SituationRule(id, triggers.first().id, actions.first().id, actions.first().input.start)

internal fun Situation.Beat.switchMove(
    previous: Choice?,
    move: Situation.Move,
): Choice {
    val last = moves.find { it.id == previous?.move }
    val inputs =
        move.inputs
            .mapNotNull { input ->
                val value = previous?.inputs[input.id] ?: last?.inputs?.find { it.id == input.id }?.start ?: return@mapNotNull null
                if (onSteps(value, input.min, input.max, input.step)) input.id to value else null
            }.toMap()
    return Choice(id, move.id, inputs)
}

internal fun LessonPlayerState.simulationPrimary(
    id: String,
    step: StepContent.Simulation,
): PrimaryAction {
    val (screen, scene) = step.content
    val answer = answers[id] as? Simulation
    val choices = answer?.choices.orEmpty()
    return when (screen.kind) {
        Kind.Run -> {
            val confirmed = revealed[id] ?: 0
            if (scene.runSituation(choices.take(confirmed), step.context()) is SituationRun.Ended) {
                PrimaryAction(false, PrimaryLabel.Continue)
            } else {
                PrimaryAction(false, PrimaryLabel.Confirm, enabled = choices.size > confirmed)
            }
        }

        Kind.WayBack -> {
            PrimaryAction(false, PrimaryLabel.Keep)
        }

        Kind.Rule -> {
            PrimaryAction(false, PrimaryLabel.SaveRule)
        }

        Kind.Twist -> {
            val twist = scene.twists.first { it.id == screen.twist }
            val ready =
                if (twist.kind ==
                    "predict"
                ) {
                    answer?.optionId != null
                } else {
                    scene.runSituation(choices, RunContext(facts = twist.facts)) is SituationRun.Ended
                }
            PrimaryAction(true, PrimaryLabel.Check, enabled = ready)
        }
    }
}

internal data class WayBack(
    val beat: Situation.Beat,
    val before: SituationRun.Ended,
    val protected: Boolean,
    val fixed: Boolean,
    val selected: Choice,
    val choices: List<Choice>,
    val now: SituationRun.Ended?,
)

internal fun LessonPlayerState.wayBack(
    id: String,
    step: StepContent.Simulation,
): WayBack? {
    val scene = step.content.situation
    val context = step.context()
    val run =
        steps.values.firstOrNull { candidate ->
            val other = (candidate.content as? StepContent.Simulation)?.content
            other?.situation?.id == scene.id && other.screen.kind == Kind.Run
        }
    val played = (answers[run?.id] as? Simulation)?.choices.orEmpty().take(revealed[run?.id] ?: 0)
    val saved = (run?.content as? StepContent.Simulation)?.saved.orEmpty()
    val before =
        listOf(played, saved, scene.paths.tempting).firstOrNull { scene.runSituation(it, context) is SituationRun.Ended } ?: return null
    val result = scene.runSituation(before, context) as SituationRun.Ended

    fun replaced(change: Choice): List<Choice> {
        val next = mutableListOf<Choice>()
        while (next.size < scene.beats.size) {
            val beat = (scene.runSituation(next, context) as? SituationRun.Awaiting)?.beat ?: break
            next +=
                change.takeIf { it.beat == beat.id } ?: before.find { it.beat == beat.id } ?: scene.paths.sound.find { it.beat == beat.id }
                    ?: Choice(beat.id, beat.moves.first().id)
        }
        return next
    }

    fun protected(run: SituationRun.Ended) = scene.outcomes.first { it.id == run.outcome }.kind != "bite"
    val cause =
        if (protected(result)) {
            null
        } else {
            before.firstNotNullOfOrNull { choice ->
                val sound = scene.paths.sound.find { it.beat == choice.beat } ?: return@firstNotNullOfOrNull null
                sound.takeIf { (scene.runSituation(replaced(sound), context) as? SituationRun.Ended)?.let(::protected) == true }
            }
        }
    val tagged = scene.paths.tempting.firstOrNull { it.tagged == true }
    val beat = scene.beats.firstOrNull { it.id == (cause ?: tagged)?.beat } ?: scene.beats.first()
    val own = before.firstOrNull { it.beat == beat.id }
    val edited = (answers[id] as? Simulation)?.choices.orEmpty().ifEmpty { step.saved }
    val selected = edited.find { it.beat == beat.id } ?: own ?: Choice(beat.id, beat.moves.first().id)
    val choices = replaced(selected)
    return WayBack(
        beat,
        result,
        protected(result),
        cause != null && cause.move == own?.move,
        selected,
        choices,
        scene.runSituation(choices, context) as? SituationRun.Ended,
    )
}
