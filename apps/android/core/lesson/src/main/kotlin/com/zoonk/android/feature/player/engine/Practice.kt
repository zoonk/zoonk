package com.zoonk.android.feature.player.engine

import com.zoonk.android.feature.activities.answersOnTouch
import com.zoonk.android.feature.activities.code.isRevealed
import com.zoonk.android.feature.activities.controls
import com.zoonk.android.feature.activities.isShownFirst
import com.zoonk.android.feature.activities.numericValue
import com.zoonk.android.feature.activities.usesControls
import com.zoonk.android.feature.player.model.ActivityAnswer
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.steps.renderer
import com.zoonk.api.ApiRequestJson
import com.zoonk.api.models.ActivityCheck
import com.zoonk.api.models.ActivityExpected
import com.zoonk.api.models.PracticeDraft
import kotlin.math.abs

val LessonStep.practice get() = (content as? StepContent.Activity)?.frame?.practice

/** Whether half-made work on it is kept with the learner's place: a practice, and the lesson's endings. */
val LessonStep.keepsWork get() = practice != null || isDrawnBoard

val LessonStep.exploration get() = (content as? StepContent.Activity)?.frame?.check is ActivityCheck.ActivityCheckExploreValue

/** One touch is the whole answer there and is checked at once, so one still unchecked is a miss, never an answer to come back to. */
val LessonStep.answersOnTouch get() = (content as? StepContent.Activity)?.answersOnTouch == true

val LessonPlayerState.practiceRound get() = if (queue.indexOf(currentStep?.id) == position) 0L else 1L

val LessonPlayerState.bridge: Boolean get() {
    val step = currentStep ?: return false
    val task = step.content as? StepContent.Activity ?: return false
    return step.practice != null && task.isShownFirst && !notebook && original == null && phase == LessonPhase.Playing &&
        practiceRound == 0L && step.id !in startedPractices
}

fun StepContent.Activity.practiceValue(answer: ActivityAnswer?): Double? {
    val numeric = (frame.check as? ActivityCheck.ActivityCheckNumericValue)?.value ?: return null
    if (!frame.usesControls) return answer.numericValue
    val inputs = answer.controls ?: if (answer == null) emptyMap() else return null
    if (answer != null && inputs.isEmpty()) return null
    return frame.renderer
        ?.practice
        ?.numeric
        ?.invoke(content, inputs, numeric.output)
}

fun LessonStep.retryAnswer(
    answer: LessonAnswer?,
    expected: ActivityExpected?,
): LessonAnswer? {
    val task = content as? StepContent.Activity ?: return null
    val given = (answer as? LessonAnswer.Activity)?.answer ?: return null
    return task.frame.renderer
        ?.practice
        ?.retry
        ?.invoke(task.content, given)
        ?.let(LessonAnswer::Activity)
}

internal fun StepContent.Activity.distance(answer: ActivityAnswer?): Double {
    frame.renderer
        ?.practice
        ?.read
        ?.invoke(this, answer)
        ?.let { return it.distance }
    val check = (frame.check as? ActivityCheck.ActivityCheckNumericValue)?.value ?: return Double.POSITIVE_INFINITY
    return practiceValue(answer)?.let { abs(it - check.answer) } ?: Double.POSITIVE_INFINITY
}

fun LessonStep.practiceReady(answer: LessonAnswer?): Boolean {
    val task = content as? StepContent.Activity ?: return true
    val value = (answer as? LessonAnswer.Activity)?.answer ?: return false
    if (value.isRevealed) return !exploration
    task.frame.renderer
        ?.practice
        ?.read
        ?.invoke(task, value)
        ?.let { return it.ready }
    return task.frame.check !is ActivityCheck.ActivityCheckNumericValue || task.practiceValue(value) != null
}

fun LessonPlayerState.editPractice(
    key: String,
    value: String,
): LessonPlayerState {
    val step = currentStep ?: return this
    if (!step.keepsWork || phase != LessonPhase.Playing || bridge) return this
    if (practiceWork[key] == value) return this
    return copy(practiceWork = practiceWork + (key to value))
}

fun LessonPlayerState.nextDraft(previous: PracticeDraft?): PracticeDraft? {
    val step = currentStep ?: return null
    if (!step.keepsWork || bridge || phase != LessonPhase.Playing) return null
    val answer = (answers[step.id] as? LessonAnswer.Activity)?.answer
    if (answer.isRevealed) return null
    val draft = PracticeDraft(answer, (previous?.revision ?: 0) + 1, (revealed[step.id] ?: 0).toLong(), practiceWork)
    return draft.takeIf { ApiRequestJson.encodeToString(PracticeDraft.serializer(), it).encodeToByteArray().size <= 49_152 }
}

fun LessonPlayerState.restorePractice(draft: PracticeDraft?): LessonPlayerState {
    val step = currentStep ?: return this
    if (!step.keepsWork || phase != LessonPhase.Playing) return this
    val hints = step.practice?.hints.orEmpty()
    val shown = draft?.shown?.toInt()?.coerceIn(0, hints.size) ?: 0
    val answer = draft?.answer?.takeUnless { step.answersOnTouch }
    return copy(
        startedPractices = startedPractices + step.id,
        practiceWork = draft?.work.orEmpty(),
        answers = answer?.let { answers + (step.id to LessonAnswer.Activity(it)) } ?: answers,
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
