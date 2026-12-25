package com.zoonk.android.feature.player.engine

import com.zoonk.android.feature.guide.gradeTurns
import com.zoonk.android.feature.guide.playedTurns
import com.zoonk.android.feature.player.language.gradeListedReply
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.StepResult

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
    (answer as? LessonAnswer.Activity)?.answer.playedTurns?.let { return step.gradeTurns(it) }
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
