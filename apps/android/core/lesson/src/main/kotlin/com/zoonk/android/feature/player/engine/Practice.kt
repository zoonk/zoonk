package com.zoonk.android.feature.player.engine

import com.zoonk.android.feature.activities.code.isRevealed
import com.zoonk.android.feature.activities.complete
import com.zoonk.android.feature.activities.controls
import com.zoonk.android.feature.activities.geometry.UnitCircleAngle
import com.zoonk.android.feature.activities.isMultiple
import com.zoonk.android.feature.activities.math.Interval
import com.zoonk.android.feature.activities.math.formulaValue
import com.zoonk.android.feature.activities.math.percentBetween
import com.zoonk.android.feature.activities.numericValue
import com.zoonk.android.feature.activities.remaining
import com.zoonk.android.feature.activities.usesControls
import com.zoonk.android.feature.player.model.ActivityAnswer
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.api.ApiRequestJson
import com.zoonk.api.models.ActivityCheck
import com.zoonk.api.models.LessonPlace
import com.zoonk.api.models.PracticeDraft
import com.zoonk.api.models.TutorActivityFormulaModelFieldsVariablesInner.Control
import kotlin.math.abs
import com.zoonk.api.models.PlayableLibraryStepActivityContent as Canvas

val LessonStep.practice get() = (content as? StepContent.Activity)?.frame?.practice
val LessonStep.exploration get() = (content as? StepContent.Activity)?.frame?.check is ActivityCheck.ActivityCheckExploreValue

val LessonPlayerState.practiceRound get() = if (queue.indexOf(currentStep?.id) == position) 0L else 1L

val LessonPlayerState.bridge: Boolean get() {
    val step = currentStep ?: return false
    return step.practice != null && !notebook && original == null && phase == LessonPhase.Playing &&
        practiceRound == 0L && step.id !in startedPractices
}

fun StepContent.Activity.practiceValue(answer: ActivityAnswer?): Double? {
    val numeric = (frame.check as? ActivityCheck.ActivityCheckNumericValue)?.value ?: return null
    if (!frame.usesControls) return answer.numericValue
    val inputs = answer.controls ?: if (answer == null) emptyMap() else return null
    return when (val canvas = content) {
        is Canvas.PlayableLibraryStepActivityContentFormulaModelValue -> {
            val fields = canvas.value.fields
            if (answer != null &&
                inputs.keys != (fields.variables.map { it.name } + fields.events.orEmpty().map { it.name }).toSet()
            ) {
                return null
            }
            val entry = fields.variables.firstOrNull { it.control == Control.ANSWER }
            if (entry != null && answer != null) {
                val value = inputs[entry.name] ?: return null
                if (!isMultiple(value - entry.min, entry.step)) return null
            }
            formulaValue(fields, inputs, numeric.output)
        }

        is Canvas.PlayableLibraryStepActivityContentSheetValue -> {
            inputs.values.singleOrNull()
        }

        is Canvas.PlayableLibraryStepActivityContentUnitCircleValue -> {
            val fields = canvas.value.fields
            val angle = inputs["angle"] ?: fields.startAngle
            val trig = fields.show.firstOrNull { it.value == numeric.output } ?: fields.show.first()
            UnitCircleAngle.value(trig, if (fields.angleUnit.value == "degrees") angle else Math.toDegrees(angle))
        }

        is Canvas.PlayableLibraryStepActivityContentDistributionExplorerValue -> {
            val fields = canvas.value.fields
            percentBetween(fields.distribution, Interval(inputs["from"] ?: fields.handles.from, inputs["to"] ?: fields.handles.to))
        }

        else -> {
            null
        }
    }
}

internal fun StepContent.Activity.distance(answer: ActivityAnswer?): Double {
    val sheet = (content as? Canvas.PlayableLibraryStepActivityContentSheetValue)?.value
    if (sheet != null) return abs(sheet.fields.remaining(answer.controls.orEmpty()).toDouble())
    val check = (frame.check as? ActivityCheck.ActivityCheckNumericValue)?.value ?: return Double.POSITIVE_INFINITY
    return practiceValue(answer)?.let { abs(it - check.answer) } ?: Double.POSITIVE_INFINITY
}

fun LessonStep.practiceReady(answer: LessonAnswer?): Boolean {
    val task = content as? StepContent.Activity ?: return true
    val value = (answer as? LessonAnswer.Activity)?.answer ?: return false
    if (value.isRevealed) return !exploration
    val sheet = (task.content as? Canvas.PlayableLibraryStepActivityContentSheetValue)?.value
    if (sheet != null) return value.controls?.let(sheet.fields::complete) == true
    return task.frame.check !is ActivityCheck.ActivityCheckNumericValue || task.practiceValue(value) != null
}

fun LessonPlayerState.editPractice(
    key: String,
    value: String,
): LessonPlayerState {
    val step = currentStep ?: return this
    if (step.practice == null || phase != LessonPhase.Playing || bridge) return this
    if (practiceWork[key] == value) return this
    return copy(practiceWork = practiceWork + (key to value))
}

fun LessonPlayerState.nextDraft(previous: PracticeDraft?): PracticeDraft? {
    val step = currentStep ?: return null
    if (step.practice == null || bridge || phase != LessonPhase.Playing || original != null) return null
    val answer = (answers[step.id] as? LessonAnswer.Activity)?.answer
    if (answer.isRevealed) return null
    val draft = PracticeDraft(answer, (previous?.revision ?: 0) + 1, (revealed[step.id] ?: 0).toLong(), practiceWork)
    return draft.takeIf { ApiRequestJson.encodeToString(PracticeDraft.serializer(), it).encodeToByteArray().size <= 49_152 }
}

fun LessonPlayerState.restorePractice(draft: PracticeDraft?): LessonPlayerState {
    val step = currentStep ?: return this
    val practice = step.practice ?: return this
    if (phase != LessonPhase.Playing) return this
    val shown = draft?.shown?.toInt()?.coerceIn(0, practice.hints.size) ?: 0
    return copy(
        startedPractices = startedPractices + step.id,
        practiceWork = draft?.work.orEmpty(),
        answers = draft?.answer?.let { answers + (step.id to LessonAnswer.Activity(it)) } ?: answers,
        revealed = revealed + (step.id to shown),
        helped = if (shown > 0) (helped + step.id).distinct() else helped,
    )
}

fun LessonPlayerState.showHint(id: String): LessonPlayerState {
    val step = currentStep?.takeIf { it.id == id } ?: return this
    val count = step.practice?.hints?.size ?: return this
    val shown = revealed[id] ?: 0
    if (bridge || phase != LessonPhase.Playing || shown >= count) return this
    return copy(revealed = revealed + (id to shown + 1), helped = (helped + id).distinct())
}
