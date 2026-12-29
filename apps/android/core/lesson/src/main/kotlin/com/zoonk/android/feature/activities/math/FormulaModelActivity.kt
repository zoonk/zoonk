package com.zoonk.android.feature.activities.math

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.absolutePadding
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.activities.ActivityCanvas
import com.zoonk.android.feature.activities.ActivityCanvasLabel
import com.zoonk.android.feature.activities.ActivityLegendItem
import com.zoonk.android.feature.activities.ActivityPhase
import com.zoonk.android.feature.activities.ActivityPlot
import com.zoonk.android.feature.activities.ActivityProps
import com.zoonk.android.feature.activities.ActivityReadout
import com.zoonk.android.feature.activities.ActivityRenderer
import com.zoonk.android.feature.activities.ActivitySelectGrid
import com.zoonk.android.feature.activities.ActivitySlider
import com.zoonk.android.feature.activities.ActivityStepper
import com.zoonk.android.feature.activities.ActivityTile
import com.zoonk.android.feature.activities.LocalShowsHand
import com.zoonk.android.feature.activities.PLOT_RIGHT
import com.zoonk.android.feature.activities.PracticeTool
import com.zoonk.android.feature.activities.ReportWork
import com.zoonk.android.feature.activities.SnapRange
import com.zoonk.android.feature.activities.controlAnswer
import com.zoonk.android.feature.activities.controls
import com.zoonk.android.feature.activities.isMultiple
import com.zoonk.android.feature.activities.numericAnswer
import com.zoonk.android.feature.activities.numericValue
import com.zoonk.android.feature.activities.plotStart
import com.zoonk.android.feature.activities.restoredWork
import com.zoonk.android.feature.questions.Answer
import com.zoonk.android.feature.questions.NumericAnswerField
import com.zoonk.android.feature.questions.NumericUnit
import com.zoonk.android.ui.components.Switch
import com.zoonk.android.ui.components.niceTicks
import com.zoonk.android.ui.components.unitBeforeNumber
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatAmount
import com.zoonk.android.ui.format.formatList
import com.zoonk.android.ui.format.joinSentences
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.ActivityReadings
import com.zoonk.api.models.PlayableLibraryStepActivityContentFormulaModel
import com.zoonk.api.models.PlayableLibraryStepActivityContentFormulaModelFieldsVariablesInner.Control
import java.util.Locale
import kotlin.math.abs
import com.zoonk.api.models.ActivityCheck.ActivityCheckChoiceValue as ChoiceCheckValue
import com.zoonk.api.models.ActivityCheck.ActivityCheckNumericValue as NumericCheckValue
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentFormulaModelValue as FormulaModelContent

private val FormulaFields.entry get() = variables.firstOrNull { it.control == Control.ANSWER }

private fun ModelVariable.accepts(value: Double) = value in min..max && isMultiple(value - min, step)

val formulaModelRenderer =
    ActivityRenderer(
        practice =
            PracticeTool(
                numeric = { content, inputs, output ->
                    val fields = (content as FormulaModelContent).value.fields
                    val names = fields.variables.map { it.name } + fields.events.orEmpty().map { it.name }
                    val entry = fields.entry
                    if (inputs.isNotEmpty() &&
                        (inputs.keys != names.toSet() || (entry != null && !entry.accepts(inputs.getValue(entry.name))))
                    ) {
                        null
                    } else if (entry != null) {
                        inputs[entry.name]
                    } else {
                        formulaValue(fields, inputs, output)
                    }
                },
            ),
        numericQuestionAsTitle = { (it as FormulaModelContent).value.fields.entry != null },
        canvas = { FormulaModelActivity(it) },
    )

private class Readout(
    val output: ModelOutput,
    val isPrimary: Boolean,
    val value: String,
    val note: String?,
)

@Composable
private fun FormulaModelActivity(props: ActivityProps) {
    val content = (props.content as FormulaModelContent).value
    val asked =
        when (val check = content.check) {
            is NumericCheckValue -> check.value.output
            is ChoiceCheckValue -> check.value.output
            else -> null
        }
    val charted = chartedOutput(content.fields, asked) ?: return
    val axis = chartAxis(content.fields) ?: return
    FormulaModelBoard(content, props, axis, charted)
}

