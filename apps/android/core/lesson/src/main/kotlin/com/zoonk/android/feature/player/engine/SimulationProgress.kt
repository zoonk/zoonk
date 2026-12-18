package com.zoonk.android.feature.player.engine

import com.zoonk.android.feature.player.model.LessonAnswer.Simulation
import com.zoonk.android.feature.player.model.SimulationContent.Kind
import com.zoonk.android.feature.player.model.Situation
import com.zoonk.android.feature.player.model.Situation.Choice
import com.zoonk.android.feature.player.model.StepContent

fun StepContent.Simulation.context(): RunContext {
    val world = carried ?: return RunContext()
    val scene = content.situation
    val starts =
        world.propertyValues.filter { (id, value) ->
            val range = scene.quantities.firstOrNull { it.id == id }?.carry
            range != null && onSteps(value, range.min, range.max, range.step)
        }
    val pending =
        scene.records.mapNotNull { record ->
            val carry = record.carry ?: return@mapNotNull record.seed()
            val item = world.pending.singleOrNull { it.record == record.id } ?: return@mapNotNull null
            val range = carry.amount
            if (!onSteps(item.amount, range.min, range.max, range.step) ||
                item.remaining !in 1..carry.maxRemaining.toLong() || item.count !in item.remaining..record.maxCount.toLong()
            ) {
                return@mapNotNull null
            }
            Pending(record.id, item.amount, item.count.toInt(), item.remaining.toInt())
        }
    return RunContext(starts = starts, pending = pending)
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

        // Until the learner changes a move, there's nothing new to keep.
        Kind.WayBack -> {
            PrimaryAction(false, if (choices.isEmpty()) PrimaryLabel.Continue else PrimaryLabel.Keep)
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

fun LessonPlayerState.keptChoices(
    id: String,
    step: StepContent.Simulation,
): List<Choice>? {
    val choices = (answers[id] as? Simulation)?.choices.orEmpty()
    val confirmed = revealed[id] ?: 0
    val played =
        when (step.content.screen.kind) {
            Kind.Run -> if (choices.size > confirmed) choices.take(confirmed + 1) else return null
            Kind.WayBack -> wayBack(id, step)?.choices ?: return null
            else -> return null
        }
    return played.takeIf { step.content.situation.runSituation(it, step.context()) is SituationRun.Ended }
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
