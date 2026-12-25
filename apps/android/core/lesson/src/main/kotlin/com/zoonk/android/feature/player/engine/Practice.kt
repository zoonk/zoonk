package com.zoonk.android.feature.player.engine

import com.zoonk.android.feature.activities.assignmentAnswer
import com.zoonk.android.feature.activities.assignmentPairs
import com.zoonk.android.feature.activities.code.isRevealed
import com.zoonk.android.feature.activities.controls
import com.zoonk.android.feature.activities.numericValue
import com.zoonk.android.feature.activities.play.PLAY
import com.zoonk.android.feature.activities.usesControls
import com.zoonk.android.feature.guide.playedTurns
import com.zoonk.android.feature.player.model.ActivityAnswer
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.steps.renderer
import com.zoonk.api.ApiRequestJson
import com.zoonk.api.models.ActivityCheck
import com.zoonk.api.models.ActivityExpected
import com.zoonk.api.models.PracticeDraft

private const val SPEAK = "speak"

val LessonStep.practice get() = (content as? StepContent.Activity)?.frame?.practice
val LessonStep.exploration get() = (content as? StepContent.Activity)?.frame?.check is ActivityCheck.ActivityCheckExploreValue

val LessonPlayerState.practiceRound get() = if (queue.indexOf(currentStep?.id) == position) 0L else 1L

val LessonPlayerState.bridge: Boolean get() {
    val step = currentStep ?: return false
    return step.hasBridge && !notebook && original == null && phase == LessonPhase.Playing &&
        practiceRound == 0L && step.id !in startedPractices
}

/** An instrument's set and a sentence to say open on what they ask; every other practice opens on its first turn. */
private val LessonStep.hasBridge: Boolean
    get() = practice != null && (content as? StepContent.Activity)?.frame?.template in setOf(PLAY, SPEAK)

val LessonAnswer?.isPlayedTurns: Boolean get() = (this as? LessonAnswer.Activity)?.answer.playedTurns != null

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
    if (task.frame.template == "fillTable") {
        val correct = expected.assignmentPairs ?: return null
        return LessonAnswer.Activity(assignmentAnswer(given.assignmentPairs.orEmpty().filter { (id, value) -> correct[id] == value }))
    }
    return task.frame.renderer
        ?.practice
        ?.retry
        ?.invoke(task.content, given)
        ?.let(LessonAnswer::Activity)
}

fun LessonStep.practiceReady(answer: LessonAnswer?): Boolean {
    val task = content as? StepContent.Activity ?: return true
    val value = (answer as? LessonAnswer.Activity)?.answer ?: return false
    if (value.isRevealed) return !exploration
    if (value.playedTurns != null) return true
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
    if (step.practice == null || phase != LessonPhase.Playing || bridge) return this
    if (practiceWork[key] == value) return this
    return copy(practiceWork = practiceWork + (key to value))
}

fun LessonPlayerState.nextDraft(previous: PracticeDraft?): PracticeDraft? {
    val step = currentStep ?: return null
    if (step.practice == null || bridge || phase != LessonPhase.Playing) return null
    val answer = (answers[step.id] as? LessonAnswer.Activity)?.answer
    if (answer.isRevealed) return null
    val draft = PracticeDraft(answer, (previous?.revision ?: 0) + 1, previous?.shown ?: 0, practiceWork)
    return draft.takeIf { ApiRequestJson.encodeToString(PracticeDraft.serializer(), it).encodeToByteArray().size <= 49_152 }
}

fun LessonPlayerState.restorePractice(draft: PracticeDraft?): LessonPlayerState {
    val step = currentStep ?: return this
    if (step.practice == null || phase != LessonPhase.Playing) return this
    // Trying a tool again keeps its work: the turns aren't played twice.
    val opened = if (original == null) draft?.openFor(step.guide) else draft
    return copy(
        startedPractices = startedPractices + step.id,
        practiceWork = opened?.work.orEmpty(),
        answers = opened?.answer?.let { answers + (step.id to LessonAnswer.Activity(it)) } ?: answers,
        // An installed app can have shown a hint its practice still carries.
        helped = if ((opened?.shown ?: 0) > 0) (helped + step.id).distinct() else helped,
    )
}
