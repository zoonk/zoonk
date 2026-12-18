package com.zoonk.android.feature.player.steps

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.player.engine.LessonPlayerState
import com.zoonk.android.feature.player.engine.RunContext
import com.zoonk.android.feature.player.engine.SituationRun
import com.zoonk.android.feature.player.engine.atTurn
import com.zoonk.android.feature.player.engine.context
import com.zoonk.android.feature.player.engine.defaultRule
import com.zoonk.android.feature.player.engine.runSituation
import com.zoonk.android.feature.player.engine.switchMove
import com.zoonk.android.feature.player.engine.wayBack
import com.zoonk.android.feature.player.model.LessonAnswer.Simulation
import com.zoonk.android.feature.player.model.SimulationContent.Kind
import com.zoonk.android.feature.player.model.Situation
import com.zoonk.android.feature.player.model.Situation.Choice
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.format
import com.zoonk.android.ui.components.AnswerOption
import com.zoonk.android.ui.components.AnswerResult
import com.zoonk.android.ui.components.SelectionChip
import com.zoonk.android.ui.components.SelectionChips
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.richtext.RichText
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk
import java.text.NumberFormat
import java.util.Locale
import kotlin.math.abs
import kotlin.math.pow

@Composable
internal fun SimulationView(
    id: String,
    step: StepContent.Simulation,
    state: LessonPlayerState,
    actions: StepActions,
    part: StepPart,
    locked: Boolean,
) {
    val (screen, scene) = step.content
    val answer = state.answers[id] as? Simulation
    val choices = answer?.choices.orEmpty()
    val locale = currentLocale()
    QuestionScene {
        when (screen.kind) {
            Kind.Run -> {
                val confirmed = state.revealed[id] ?: 0
                val played = choices.take(confirmed)
                val run = scene.runSituation(played, step.context())
                if (part.showsTurn) {
                    LaunchedEffect(id) {
                        if (answer == null &&
                            scene.runSituation(step.saved, step.context()) is SituationRun.Ended
                        ) {
                            actions.restoreAnswer(Simulation(step.saved))
                        }
                    }
                }
                if (run is SituationRun.Ended) {
                    val end = scene.outcomes.first { it.id == run.outcome }
                    if (part.showsScreen) QuestionText(scene.fill(end.title, run, locale))
                    if (part.showsTurn) {
                        if (scene.view.kind == "ledger") {
                            Ledger(scene, run.outcomeTurn, run)
                        } else {
                            scene.view.readings.forEach { name ->
                                val reading = scene.readings.first { it.id == name }
                                Text(reading.label + "  " + scene.reading(reading, run, locale))
                            }
                        }
                        RichText(scene.fill(end.text, run, locale))
                    }
                } else {
                    val beat = (run as? SituationRun.Awaiting)?.beat ?: scene.beats.first()
                    if (part.showsScreen) {
                        QuestionText(beat.prompt)
                        if (scene.view.kind == "ledger") Ledger(scene, beat.turn)
                        beat.lines.forEach { line ->
                            Text(line.speaker, style = MaterialTheme.typography.labelLarge)
                            RichText(line.text)
                        }
                    }
                    if (part.showsTurn) {
                        Moves(beat, choices.getOrNull(confirmed), locked, inRun = true) { choice ->
                            actions.select(Simulation(played + listOfNotNull(choice)))
                        }
                    }
                }
            }

            Kind.WayBack -> {
                val back = state.wayBack(id, step) ?: return@QuestionScene
                if (part.showsScreen) QuestionText(if (back.protected) scene.wayBack.afterSound else scene.wayBack.afterBite)
                if (part.showsTurn) {
                    LaunchedEffect(id) { if (answer == null) actions.restoreAnswer(Simulation(back.choices)) }
                    Moves(back.beat, back.selected, locked, fixed = back.fixed) { change ->
                        if (change != null) {
                            val edited = state.copy(answers = state.answers + (id to Simulation(listOf(change))))
                            edited.wayBack(id, step)?.let { actions.select(Simulation(it.choices)) }
                        }
                    }
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        Spacer(Modifier.weight(1f))
                        Text(stringResource(R.string.situation_before), Modifier.weight(1f))
                        Text(stringResource(R.string.situation_now), Modifier.weight(1f))
                    }
                    scene.wayBack.readings.forEach { name ->
                        val reading = scene.readings.first { it.id == name }
                        val before = scene.reading(reading, back.before, locale)
                        val now = back.now?.let { scene.reading(reading, it, locale) }.orEmpty()
                        Row(
                            Modifier.fillMaxWidth().semantics { liveRegion = LiveRegionMode.Polite },
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            Text(reading.label, Modifier.weight(1f))
                            Text(before, Modifier.weight(1f))
                            Text(now, Modifier.weight(1f), fontWeight = if (now != before) FontWeight.Bold else null)
                        }
                    }
                }
            }

            Kind.Rule -> {
                val slot = scene.ruleSlots.first { it.id == screen.slot }
                val rule = answer?.rule ?: slot.defaultRule()
                val action = slot.actions.first { it.id == rule.action }
                if (part.showsScreen) QuestionText(slot.prompt)
                if (part.showsTurn) {
                    Text(slot.words.beforeTrigger)
                    SelectionChips {
                        slot.triggers.forEach {
                            SelectionChip(
                                it.label,
                                it.id == rule.trigger,
                                { actions.select(Simulation(rule = rule.copy(trigger = it.id))) },
                                enabled = !locked,
                            )
                        }
                    }
                    Text(slot.words.beforeAction)
                    SelectionChips {
                        slot.actions.forEach {
                            SelectionChip(it.label, it.id == rule.action, {
                                actions.select(Simulation(rule = rule.copy(action = it.id, value = it.input.start)))
                            }, enabled = !locked)
                        }
                    }
                    Amount(action.input, rule.value, locked) { actions.select(Simulation(rule = rule.copy(value = it))) }
                    slot.words.afterAmount?.let { Text(it) }
                    val practice = scene.runSituation(slot.practice.choices, RunContext(facts = slot.practice.facts, rule = rule))
                    if (practice is SituationRun.Ended) {
                        val reading = scene.readings.first { it.id == slot.readout.reading }
                        RuleReadout(slot.readout.text.replace("{value}", scene.reading(reading, practice, locale)))
                    }
                    RuleNotNow(enabled = !locked) {
                        actions.select(Simulation(rule = rule, skip = true))
                        actions.runPrimary()
                    }
                }
            }

            Kind.Twist -> {
                val twist = scene.twists.first { it.id == screen.twist }
                val context = RunContext(facts = twist.facts)
                if (part.showsScreen) {
                    QuestionText(twist.prompt)
                    if (scene.view.kind == "ledger") Ledger(scene, null, twist = twist)
                }
                if (!part.showsTurn) return@QuestionScene
                if (twist.kind == "plan") {
                    for (index in 0..choices.size) {
                        val beat = (scene.runSituation(choices.take(index), context) as? SituationRun.Awaiting)?.beat ?: break
                        if (index > 0) RichText(beat.prompt)
                        Moves(beat, choices.getOrNull(index), locked) { choice ->
                            actions.select(Simulation(choices.take(index) + listOfNotNull(choice)))
                        }
                    }
                } else {
                    val result = scene.runSituation(twist.choices, context) as? SituationRun.Ended
                    val right = result?.read(scene.readings.first { it.id == twist.reading })
                    twist.options.forEachIndexed { i, option ->
                        val picked = answer?.optionId == option.id
                        val mark =
                            when {
                                id !in state.results -> null
                                right != null && abs(right - option.value) < 1e-9 -> AnswerResult.Right
                                picked -> AnswerResult.Wrong
                                else -> null
                            }
                        AnswerOption(i + 1, picked, mark, {
                            actions.select(if (picked) null else Simulation(optionId = option.id))
                        }, enabled = !locked) { RichText(option.text) }
                    }
                }
            }
        }
    }
}

