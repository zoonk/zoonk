package com.zoonk.android.feature.player.language

import com.zoonk.android.feature.player.engine.LessonPlayerState
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.api.models.LessonExercise.LessonExerciseReplyValue
import com.zoonk.api.models.LessonExerciseReplyContentThreadInner.Speaker

private fun LessonStep.reply() = ((content as? StepContent.Language)?.exercise as? LessonExerciseReplyValue)?.value

internal fun LessonPlayerState.replyLines(
    step: LessonStep,
    includeAnswer: Boolean,
): List<ReplyLine> {
    val turn = step.reply() ?: return emptyList()
    val thread = turn.content.thread
    val lines = thread.toMutableList()
    for (previous in steps.values) {
        if (previous.position >= step.position) continue
        val earlier = previous.reply() ?: continue
        val index = earlier.content.thread.size
        val line = thread.getOrNull(index) ?: continue
        if (line.speaker != Speaker.YOU || line.text != earlier.sentence?.sentence) continue
        if (earlier.content.partner != turn.content.partner || earlier.content.thread != thread.take(index)) continue
        lines[index] = sentLine(previous, line)
    }
    if (includeAnswer) {
        turn.sentence?.let {
            lines += sentLine(step, ReplyLine(Speaker.YOU, it.sentence, it.romanization, it.translation))
        }
    }
    return lines
}

private fun LessonPlayerState.sentLine(
    step: LessonStep,
    model: ReplyLine,
): ReplyLine {
    if (results[step.id]?.isCorrect != true) return model
    val words = (answers[step.id] as? LessonAnswer.Reply)?.arrangedWords ?: return model
    val sentence = step.reply()?.sentence ?: return model
    val separator = if (' ' in normalizePunctuation(model.text)) " " else ""
    val joiner = if (separator.isEmpty()) "" else "\u0000"

    fun key(order: List<String>) = order.joinToString(joiner, transform = ::arrangeWordKey)
    val sent = key(words)
    if (sent == key(segmentWords(model.text))) return model
    val accepted = sentence.otherSentenceOrders.firstOrNull { key(it) == sent } ?: return model
    return model.copy(text = accepted.joinToString(separator), romanization = null, translation = null)
}
