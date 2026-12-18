package com.zoonk.android.feature.player.engine

import com.zoonk.android.feature.activities.ActivityExpression
import com.zoonk.android.feature.player.model.Situation
import com.zoonk.android.feature.player.model.Situation.Choice
import com.zoonk.android.feature.player.model.SituationEngine
import com.zoonk.android.feature.player.model.engine
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.double
import kotlinx.serialization.json.jsonPrimitive
import kotlin.math.abs
import kotlin.math.round

@Serializable
data class SituationRule(
    val slot: String,
    val trigger: String,
    val action: String,
    val value: Double,
)

@Serializable
data class RunContext(
    val pending: List<Pending>? = null,
    val starts: Map<String, Double> = emptyMap(),
    val facts: Map<String, JsonElement> = emptyMap(),
    val rule: SituationRule? = null,
)

@Serializable
data class Pending(
    val record: String,
    val amount: Double,
    val count: Int,
    val remaining: Int,
)

@Serializable
data class TurnTrace(
    val turn: Int,
    val values: Map<String, Double>,
    val pending: List<Pending>,
)

@Serializable
data class SituationChange(
    val turn: Int,
    val quantity: String,
    val from: Double,
    val to: Double,
)

sealed interface SituationRun {
    data object Invalid : SituationRun

    data class Awaiting(
        val beat: Situation.Beat,
        val values: Map<String, Double>,
    ) : SituationRun

    @Serializable
    data class Ended(
        val outcome: String,
        val outcomeTurn: Int?,
        val trace: List<TurnTrace>,
        val values: Map<String, Double>,
        val pending: List<Pending>,
        val changes: List<SituationChange>,
    ) : SituationRun {
        fun read(reading: Situation.Reading) = (reading.turn?.let { trace[it].values } ?: values).getValue(reading.quantity)
    }
}

fun JsonElement.atTurn(turn: Int): Double = (if (this is JsonArray) get(minOf(turn, lastIndex)) else this).jsonPrimitive.double

fun onSteps(
    value: Double,
    min: Double,
    max: Double,
    step: Double,
): Boolean {
    val index = (value - min) / step
    return value in min..max && abs(index - round(index)) <= 1e-9
}

private fun Situation.Input.checked(value: Double): Double {
    require(onSteps(value, min, max, step))
    return value
}

internal fun Situation.Record.seed() = start?.let { Pending(id, it.amount, it.count, it.remaining) }

private fun List<Situation.Fact>.atTurn(
    turn: Int,
    context: RunContext,
) = associate { it.id to (context.facts[it.id] ?: it.value).atTurn(turn) }

internal fun Situation.drawingValues(
    run: SituationRun,
    context: RunContext = RunContext(),
): Map<String, Double>? {
    val (turn, values) =
        when (run) {
            is SituationRun.Awaiting -> run.beat.turn to run.values
            is SituationRun.Ended -> (run.trace.lastOrNull()?.turn ?: 0) to run.values
            SituationRun.Invalid -> return null
        }
    return facts.atTurn(turn, context) + values + ("turn" to turn.toDouble())
}

internal fun Situation.shownBeforeEnd(
    choices: List<Choice>,
    context: RunContext,
): Map<String, Double>? {
    val engine = engine()
    for (count in choices.size downTo 0) {
        val run = engine.runSituation(choices.take(count), context)
        if (run is SituationRun.Awaiting) return drawingValues(run, context)
    }
    return null
}