@Composable
private fun Moves(
    beat: Situation.Beat,
    picked: Choice?,
    locked: Boolean,
    inRun: Boolean = false,
    fixed: Boolean = false,
    select: (Choice?) -> Unit,
) {
    beat.moves.forEachIndexed { index, move ->
        val active = picked?.move == move.id
        if (!fixed) {
            AnswerOption(index + 1, active, null, {
                select(if (active) null else beat.switchMove(picked, move))
            }, enabled = !locked) { RichText(move.label) }
        }
        if (active) {
            move.inputs.filter { !inRun || it.inRun }.forEach { input ->
                Text(input.label)
                Amount(input, picked.inputs[input.id] ?: input.start, locked) { value ->
                    select(
                        picked.copy(
                            inputs =
                                picked.inputs + (input.id to value),
                        ),
                    )
                }
            }
        }
    }
}

@Composable
private fun Amount(
    input: Situation.Input,
    value: Double,
    locked: Boolean,
    change: (Double) -> Unit,
) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        TextButton(
            onClick = { change((value - input.step).coerceAtLeast(input.min)) },
            enabled = !locked && value > input.min,
        ) { Text("−") }
        Text(input.unit.format(value, currentLocale()), Modifier.semantics { liveRegion = LiveRegionMode.Polite })
        TextButton(onClick = { change((value + input.step).coerceAtMost(input.max)) }, enabled = !locked && value < input.max) { Text("+") }
    }
}