@Composable
private fun FormulaModelBoard(
    content: PlayableLibraryStepActivityContentFormulaModel,
    props: ActivityProps,
    axis: ModelVariable,
    charted: ModelOutput,
) {
    val fields = content.fields
    val numeric = (content.check as? NumericCheckValue)?.value
    val locale = currentLocale()
    // A checked model with nothing kept starts at the check's inputs, which puts the expected point on the drawn curve
    // (main's `startingModel`). Before Check it never does: those inputs would read out the expected value.
    val setup = (props.readings as? ActivityReadings.SetupReadingsValue)?.value
    val answered =
        setup?.inputs?.associate { it.name to it.`value` } ?: props.answer.controls ?: numeric
            ?.inputs
            ?.takeIf { props.isChecked }
            .orEmpty()
            .associate { it.name to it.`value` }
    val saved = restoredWork("local") { emptyMap<String, ModelValues>() }
    var localSliders by rememberSaveable {
        mutableStateOf(
            startingValues(fields.variables).mapValues { (name, start) ->
                answered[name] ?: saved["sliders"]?.get(name) ?: start
            },
        )
    }
    var localEvents by rememberSaveable {
        mutableStateOf(
            eventsOff(fields).mapValues { (name, off) ->
                answered[name]
                    ?: saved["events"]?.get(name)
                    ?: off
            },
        )
    }
    val controlled = content.practice != null && numeric != null
    if (!controlled) ReportWork("local", mapOf("sliders" to localSliders, "events" to localEvents))
    val entry = fields.entry
    val graded = props.isCorrect?.takeIf { props.isChecked && controlled && entry == null }
    val readingColor =
        when (graded) {
            true -> MaterialTheme.colorScheme.onTertiaryContainer
            false -> MaterialTheme.colorScheme.error
            null -> MaterialTheme.zoonk.vizAccent
        }
    val sliders =
        if (controlled) {
            startingValues(fields.variables).mapValues { (k, v) -> if (k == entry?.name) v else answered[k] ?: v }
        } else {
            localSliders
        }
    val events = if (controlled) eventsOff(fields).mapValues { (k, v) -> answered[k] ?: v } else localEvents
    val askedOutput = numeric?.let { askedOutputId(fields, it.output) }
    val places = props.roundedAnswer?.places?.toInt()
    val view = remember(sliders, events, places) { modelView(fields, axis, charted, sliders, events, askedOutput, places) }
    val formatOutput = { output: ModelOutput, value: Double? ->
        output.states?.firstOrNull { it.`value` == value }?.label
            ?: value
                ?.let {
                    formatAmount(it, locale, output.unit, maximumFractionDigits = places.takeIf { output.id == askedOutput })
                }.orEmpty()
    }
    val formatX = { value: Double -> formatAmount(value, locale, axis.unit) }
    val readouts = readouts(charted, view, formatOutput).filterNot { fields.setup != null || (entry != null && it.isPrimary) }
    val update = { nextSliders: ModelValues, nextEvents: ModelValues ->
        localSliders = nextSliders
        localEvents = nextEvents
        if (numeric != null && content.practice != null) {
            val inputs = nextSliders + nextEvents
            val positions = if (entry == null) inputs else (inputs - entry.name) + answered.filterKeys { it == entry.name }
            props.onAnswerChange(controlAnswer(positions))
        } else if (numeric != null) {
            props.onAnswerChange(formulaValue(fields, nextSliders + nextEvents, numeric.output)?.let(::numericAnswer))
        }
    }
    val compared = view.compared?.let { (x, y) -> formatX(x) to formatOutput(charted, y) }

    val shapes = fields.shapes
    // The value to reach, when moving the controls there is the whole answer.
    val goal =
        numeric?.answer?.takeIf {
            controlled && entry == null && props.phase == ActivityPhase.Answering && numeric.inputs != null && askedOutput == charted.id
        }
    ActivityCanvas(description = description(fields, axis, charted, view, readouts, compared)) {
        // In a practice the problem is right above, and it already says what this is.
        fields.title?.takeIf { content.practice == null }?.let { ActivityCanvasLabel(it) }
        if (!fields.events.isNullOrEmpty()) {
            ModelEvents(fields, events, disabled = props.isLocked) { name ->
                update(sliders, events + (name to if (events[name] == 1.0) 0.0 else 1.0))
            }
        }
        if (readouts.isNotEmpty()) {
            BoxWithConstraints {
                val columns = if (readouts.size == 1 || (fields.shapes == null && maxWidth < 400.dp)) 1 else 2
                OutputReadouts(readouts, columns, readingColor, hasEvents = !fields.events.isNullOrEmpty())
            }
        }
        val left =
            if (shapes != null) {
                ModelShapes(shapes.items, sliders + events, setup, graded)
                null
            } else {
                val ticks = niceTicks(view.yDomain, Y_TICKS)
                val short = ticks.any { formatAmount(it, locale, charted.unit).length > 8 }
                val formatY = { tick: Double -> formatAmount(tick, locale, charted.unit, compact = short) }
                val inset = plotStart(ticks.map(formatY))
                FormulaChart(
                    practice = controlled,
                    compared = compared?.second,
                    readingColor = readingColor,
                    ticks = ticks,
                    formatY = formatY,
                    axis = axis,
                    charted = charted,
                    view = view,
                    expected =
                        when {
                            numeric == null || !props.isChecked -> {
                                null
                            }

                            controlled -> {
                                remember(axis, charted, sliders, events, numeric, places, graded) {
                                    practiceTarget(axis, charted, sliders + events, numeric, places, graded)
                                }?.let { (x, y) -> AnswerPoint(x, y, formatOutput(charted, y)) }
                            }

                            else -> {
                                props.expected.numericValue?.let { y ->
                                    AnswerPoint(
                                        x = answerX(numeric.inputs, axis),
                                        y = numeric.answer,
                                        label = formatAmount(y, locale, charted.unit ?: numeric.unit, maximumFractionDigits = places),
                                    )
                                }
                            }
                        },
                    formatX = formatX,
                    goal = goal?.let { it to formatOutput(charted, it) },
                )
                inset
            }
        Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
            val drives = formatOutput(charted, view.chartedNow)
            fields.variables.forEach { variable ->
                val value = sliders[variable.name] ?: variable.initial
                val formatInput = { input: Double -> formatAmount(input, locale, variable.unit) }
                val choices = variable.choices
                val change = { next: Double -> update(sliders + (variable.name to next), events) }
                if (choices != null) {
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text(variable.label, style = MaterialTheme.typography.titleSmall)
                        ActivitySelectGrid(choices, label = variable.label, columns = if (choices.size == 3) 3 else 2) { choice ->
                            ActivityTile(
                                picked = choice.`value` == value,
                                result = null,
                                onClick = { change(choice.`value`) },
                                enabled = !props.isLocked && !props.preview,
                                role = Role.RadioButton,
                            ) { Text(choice.label) }
                        }
                    }
                    return@forEach
                }
                if (variable.control == Control.ANSWER) return@forEach
                if (variable.control == Control.STEPPER) {
                    val enabled = !props.isLocked && !props.preview
                    Row(
                        Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(variable.label, Modifier.weight(1f), style = MaterialTheme.typography.titleSmall)
                        ActivityStepper(
                            variable.label,
                            formatInput(value),
                            decrease =
                                if (enabled && value > variable.min) {
                                    { change(value - variable.step) }
                                } else {
                                    null
                                },
                            increase =
                                if (enabled && value < variable.max) {
                                    { change(value + variable.step) }
                                } else {
                                    null
                                },
                        )
                    }
                    return@forEach
                }
                val start =
                    formatInput(
                        if (view.baseline?.kind == BaselineKind.WhatIf ||
                            content.practice != null
                        ) {
                            value
                        } else {
                            variable.initial
                        },
                    )
                val current = formatInput(value)
                val reading = if (start == current) current else "$start → $current"
                ActivitySlider(
                    trackModifier =
                        if (left != null && variable.name == axis.name) {
                            Modifier.absolutePadding(
                                left = left - 2.dp,
                                right = PLOT_RIGHT - 2.dp,
                            )
                        } else {
                            Modifier
                        },
                    label = variable.label,
                    range = SnapRange(variable.min, variable.max, variable.step),
                    value = value,
                    valueLabel = reading,
                    valueText =
                        if (entry == null && fields.setup == null) {
                            stringResource(R.string.activities_math_formula_slider_value, reading, charted.label, drives)
                        } else {
                            reading
                        },
                    onValueChange = change,
                    disabled = props.isLocked,
                    showsHand = LocalShowsHand.current && goal != null && variable == fields.variables.firstOrNull(),
                ) {
                    if (left == null || variable.name != axis.name) {
                        Row(Modifier.fillMaxWidth()) {
                            SliderEnd(formatInput(variable.min))
                            Spacer(Modifier.weight(1f))
                            SliderEnd(formatInput(variable.max))
                        }
                    }
                }
            }
            if (entry != null) {
                val other = (sliders + events) - entry.name
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(entry.label, style = MaterialTheme.typography.titleSmall)
                    NumericAnswerField(
                        entry = null,
                        unit =
                            entry.unit?.let {
                                val before = unitBeforeNumber(it, locale)
                                val position = if (before) NumericUnit.Position.Prefix else NumericUnit.Position.Suffix
                                NumericUnit(position, it)
                            },
                        question = entry.label,
                        initialValue = answered[entry.name],
                        enabled = !props.isLocked && !props.preview,
                        mark = null,
                        onAnswer = { typed ->
                            val value = (typed as? Answer.Numeric)?.value
                            props.onAnswerChange(controlAnswer(if (value == null) other else other + (entry.name to value)))
                        },
                        onSubmit = { typed ->
                            val value = (typed as Answer.Numeric).value
                            if (entry.accepts(value)) {
                                props.onComplete(controlAnswer(other + (entry.name to value)))
                            }
                        },
                    )
                    val typed = answered[entry.name]
                    if (typed != null && !entry.accepts(typed)) {
                        val from = formatAmount(entry.min, locale)
                        val next = formatAmount(entry.min + entry.step, locale)
                        val to = formatAmount(entry.max, locale)
                        Text(
                            "$from, $next, …, $to",
                            color = MaterialTheme.colorScheme.error,
                            style = MaterialTheme.typography.bodySmall,
                        )
                    }
                }
            }
        }
        if (shapes == null) {
            view.baseline?.let { ModelLegend(it.kind, view.activeLabels) }
        }
    }
}

