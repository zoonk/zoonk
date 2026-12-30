package com.zoonk.android.feature.activities.math

import com.zoonk.android.feature.activities.ActivityExpression
import com.zoonk.android.feature.activities.SnapRange
import com.zoonk.android.feature.activities.code.withinTolerance
import com.zoonk.android.feature.activities.sliderStop
import com.zoonk.android.feature.activities.sliderStops
import com.zoonk.android.feature.activities.sliderValue
import com.zoonk.android.feature.player.model.NumericCheck
import com.zoonk.android.ui.components.niceDomain
import com.zoonk.android.ui.format.displayDigits
import com.zoonk.android.ui.format.roundForDisplay
import com.zoonk.api.models.ActivityNamedValue
import com.zoonk.api.models.PlayableLibraryStepActivityContentFormulaModelFields
import com.zoonk.api.models.PlayableLibraryStepActivityContentFormulaModelFieldsOutputsInner
import com.zoonk.api.models.PlayableLibraryStepActivityContentFormulaModelFieldsVariablesInner
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min

internal typealias FormulaFields = PlayableLibraryStepActivityContentFormulaModelFields
internal typealias ModelOutput = PlayableLibraryStepActivityContentFormulaModelFieldsOutputsInner
internal typealias ModelVariable = PlayableLibraryStepActivityContentFormulaModelFieldsVariablesInner
internal typealias ModelValues = Map<String, Double>
internal typealias PlotPoints = List<Pair<Double, Double>>

internal enum class BaselineKind { Start, WhatIf }

internal data class Baseline(
    val kind: BaselineKind,
    val values: ModelValues,
)

/** Main's `Change`: how far a readout moved, with the decimals both readouts show and never fewer than its own size needs. */
internal data class Change(
    val amount: Double,
    val digits: Int,
)

internal data class ModelReadout(
    val output: ModelOutput,
    val value: Double?,
    val before: Double?,
)

/** Main's `ModelView`: what the chart, the readouts and the text alternative show for the sliders and what-ifs. */
internal data class ModelView(
    val activeLabels: List<String>,
    val baseline: Baseline?,
    val baselineCurve: PlotPoints?,
    val chartedBefore: Double?,
    val chartedNow: Double?,
    val compared: Pair<Double, Double>?,
    val current: PlotPoints,
    val delta: Change?,
    val readouts: List<ModelReadout>,
    val x: Double,
    val yDomain: ClosedFloatingPointRange<Double>,
)

/** Where a numeric check's answer sits on the chart's x axis: a repeated input takes its last value, as core reads it. */
internal fun answerX(
    inputs: List<ActivityNamedValue>?,
    axis: ModelVariable,
): Double = inputs?.lastOrNull { it.name == axis.name }?.`value` ?: axis.initial

internal fun practiceTarget(
    axis: ModelVariable,
    charted: ModelOutput,
    values: ModelValues,
    check: NumericCheck,
    places: Int?,
    isCorrect: Boolean?,
): Pair<Double, Double>? {
    if (isCorrect != false) return null
    val range = SnapRange(axis.min, axis.max, axis.step)
    val near = sliderStop(values.getValue(axis.name), range)
    return (0..sliderStops(range)).sortedBy { abs(it - near) }.firstNotNullOfOrNull { stop ->
        val x = sliderValue(stop, range)
        val y = ActivityExpression.evaluate(charted.formula, values + (axis.name to x)) ?: return@firstNotNullOfOrNull null
        val reading = places?.let { roundForDisplay(y, digits = it) } ?: y
        if (withinTolerance(check.answer, check.tolerance, reading)) x to y else null
    }
}

internal fun startingValues(variables: List<ModelVariable>): ModelValues = variables.associate { it.name to it.initial }

internal fun eventsOff(fields: FormulaFields): ModelValues = fields.events.orEmpty().associate { it.name to 0.0 }

/** The output a check asks about: the one it names, else the charted one, else the first. */
internal fun askedOutputId(
    fields: FormulaFields,
    output: String?,
): String? = output ?: fields.plot?.y ?: fields.outputs.firstOrNull()?.id

/** Core's `computeOutput`: an output (the plotted one by default) with the sliders at [inputs], what-ifs off unless an input turns one on. */
internal fun formulaValue(
    fields: FormulaFields,
    inputs: ModelValues,
    output: String? = null,
): Double? {
    val id = askedOutputId(fields, output)
    val formula = fields.outputs.find { it.id == id }?.formula ?: return null
    val fixed = eventsOff(fields)
    val sliders = inputs.filterKeys { it !in fixed }
    val reachable =
        sliders.all { (name, value) -> fields.variables.find { it.name == name }?.let { value >= it.min && value <= it.max } == true }
    if (!reachable) return null
    return ActivityExpression.evaluate(formula, fixed + inputs.filterKeys { it in fixed } + startingValues(fields.variables) + sliders)
}