@Composable
private fun Ledger(
    scene: Situation,
    marked: Int?,
    run: SituationRun.Ended? = null,
    twist: Situation.Twist? = null,
) {
    val view = scene.view
    val fact = scene.facts.first { it.id == view.fact }
    val unit = if (run == null) fact.unit else scene.quantities.first { it.id == view.quantity }.unit
    val values =
        scene.turns.indices.map { turn ->
            run
                ?.trace
                ?.get(turn)
                ?.values
                ?.get(view.quantity)
                ?: (twist?.facts?.get(view.fact) ?: fact.value).atTurn(turn)
        }
    val locale = currentLocale()
    val shortfall = if (run == null) null else scene.readings.find { it.quantity == view.quantity && it.negative != null }

    fun text(value: Double): String {
        shortfall?.negative?.takeIf { value < 0 }?.let { return it.replace("{value}", unit.format(-value, locale)) }
        val amount = if (unit.kind == "money") value / 10.0.pow(unit.minorDigits) else value
        return NumberFormat.getInstance(locale).apply { maximumFractionDigits = 2 }.format(amount)
    }
    val highest = values.max().coerceAtLeast(0.0)
    val range = (highest - values.min().coerceAtMost(0.0)).coerceAtLeast(1.0)
    val above = LEDGER_HEIGHT * highest / range
    val anyBelow = values.any { it < 0 }
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    val small = MaterialTheme.typography.bodySmall.withTabularFigures()
    Text(if (run == null) view.factLabel else view.quantityLabel, color = muted, style = MaterialTheme.typography.bodySmall)
    // Main's `SituationLedger`: a bar rises from the zero line with its value just above it; a bar below zero is in the
    // warning color with its value under it.
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        values.forEachIndexed { i, value ->
            Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                val size = LEDGER_HEIGHT * abs(value) / range
                Column(
                    Modifier.fillMaxWidth().height((LEDGER_HEIGHT + LEDGER_VALUE_ROOM).dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    if (value >= 0) {
                        Spacer(Modifier.height((above - size).dp))
                        Text(text(value), Modifier.height(LEDGER_VALUE_ROOM.dp), color = muted, style = small)
                        Box(
                            Modifier
                                .fillMaxWidth()
                                .padding(
                                    horizontal = 4.dp,
                                ).height(size.dp)
                                .background(MaterialTheme.colorScheme.surfaceContainerHigh, MaterialTheme.shapes.small),
                        )
                    } else {
                        Spacer(Modifier.height((LEDGER_VALUE_ROOM + above).dp))
                        Box(
                            Modifier
                                .fillMaxWidth()
                                .padding(
                                    horizontal = 4.dp,
                                ).height(size.dp)
                                .background(MaterialTheme.zoonk.warning, MaterialTheme.shapes.small),
                        )
                    }
                }
                if (anyBelow) {
                    Text(
                        if (value <
                            0
                        ) {
                            text(value)
                        } else {
                            ""
                        },
                        Modifier.padding(top = 4.dp).height(24.dp),
                        style = small,
                        fontWeight = FontWeight.SemiBold,
                        maxLines = 1,
                    )
                }
                Text(
                    scene.turns[i].label,
                    Modifier.padding(top = 8.dp),
                    color = if (marked == i) MaterialTheme.colorScheme.onSurface else muted,
                    style = MaterialTheme.typography.bodySmall,
                    fontWeight = if (marked == i) FontWeight.SemiBold else null,
                )
            }
        }
    }
}

private const val LEDGER_HEIGHT = 160.0
private const val LEDGER_VALUE_ROOM = 24.0

private fun Situation.reading(
    reading: Situation.Reading,
    run: SituationRun.Ended,
    locale: Locale,
): String {
    val value = run.read(reading)
    val unit = quantities.first { it.id == reading.quantity }.unit
    if (value < 0) reading.negative?.let { return it.replace("{value}", unit.format(-value, locale)) }
    return unit.format(value, locale)
}

private fun Situation.fill(
    text: String,
    run: SituationRun.Ended,
    locale: Locale,
): String {
    val at = run.outcomeTurn ?: turns.lastIndex
    return Regex("""\{(\w+)\}""")
        .replace(text) { match ->
            val key = match.groupValues[1]
            val quantity = quantities.find { it.id == key }
            val fact = facts.find { it.id == key }
            when {
                key == "turn" -> turns[at].name
                quantity != null -> quantity.unit.format(run.trace[at].values.getValue(key), locale)
                fact != null -> fact.unit.format(fact.value.atTurn(at), locale)
                else -> match.value
            }
        }.replaceFirstChar { it.titlecase(locale) }
}
