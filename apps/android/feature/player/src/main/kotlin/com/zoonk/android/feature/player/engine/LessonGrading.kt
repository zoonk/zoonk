package com.zoonk.android.feature.player.engine

import com.zoonk.android.feature.activities.assignmentPairs
import com.zoonk.android.feature.player.language.gradeListedReply
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.StepResult
import com.zoonk.api.models.ActivityCheck.ActivityCheckInteractionValue as InteractionCheckValue
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentCategorizeValue as CategorizeContent

/** A hook's guess reveals the answer whatever the pick, or with none ("I don't know yet"), with the reveal as the why. It never counts. */
fun revealGuess(
    step: LessonStep,
    optionId: String?,
): StepResult? {
    val guess = (step.content as? StepContent.Guess)?.content ?: return null
    val picked = optionId?.let { id -> guess.options.find { it.id == id } ?: return null }
    val isCorrect = picked?.isCorrect == true

    return StepResult(
        isCorrect = isCorrect,
        answerText = picked?.text,
        correctAnswer = if (isCorrect) null else guess.options.find { it.isCorrect }?.text,
        feedback = guess.reveal,
    )
}

fun gradeOnDevice(
    step: LessonStep,
    answer: LessonAnswer,
): StepResult? {
    if (answer is LessonAnswer.Reply) return step.gradeListedReply(answer)
    if (answer is LessonAnswer.Activity) return step.gradeDrawnBoard(answer)
    val check = (step.content as? StepContent.Check)?.content ?: return null
    val optionId = (answer as? LessonAnswer.Check)?.optionId ?: return null
    val picked = check.options.find { it.id == optionId } ?: return null
    return StepResult(
        isCorrect = picked.isCorrect,
        answerText = picked.text,
        correctAnswer = if (picked.isCorrect) null else check.options.find { it.isCorrect }?.text,
        feedback = picked.reason,
    )
}

/** Core's grade of a board whose groups the lesson drew: right when each item's first tap was. */
private fun LessonStep.gradeDrawnBoard(answer: LessonAnswer.Activity): StepResult? {
    val board = (content as? StepContent.Activity)?.takeIf { it.drawn != null } ?: return null
    val items = (board.content as? CategorizeContent)?.value?.fields?.items ?: return null
    val placed = answer.answer.assignmentPairs ?: return null
    return StepResult(
        isCorrect = items.all { placed[it.id] == it.groupId },
        feedback = (board.frame.check as? InteractionCheckValue)?.value?.explanation,
    )
}