@Composable
private fun readouts(
    charted: ModelOutput,
    view: ModelView,
    formatOutput: (ModelOutput, Double?) -> String,
): List<Readout> =
    view.readouts.map { (output, value, before) ->
        val reading = formatOutput(output, value)
        val prior = before?.takeIf { output.states == null && value != null }?.let { formatOutput(output, it) }
        val note = if (prior != null && prior != reading) stringResource(R.string.activities_math_formula_before, prior) else null
        Readout(output, output.id == charted.id, reading, note)
    }

private fun formatChange(
    change: Change,
    locale: Locale,
    unit: String?,
): String = formatAmount(change.amount, locale, unit, maximumFractionDigits = change.digits, signed = true)

@Composable
private fun description(
    fields: FormulaFields,
    axis: ModelVariable,
    charted: ModelOutput,
    view: ModelView,
    readouts: List<Readout>,
    compared: Pair<String, String>?,
): String =
    listOfNotNull(
        fields.shapes?.alt ?: stringResource(R.string.activities_math_formula_description, charted.label, axis.label),
        when {
            fields.events.isNullOrEmpty() -> null
            view.activeLabels.isEmpty() -> stringResource(R.string.activities_math_formula_no_what_ifs)
            else -> stringResource(R.string.activities_math_formula_what_ifs_on, formatList(view.activeLabels, currentLocale()))
        },
        *readouts
            .map {
                if (it.note == null) {
                    stringResource(R.string.activities_math_formula_readout, it.output.label, it.value)
                } else {
                    stringResource(R.string.activities_math_formula_readout_note, it.output.label, it.value, it.note)
                }
            }.toTypedArray(),
        compared?.let { (x, y) -> stringResource(R.string.activities_math_formula_comparison, x, y) },
    ).joinSentences()