private class Run(
    private val scene: SituationEngine,
    private val context: RunContext,
) {
    private var turn = 0
    private var operations = 0
    private val values = scene.quantities.associate { it.id to (context.starts[it.id] ?: it.start) }.toMutableMap()
    private val changes = mutableListOf<SituationChange>()
    private val pending = (context.pending ?: scene.records.mapNotNull { it.seed() }).toMutableList()
    private val trace = mutableListOf<TurnTrace>()
    private val revealed = mutableSetOf<String>()

    private fun scope(extra: Map<String, Double>) = scene.facts.atTurn(turn, context) + values + extra + ("turn" to turn.toDouble())

    private fun eval(
        source: String,
        scope: Map<String, Double>,
    ) = requireNotNull(ActivityExpression.evaluate(source, scope))

    private fun holds(
        condition: Situation.Predicate?,
        scope: Map<String, Double>,
    ): Boolean {
        if (condition == null) return true
        if (condition.op == "all") return condition.of.all { holds(it, scope) }
        if (condition.op == "any") return condition.of.any { holds(it, scope) }
        val left = eval(condition.left, scope)
        val right = eval(condition.right, scope)
        return when (condition.op) {
            "lt" -> left < right
            "lte" -> left <= right
            "eq" -> left == right
            "gt" -> left > right
            "gte" -> left >= right
            else -> throw IllegalArgumentException()
        }
    }

    private fun write(
        id: String,
        value: Double,
    ) {
        val from = values.getValue(id)
        if (from != value) changes.add(SituationChange(turn, id, from, value))
        values[id] = value
    }

    private fun apply(
        ops: List<Situation.Operation>,
        extra: Map<String, Double> = emptyMap(),
    ): Situation.Operation? {
        var target: Situation.Operation? = null
        for (op in ops) {
            require(++operations <= 2000)
            val scope = scope(extra)
            if (!holds(op.`when`, scope)) continue

            fun amount(
                id: String,
                source: String = op.amount,
            ): Double {
                val raw = eval(source, scope)
                return if (scene.quantities
                        .first { it.id == id }
                        .unit.kind == "measure"
                ) {
                    raw
                } else {
                    round(raw) + 0.0
                }
            }
            when (op.op) {
                "set" -> {
                    write(op.quantity, amount(op.quantity, op.value))
                }

                "add" -> {
                    write(op.quantity, values.getValue(op.quantity) + amount(op.quantity))
                }

                "transfer" -> {
                    val value = amount(op.from)
                    write(op.from, values.getValue(op.from) - value)
                    write(op.to, values.getValue(op.to) + value)
                }

                "schedule" -> {
                    val record = scene.records.first { it.id == op.record }
                    val count = round(eval(op.count, scope)).toInt()
                    pending.add(Pending(record.id, amount(record.target), count, count))
                }

                "reveal" -> {
                    revealed.add(op.fact)
                }

                "goto", "end" -> {
                    target = op
                }

                else -> {
                    throw IllegalArgumentException()
                }
            }
        }
        return target
    }

    private var endedBy: SituationEngine.Outcome? = null

    private fun play(
        index: Int,
        choice: Choice,
    ): Int {
        val beat = scene.beats[index]
        require(beat.id == choice.beat)
        val move = beat.moves.first { it.id == choice.move }
        val extra = move.inputs.associate { it.id to it.checked(choice.inputs[it.id] ?: it.start) }
        require(extra.keys.containsAll(choice.inputs.keys))
        val target = apply(move.ops, extra)
        context.rule?.let { rule ->
            val slot = scene.ruleSlots.first { it.id == rule.slot }
            val trigger = slot.triggers.first { it.id == rule.trigger }
            val action = slot.actions.first { it.id == rule.action }
            val value = action.input.checked(rule.value)
            if (trigger.move == move.id) apply(action.ops, mapOf(action.input.id to value))
        }
        if (target == null) return index + 1
        if (target.op == "end") {
            endedBy = scene.outcomes.first { it.id == target.outcome }
            return scene.beats.size
        }
        return scene.beats.indexOfFirst { it.id == target.beat }.also { require(it > index) }
    }

    private fun outcome(check: String) = scene.outcomes.firstOrNull { it.check == check && holds(it.condition, scope(emptyMap())) }

    fun run(choices: List<Choice>): SituationRun {
        var index = 0
        var played = 0
        var first: SituationEngine.Outcome? = null
        var at: Int? = null
        for (t in scene.turns.indices) {
            turn = t
            apply(scene.eachTurn.start)
            while (scene.beats.getOrNull(index)?.turn == turn) {
                val choice = choices.getOrNull(played++) ?: return SituationRun.Awaiting(scene.beats[index], values)
                index = play(index, choice)
            }
            for (i in pending.indices) {
                val item = pending[i]
                val id = scene.records.first { it.id == item.record }.target
                write(id, values.getValue(id) + item.amount)
                pending[i] = item.copy(remaining = item.remaining - 1)
            }
            pending.removeAll { it.remaining <= 0 }
            apply(scene.eachTurn.end)
            trace.add(TurnTrace(turn, values.toMap(), pending.toList()))
            if (first == null) {
                first = outcome("eachTurn") ?: endedBy
                if (first != null) at = turn
            }
            if (endedBy != null) break
        }
        require(played == choices.size)
        val end = first ?: outcome("end") ?: return SituationRun.Invalid
        return SituationRun.Ended(end.id, at, trace, values, pending, changes)
    }
}

fun Situation.runSituation(
    choices: List<Choice>,
    context: RunContext = RunContext(),
): SituationRun = engine().runSituation(choices, context)

fun SituationEngine.runSituation(
    choices: List<Choice>,
    context: RunContext = RunContext(),
): SituationRun =
    try {
        Run(this, context).run(choices)
    } catch (_: IllegalArgumentException) {
        SituationRun.Invalid
    } catch (_: NoSuchElementException) {
        SituationRun.Invalid
    }
