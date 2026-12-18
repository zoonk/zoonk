package com.zoonk.android.feature.player.steps

import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.activities.ActivityAnnouncement
import com.zoonk.android.feature.activities.math.ModelShapes
import com.zoonk.android.feature.player.engine.LessonPlayerState
import com.zoonk.android.feature.player.engine.RunContext
import com.zoonk.android.feature.player.engine.SituationRun
import com.zoonk.android.feature.player.engine.atTurn
import com.zoonk.android.feature.player.engine.context
import com.zoonk.android.feature.player.engine.drawingValues
import com.zoonk.android.feature.player.engine.ruleDraft
import com.zoonk.android.feature.player.engine.runSituation
import com.zoonk.android.feature.player.engine.shownBeforeEnd
import com.zoonk.android.feature.player.engine.switchMove
import com.zoonk.android.feature.player.engine.wayBack
import com.zoonk.android.feature.player.model.LessonAnswer.Simulation
import com.zoonk.android.feature.player.model.SimulationContent.Kind
import com.zoonk.android.feature.player.model.Situation
import com.zoonk.android.feature.player.model.Situation.Choice
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.format
import com.zoonk.android.ui.components.AnswerOption
import com.zoonk.android.ui.components.AnswerOptionGroup
import com.zoonk.android.ui.components.AnswerResult
import com.zoonk.android.ui.components.MenuSelect
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.richtext.RichText
import com.zoonk.android.ui.theme.isLargeText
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
                val context = step.context()
                val run = scene.runSituation(played, context)
                if (part.showsTurn) {
                    LaunchedEffect(id) {
                        if (answer == null &&
                            scene.runSituation(step.saved, context) is SituationRun.Ended
                        ) {
                            actions.restoreAnswer(Simulation(step.saved))
                        }
                    }
                }
                if (run is SituationRun.Ended) {
                    val end = scene.outcomes.first { it.id == run.outcome }
                    if (part.showsScreen) QuestionText(scene.fill(end.title, run, locale))
                    if (part.showsTurn) {
                        when (scene.view.kind) {
                            "ledger" -> {
                                Ledger(scene, run.outcomeTurn, run)
                            }

                            "drawing" -> {
                                Drawing(scene.view, scene.drawingValues(run))
                            }

                            "conversation" -> {
                                scene.view.readings.forEach { name ->
                                    val reading = scene.readings.first { it.id == name }
                                    Text(reading.label + "  " + scene.reading(reading, run, locale))
                                }
                            }
                        }
                        RichText(scene.fill(end.text, run, locale))
                    }
                } else {
                    val beat = (run as? SituationRun.Awaiting)?.beat ?: scene.beats.first()
                    if (part.showsScreen) {
                        QuestionText(beat.prompt)
                        when (scene.view.kind) {
                            "ledger" -> Ledger(scene, beat.turn)
                            "drawing" -> Drawing(scene.view, scene.shownBeforeEnd(choices.take(confirmed + 1), context))
                        }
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
                if (part.showsScreen) {
                    QuestionText(if (back.protected) scene.wayBack.afterSound else scene.wayBack.afterBite)
                    val shown = back.now ?: back.before
                    when (scene.view.kind) {
                        "ledger" -> Ledger(scene, shown.outcomeTurn, shown, ghost = back.before)
                        "drawing" -> Drawing(scene.view, scene.drawingValues(shown), scene.drawingValues(back.before))
                    }
                }
                if (part.showsTurn) {
                    Moves(back.beat, back.selected, locked, fixed = back.fixed) { change ->
                        if (change != null) {
                            val edited = state.copy(answers = state.answers + (id to Simulation(listOf(change))))
                            edited.wayBack(id, step)?.let { actions.select(Simulation(it.choices)) }
                        }
                    }
                    val beforeLabel = stringResource(R.string.situation_before)
                    val nowLabel = stringResource(R.string.situation_now)
                    val rows =
                        scene.wayBack.readings.map { name ->
                            val reading = scene.readings.first { it.id == name }
                            val before = scene.reading(reading, back.before, locale)
                            val now = back.now?.let { scene.reading(reading, it, locale) }.orEmpty()
                            Triple(reading.label, before, now)
                        }
                    if (scene.view.kind == "conversation") {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            Spacer(Modifier.weight(1f))
                            Text(beforeLabel, Modifier.weight(1f))
                            Text(nowLabel, Modifier.weight(1f))
                        }
                        rows.forEach { (label, before, now) ->
                            Row(
                                Modifier.fillMaxWidth().semantics { liveRegion = LiveRegionMode.Polite },
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                            ) {
                                Text(label, Modifier.weight(1f))
                                Text(before, Modifier.weight(1f))
                                Text(now, Modifier.weight(1f), fontWeight = if (now != before) FontWeight.Bold else null)
                            }
                        }
                    } else {
                        ActivityAnnouncement(
                            rows.joinToString("\n") { (label, before, now) ->
                                "$label. $beforeLabel $before. $nowLabel $now."
                            },
                        )
                    }
                }
            }

            Kind.Rule -> {
                val slot = scene.ruleSlots.first { it.id == screen.slot }
                val rule = state.ruleDraft(id, step)
                val action = slot.actions.first { it.id == rule.action }
                val context = RunContext(facts = slot.practice.facts, rule = rule)
                val practice = scene.runSituation(slot.practice.choices, context)
                if (part.showsScreen) {
                    QuestionText(slot.prompt)
                    if (scene.view.kind == "drawing") Drawing(scene.view, scene.drawingValues(practice, context))
                    if (practice is SituationRun.Ended) {
                        val reading = scene.readings.first { it.id == slot.readout.reading }
                        RuleReadout(slot.readout.text.replace("{value}", scene.reading(reading, practice, locale)))
                    }
                }
                if (part.showsTurn) {
                    BoxWithConstraints(Modifier.fillMaxWidth()) {
                        val labelWidth = if (maxWidth >= 600.dp && !isLargeText()) maxWidth / 3 else null
                        Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
                            RuleChoice(
                                slot.words.beforeTrigger,
                                labelWidth,
                                slot.triggers,
                                slot.triggers.first { it.id == rule.trigger },
                                { it.label },
                                locked,
                            ) { actions.select(Simulation(rule = rule.copy(trigger = it.id))) }
                            RuleChoice(slot.words.beforeAction, labelWidth, slot.actions, action, { it.label }, locked) {
                                actions.select(Simulation(rule = rule.copy(action = it.id, value = it.input.start)))
                            }
                            FlowRow(
                                Modifier.padding(start = labelWidth?.plus(24.dp) ?: 0.dp),
                                itemVerticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                                verticalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                Amount(action.input, rule.value, locked) { actions.select(Simulation(rule = rule.copy(value = it))) }
                                slot.words.afterAmount?.let {
                                    Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                            }
                        }
                    }
                    if (step.canSaveRule) {
                        RuleNotNow(enabled = !locked) {
                            actions.select(Simulation(rule = rule, skip = true))
                            actions.runPrimary()
                        }
                    }
                }
            }

            Kind.Twist -> {
                val twist = scene.twists.first { it.id == screen.twist }
                val context = RunContext(facts = twist.facts)
                if (part.showsScreen) {
                    QuestionText(twist.prompt)
                    when (scene.view.kind) {
                        "ledger" -> {
                            Ledger(scene, null, twist = twist)
                        }

                        "drawing" -> {
                            val played = if (twist.kind == "plan") choices else twist.choices
                            Drawing(scene.view, scene.shownBeforeEnd(played, context))
                        }
                    }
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
private fun <T> RuleChoice(
    phrase: String,
    labelWidth: Dp?,
    options: List<T>,
    value: T,
    label: (T) -> String,
    locked: Boolean,
    onPick: (T) -> Unit,
) {
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    val control = @Composable {
        if (options.size == 1) {
            Text(
                label(value),
                Modifier
                    .fillMaxWidth()
                    .border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(16.dp))
                    .padding(horizontal = 16.dp, vertical = 16.dp),
                style = MaterialTheme.typography.titleMedium,
            )
        } else {
            MenuSelect(phrase, options, value, { label(it) }, onPick, enabled = !locked)
        }
    }
    if (labelWidth == null) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(phrase, color = muted)
            control()
        }
    } else {
        Row(horizontalArrangement = Arrangement.spacedBy(24.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(phrase, Modifier.width(labelWidth), color = muted)
            control()
        }
    }
}