@Composable
private fun ModelEvents(
    fields: FormulaFields,
    events: ModelValues,
    disabled: Boolean,
    onToggle: (String) -> Unit,
) {
    val label = stringResource(R.string.activities_math_formula_what_if_events)
    FlowRow(
        Modifier.semantics { contentDescription = label },
        horizontalArrangement = Arrangement.spacedBy(24.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        fields.events.orEmpty().forEach { event ->
            val on = events[event.name] == 1.0
            Row(
                modifier =
                    Modifier
                        .toggleable(value = on, enabled = !disabled, role = Role.Switch, onValueChange = { onToggle(event.name) })
                        .heightIn(min = 48.dp),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(event.label, Modifier.weight(1f, fill = false), style = MaterialTheme.typography.titleSmall)
                Switch(checked = on, onCheckedChange = null, enabled = !disabled)
            }
        }
    }
}

@Composable
private fun OutputReadouts(
    readouts: List<Readout>,
    columns: Int,
    readingColor: Color,
    hasEvents: Boolean,
) {
    Column(Modifier.clearAndSetSemantics {}, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        readouts.chunked(columns).forEach { row ->
            Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                row.forEach { readout ->
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                            if (readout.isPrimary && readouts.size > 1) {
                                val accent = MaterialTheme.zoonk.vizAccent
                                Canvas(Modifier.size(width = 16.dp, height = 8.dp)) {
                                    drawLine(accent, Offset(0f, center.y), Offset(size.width, center.y), 2.dp.toPx())
                                }
                            }
                            Text(
                                readout.output.label,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                style = MaterialTheme.typography.bodyMedium,
                            )
                        }
                        ActivityReadout(
                            readout.value,
                            color = if (readout.isPrimary) readingColor else MaterialTheme.colorScheme.onSurface,
                        )
                        if (hasEvents && readout.output.states == null) {
                            Text(
                                readout.note ?: "\u00A0",
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                style = MaterialTheme.typography.labelMedium.withTabularFigures(),
                            )
                        }
                    }
                }
                repeat(columns - row.size) { Spacer(Modifier.weight(1f)) }
            }
        }
    }
}