/** Main's `sampleFormula`: [formula] across [variable]'s range, skipping points it can't compute. */
internal fun sampleFormula(
    formula: String,
    variable: ModelVariable,
    fixed: ModelValues,
): PlotPoints =
    (0..DEFAULT_SAMPLES).mapNotNull { index ->
        val x = variable.min + (variable.max - variable.min) * index / DEFAULT_SAMPLES
        ActivityExpression.evaluate(formula, fixed + (variable.name to x))?.let { x to it }
    }

/** Every on/off mix of the what-ifs, so the y axis holds them all and stays put while they toggle. */
internal fun eventCombinations(names: List<String>): List<ModelValues> =
    names.fold(listOf(emptyMap())) { combinations, name -> combinations.flatMap { listOf(it + (name to 0.0), it + (name to 1.0)) } }

/** The plotted output: the check's own, else the plot's, else the first. */
internal fun chartedOutput(
    fields: FormulaFields,
    asked: String?,
): ModelOutput? {
    val id = asked ?: fields.plot?.y
    return fields.outputs.find { it.id == id } ?: fields.outputs.firstOrNull()
}

internal fun chartAxis(fields: FormulaFields): ModelVariable? =
    fields.variables.find { it.name == fields.plot?.x } ?: fields.variables.firstOrNull()

/** A reading shown at the answer's [places] changes by the difference of the readings as shown, so 0,2 A to 0,3 A is +0,1 A. */
private fun shownChange(
    output: ModelOutput,
    value: Double?,
    before: Double?,
    places: Int?,
): Change? {
    if (value == null || before == null) return null
    val unit = output.unit
    if (places != null) {
        val amount = roundForDisplay(roundForDisplay(value, unit, places) - roundForDisplay(before, unit, places), unit, places)
        return if (amount == 0.0) null else Change(amount, places)
    }
    val amount = roundForDisplay(value, unit) - roundForDisplay(before, unit)
    val shared = min(displayDigits(value, unit), displayDigits(before, unit))
    return if (amount == 0.0) null else Change(amount, max(displayDigits(amount, unit), shared))
}

internal fun modelView(
    fields: FormulaFields,
    axis: ModelVariable,
    charted: ModelOutput,
    sliders: ModelValues,
    events: ModelValues,
    rounded: String? = null,
    places: Int? = null,
): ModelView {
    val now = sliders + events
    val x = sliders[axis.name] ?: axis.initial
    val anyEventOn = events.values.any { it == 1.0 }
    val outputAt = { output: ModelOutput, at: ModelValues -> formulaValue(fields, at, output.id) }
    val curveAt = { values: ModelValues -> sampleFormula(charted.formula, axis, values) }
    val startWithEvents = Baseline(BaselineKind.Start, startingValues(fields.variables) + events)
    val baseline =
        when {
            anyEventOn -> Baseline(BaselineKind.WhatIf, sliders + eventsOff(fields))
            fields.variables.any { it.name != axis.name && sliders[it.name] != it.initial } -> startWithEvents
            else -> null
        }
    val baselineCurve = baseline?.let { curveAt(it.values) }
    val chartedNow = outputAt(charted, now)
    val chartedBefore = baseline?.let { outputAt(charted, it.values + (axis.name to x)) }
    val everyCurve = eventCombinations(fields.events.orEmpty().map { it.name }).map { curveAt(sliders + it) }
    val readouts =
        fields.outputs.map { output ->
            val value = outputAt(output, now)
            val before = baseline?.takeIf { it.kind == BaselineKind.WhatIf }?.let { outputAt(output, it.values) }
            ModelReadout(output, value, before)
        }
    val compared = fields.compareAt?.let { at -> outputAt(charted, now + (axis.name to at))?.let { at to it } }

    return ModelView(
        activeLabels =
            fields.events
                .orEmpty()
                .filter { events[it.name] == 1.0 }
                .map { it.label },
        baseline = baseline,
        baselineCurve = baselineCurve,
        chartedBefore = chartedBefore,
        chartedNow = chartedNow,
        compared = compared,
        current = curveAt(now),
        delta =
            if (baseline?.kind ==
                BaselineKind.WhatIf
            ) {
                shownChange(charted, chartedNow, chartedBefore, places.takeIf { charted.id == rounded })
            } else {
                null
            },
        readouts = readouts,
        x = x,
        yDomain = niceDomain((everyCurve + listOfNotNull(baselineCurve)).flatMap { curve -> curve.map { it.second } }),
    )
}

private const val DEFAULT_SAMPLES = 64