@Composable
private fun Drawing(
    view: Situation.View,
    values: Map<String, Double>?,
    ghost: Map<String, Double>? = null,
) {
    if (values == null) return
    Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
        ModelShapes(view.items, values, alt = view.alt, ghost = ghost)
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
    if (!fixed) {
        AnswerOptionGroup {
            beat.moves.forEachIndexed { index, move ->
                val active = picked?.move == move.id
                AnswerOption(index + 1, active, null, {
                    select(if (active) null else beat.switchMove(picked, move))
                }, enabled = !locked) { RichText(move.label) }
            }
        }
    }
    if (picked == null) return
    val move = beat.moves.find { it.id == picked.move } ?: return
    move.inputs.filter { !inRun || it.inRun }.forEach { input ->
        FlowRow(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalArrangement = Arrangement.spacedBy(12.dp),
            itemVerticalAlignment = Alignment.CenterVertically,
        ) {
            Text(input.label, Modifier.padding(end = 12.dp))
            Amount(input, picked.inputs[input.id] ?: input.start, locked) { value ->
                select(picked.copy(inputs = picked.inputs + (input.id to value)))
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
    // Main's `SituationStepper`: one outlined group, its value between a less and a more button.
    Row(
        Modifier
            .heightIn(min = 56.dp)
            .border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(16.dp))
            .padding(horizontal = 4.dp),
        horizontalArrangement = Arrangement.spacedBy(4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        IconButton(
            onClick = { change((value - input.step).coerceAtLeast(input.min)) },
            enabled = !locked && value > input.min,
        ) { Icon(painterResource(R.drawable.ic_remove), stringResource(R.string.situation_less, input.label)) }
        Text(
            input.unit.format(value, currentLocale()),
            Modifier.weight(1f, fill = false).widthIn(min = 80.dp).semantics { liveRegion = LiveRegionMode.Polite },
            style = MaterialTheme.typography.titleMedium.withTabularFigures(),
            fontWeight = FontWeight.SemiBold,
            textAlign = TextAlign.Center,
        )
        IconButton(
            onClick = { change((value + input.step).coerceAtMost(input.max)) },
            enabled = !locked && value < input.max,
        ) { Icon(painterResource(R.drawable.ic_add), stringResource(R.string.situation_more, input.label)) }
    }
}

@Composable
private fun Ledger(
    scene: Situation,
    marked: Int?,
    run: SituationRun.Ended? = null,
    twist: Situation.Twist? = null,
    ghost: SituationRun.Ended? = null,
) {
    val view = scene.view
    val fact = scene.facts.first { it.id == view.fact }
    val unit = if (run == null) fact.unit else scene.quantities.first { it.id == view.quantity }.unit
    val values =
        run?.trace?.map { it.values.getValue(view.quantity) }
            ?: scene.turns.indices.map { turn -> (twist?.facts?.get(view.fact) ?: fact.value).atTurn(turn) }
    val locale = currentLocale()
    val shortfall = if (run == null) null else scene.readings.find { it.quantity == view.quantity && it.negative != null }

    fun text(value: Double): String {
        shortfall?.negative?.takeIf { value < 0 }?.let { return it.replace("{value}", unit.format(-value, locale)) }
        val amount = if (unit.kind == "money") value / 10.0.pow(unit.minorDigits) else value
        return NumberFormat.getInstance(locale).apply { maximumFractionDigits = 2 }.format(amount)
    }
    val earlier = ghost?.trace.orEmpty().map { it.values.getValue(view.quantity) }
    val all = values + earlier
    val highest = all.max().coerceAtLeast(0.0)
    val lowest = all.min().coerceAtMost(0.0)
    val range = (highest - lowest).coerceAtLeast(1.0)
    val above = LEDGER_HEIGHT * highest / range
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    val bar = MaterialTheme.colorScheme.surfaceContainerHigh
    val warning = MaterialTheme.zoonk.warning
    val axis = MaterialTheme.colorScheme.outlineVariant
    val small = MaterialTheme.typography.bodySmall.withTabularFigures()
    Text(if (run == null) view.factLabel else view.quantityLabel, color = muted, style = MaterialTheme.typography.bodySmall)
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        values.forEachIndexed { i, value ->
            Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                val was = earlier.getOrNull(i) ?: value

                fun height(amount: Double) = LEDGER_HEIGHT * abs(amount) / range
                Box(
                    Modifier.fillMaxWidth().height((LEDGER_HEIGHT + LEDGER_VALUE_ROOM).dp).drawBehind {
                        val zero = (LEDGER_VALUE_ROOM + above).dp.toPx()
                        drawLine(axis, Offset(0f, zero), Offset(size.width, zero), 1.dp.toPx())

                        fun drawBar(
                            amount: Double,
                            outline: Boolean,
                        ) {
                            if (amount == 0.0) return
                            val h = height(amount).dp.toPx()
                            val top = Offset(4.dp.toPx(), if (amount > 0) zero - h else zero)
                            val bounds = Size((size.width - 8.dp.toPx()).coerceAtLeast(0f), h)
                            val radius = CornerRadius(6.dp.toPx())
                            if (outline) {
                                val dash = PathEffect.dashPathEffect(floatArrayOf(4.dp.toPx(), 3.dp.toPx()))
                                drawRoundRect(muted.copy(alpha = 0.4f), top, bounds, radius, style = Stroke(1.dp.toPx(), pathEffect = dash))
                            } else {
                                drawRoundRect(if (amount < 0) warning else bar, top, bounds, radius)
                            }
                        }
                        if (was != value) drawBar(was, outline = true)
                        drawBar(value, outline = false)
                    },
                    contentAlignment = Alignment.TopCenter,
                ) {
                    if (value >= 0) {
                        Text(text(value), Modifier.padding(top = (above - height(maxOf(value, was))).dp), color = muted, style = small)
                    }
                }
                if (lowest < 0) {
                    Text(
                        if (value < 0) text(value) else "",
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