private data class AnswerPoint(
    val x: Double,
    val y: Double,
    val label: String,
)

/** Main's `ActivityFormulaChart`: the plotted output across the axis slider, with its start or before curve dashed and the change between them. */
@Composable
private fun FormulaChart(
    practice: Boolean,
    compared: String?,
    readingColor: Color,
    ticks: List<Double>,
    formatY: (Double) -> String,
    axis: ModelVariable,
    charted: ModelOutput,
    view: ModelView,
    expected: AnswerPoint?,
    formatX: (Double) -> String,
    goal: Pair<Double, String>?,
) {
    val locale = currentLocale()
    val accent = MaterialTheme.zoonk.vizAccent
    val soft = MaterialTheme.zoonk.vizAccentSoft
    val highlight = MaterialTheme.zoonk.vizHighlight
    val deltaText = MaterialTheme.zoonk.vizHighlightText
    val comparedText = MaterialTheme.zoonk.vizAccentText
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    val ring = MaterialTheme.colorScheme.surface
    val right = MaterialTheme.colorScheme.onTertiaryContainer
    val delta = view.delta?.let { formatChange(it, locale, charted.unit) }
    val before = view.chartedBefore
    val now = view.chartedNow
    val density = LocalDensity.current
    val minDelta = with(density) { MIN_DELTA.toPx() }

    ActivityPlot(
        xDomain = axis.min..axis.max,
        yDomain = view.yDomain,
        yTicks = ticks,
        xTicks = listOf(axis.min, axis.max),
        formatY = formatY,
        formatX = formatX,
        area = (if (practice) 62.dp else CHART_AREA) * density.fontScale.coerceIn(1f, MAX_CHART_GROWTH),
    ) {
        // The earlier curve stays in sight over the filled area under the current one.
        if (view.yDomain.start >= 0) area(view.current, soft)
        goal?.let { (value, label) -> goal(label, value, highlight, deltaText, halo = ring) }
        view.baselineCurve?.let { line(it, muted, width = 2.dp, dash = BASELINE_DASH) }
        line(view.current, accent)
        val curves = listOfNotNull(view.current, view.baselineCurve)
        if (before != null && now != null && delta != null && abs(at(view.x, before).y - at(view.x, now).y) >= minDelta) {
            line(listOf(view.x to before, view.x to now), highlight, width = 1.5.dp, dash = 3.dp)
            // Once checked, the right answer's label takes the change label's place; the readouts still say it.
            if (expected == null) label(delta, view.x, maxOf(before, now), deltaText, halo = ring, avoid = curves)
        }
        before?.let { dot(view.x, it, ring, muted, radius = MARK_INNER) }
        view.compared?.let { (x, y) -> dot(x, y, soft, accent, radius = MARK_INNER) }
        now?.let {
            guide(view.x, it, readingColor.copy(alpha = GUIDE_ALPHA))
            dot(view.x, it, readingColor, ring, radius = CURRENT_INNER)
        }
        expected?.let { (x, y, label) ->
            dot(x, y, right, ring, radius = EXPECTED_INNER)
            label(label, x, y, right, halo = ring, avoid = curves)
        }
        view.compared?.let { (x, y) ->
            if (compared != null && x != view.x && x != expected?.x) {
                label(compared, x, y, comparedText, halo = ring, avoid = curves)
            }
        }
    }
}

