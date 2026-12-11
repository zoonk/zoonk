package com.zoonk.android.feature.activities.code

import com.zoonk.android.feature.activities.assignmentAnswer
import com.zoonk.android.feature.activities.jsNumberText
import com.zoonk.android.feature.player.model.ActivityAnswer
import com.zoonk.api.models.PlayableLibraryStepActivityContentCodeTracerFieldsPausesInner as Pause
import com.zoonk.api.models.PlayableLibraryStepActivityContentCodeTracerFieldsTraceInner as TraceStep
import com.zoonk.api.models.PlayableLibraryStepActivityContentCodeTracerFieldsTraceInnerValuesInnerValue as TraceValue

/** A watched variable at a step: [previous] is its value one step before, null when it had none. */
data class WatchedValue(
    val name: String,
    val value: String?,
    val previous: String?,
    val changed: Boolean,
)

internal val TraceValue.text: String
    get() =
        when (this) {
            is TraceValue.StringValue -> value
            is TraceValue.DoubleValue -> jsNumberText(value)
            is TraceValue.BooleanValue -> value.toString()
        }

private fun valueAt(
    trace: List<TraceStep>,
    name: String,
    step: Int,
): String? =
    trace
        .take(step + 1)
        .flatMap { it.propertyValues.filter { entry -> entry.name == name } }
        .lastOrNull()
        ?.value
        ?.text

/** Main's `watchedValues`: a value carries forward until a step changes it. */
internal fun watchedValues(
    step: Int,
    trace: List<TraceStep>,
    watch: List<String>,
): List<WatchedValue> =
    watch.map { name ->
        val value = if (step < 0) null else valueAt(trace, name, step)
        val previous = if (step < 1) null else valueAt(trace, name, step - 1)
        WatchedValue(name, value, previous, changed = previous != null && value != previous)
    }

/**
 * Main's `firstStep`: before the first line when that line asks a question or reads input, so the learner sees it run.
 * [readByStep] is [inputReadByStep] for the trace.
 */
internal fun firstStep(
    pauses: List<Pause>,
    input: List<String>,
    readByStep: List<Int>,
): Int {
    val asksFirst = pauses.any { it.step == 0L }
    val readsFirst = input.isNotEmpty() && (readByStep.firstOrNull() ?: 0) > 0
    return if (asksFirst || readsFirst) -1 else 0
}

/** The pause stepping forward from [step] reaches, by its index: the first one there still without a prediction. */
internal fun upcomingPause(
    pauses: List<Pause>,
    predictions: Map<String, String>,
    step: Int,
): IndexedValue<Pause>? = blockingPause(pauses, predictions, step) ?: pauses.withIndex().firstOrNull { it.value.step == step + 1L }

/** The upcoming pause while it has no prediction, which holds the learner at [step]. */
internal fun blockingPause(
    pauses: List<Pause>,
    predictions: Map<String, String>,
    step: Int,
): IndexedValue<Pause>? = pauses.withIndex().firstOrNull { it.value.step == step + 1L && it.index.toString() !in predictions }

/** Main's `tracerAnswer`: an answer once every pause has a prediction. */
internal fun tracerAnswer(
    pauses: List<Pause>,
    predictions: Map<String, String>,
): ActivityAnswer? {
    val keys = pauses.indices.map(Int::toString)
    return if (keys.all { it in predictions }) assignmentAnswer(keys.associateWith { predictions.getValue(it) }) else null
}

/** An input line at a step: read at an earlier one, read by this step's line, or still ahead. */
enum class InputLineState { Read, ReadNow, Unread }

/** Each of [lineCount] input lines at [step], from [readByStep] (how many the program has read after each step). */
internal fun inputLineStates(
    lineCount: Int,
    readByStep: List<Int>,
    step: Int,
): List<InputLineState> {
    val before = readByStep.getOrNull(step - 1) ?: 0
    val now = readByStep.getOrNull(step) ?: 0
    return List(lineCount) { index ->
        when {
            index < before -> InputLineState.Read
            index < now -> InputLineState.ReadNow
            else -> InputLineState.Unread
        }
    }
}