@Composable
private fun ModelLegend(
    kind: BaselineKind,
    activeLabels: List<String>,
) {
    val accent = MaterialTheme.zoonk.vizAccent
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    FlowRow(
        Modifier.clearAndSetSemantics {
        },
        horizontalArrangement = Arrangement.spacedBy(16.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        ActivityLegendItem(
            if (kind ==
                BaselineKind.WhatIf
            ) {
                formatList(activeLabels, currentLocale())
            } else {
                stringResource(R.string.activities_math_formula_now)
            },
        ) {
            Canvas(LEGEND_LINE) { drawLine(accent, Offset(0f, center.y), Offset(size.width, center.y), 2.dp.toPx()) }
        }
        ActivityLegendItem(
            stringResource(
                if (kind ==
                    BaselineKind.WhatIf
                ) {
                    R.string.activities_math_formula_before_curve
                } else {
                    R.string.activities_math_formula_at_start
                },
            ),
        ) {
            Canvas(LEGEND_LINE) {
                val dash = 3.dp.toPx()
                drawLine(
                    muted,
                    Offset(0f, center.y),
                    Offset(size.width, center.y),
                    2.dp.toPx(),
                    pathEffect = PathEffect.dashPathEffect(floatArrayOf(dash, dash)),
                )
            }
        }
    }
}

@Composable
private fun SliderEnd(text: String) {
    Text(text, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.labelSmall.withTabularFigures())
}

private val LEGEND_LINE = Modifier.size(width = 16.dp, height = 8.dp)
private const val Y_TICKS = 3
private const val GUIDE_ALPHA = 0.4f
private val CHART_AREA = 132.dp
private const val MAX_CHART_GROWTH = 1.5f
private val BASELINE_DASH = 5.dp
private val MIN_DELTA = 12.dp
private val MARK_INNER = 3.25.dp
private val EXPECTED_INNER = 7.dp
private val CURRENT_INNER = 4.75.dp
