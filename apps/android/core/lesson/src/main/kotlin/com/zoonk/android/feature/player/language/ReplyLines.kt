package com.zoonk.android.feature.player.language

import com.zoonk.android.feature.player.engine.LessonPlayerState
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.StepResult
import com.zoonk.android.feature.player.model.writtenText
import com.zoonk.api.models.LessonExercise.LessonExerciseReplyValue
import com.zoonk.api.models.LessonExerciseReplyContentThreadInner.Speaker

private fun LessonStep.reply() = ((content as? StepContent.Language)?.exercise as? LessonExerciseReplyValue)?.value

private val ExerciseSentence.separator: String get() = if (' ' in normalizePunctuation(sentence)) " " else ""

private fun ExerciseSentence.acceptedReply(words: List<String>): String? {
    val joiner = if (separator.isEmpty()) "" else "\u0000"

    fun key(order: List<String>) = order.joinToString(joiner, transform = ::arrangeWordKey)
    val sent = key(words)
    if (sent == key(segmentWords(sentence))) return sentence
    return otherSentenceOrders.firstOrNull { key(it) == sent }?.joinToString(separator)
}

/** What the learner sent, as a verdict reads it: typed words, or the tiles they placed, joined the way the sentence is written. */
fun LessonStep.sentText(answer: LessonAnswer): String? =
    answer.writtenText ?: when (answer) {
        is LessonAnswer.Reply -> answer.arrangedWords.joinToString(reply()?.sentence?.separator ?: " ")
        is LessonAnswer.Reading -> answer.arrangedWords.joinToString(" ")
        is LessonAnswer.Listening -> answer.arrangedWords.joinToString(" ")
        else -> null
    }

fun LessonStep.gradeListedReply(answer: LessonAnswer.Reply): StepResult? {
    val sentence = reply()?.sentence ?: return null
    val accepted = sentence.acceptedReply(answer.arrangedWords) ?: return null
    return StepResult(
        isCorrect = true,
        answerText = sentText(answer),
        correctAnswer = sentence.sentence.takeUnless { it == accepted },
        feedback = sentence.explanation,
    )
}

fun LessonStep.earlierReplies(steps: Collection<LessonStep>): Map<Int, LessonStep> {
    val turn = reply() ?: return emptyMap()
    val thread = turn.content.thread
    val replies = mutableMapOf<Int, LessonStep>()
    for (previous in steps) {
        if (previous.position >= position) continue
        val earlier = previous.reply() ?: continue
        val index = earlier.content.thread.size
        val line = thread.getOrNull(index) ?: continue
        if (line.speaker != Speaker.YOU || line.text != earlier.sentence?.sentence) continue
        if (earlier.content.partner != turn.content.partner || earlier.content.thread != thread.take(index)) continue
        replies[index] = previous
    }
    return replies
}

internal fun LessonPlayerState.replyLines(
    step: LessonStep,
    includeAnswer: Boolean,
): List<ReplyLine> {
    val turn = step.reply() ?: return emptyList()
    val thread = turn.content.thread
    val lines = thread.toMutableList()
    for ((index, previous) in step.earlierReplies(steps.values)) {
        lines[index] = sentLine(previous, thread[index])
    }
    if (includeAnswer) {
        turn.sentence?.let {
            lines += sentLine(step, ReplyLine(Speaker.YOU, it.sentence, it.romanization, it.translation))
        }
    }
    return lines
}

/** Tiles placed in an order of the learner's own read as each tile does, or not at all. */
private fun List<WordBankOption>.readTiles(words: List<String>): String? {
    val readings = words.map { word -> firstOrNull { it.word == word }?.romanization }
    return readings.filterNotNull().takeIf { it.isNotEmpty() && it.size == words.size }?.joinToString(" ")
}

private fun LessonPlayerState.sentLine(
    step: LessonStep,
    model: ReplyLine,
): ReplyLine {
    if (results[step.id]?.isCorrect != true) return model
    val words = (answers[step.id] as? LessonAnswer.Reply)?.arrangedWords ?: return model
    val reply = step.reply() ?: return model
    val sentence = reply.sentence ?: return model
    val accepted = sentence.acceptedReply(words)
    if (accepted == model.text) return model
    val text =
        accepted ?: words.joinToString(sentence.separator) { word ->
            reply.wordBankOptions.firstOrNull { it.word == word }?.tileWord ?: word
        }
    return model.copy(text = text, romanization = reply.wordBankOptions.readTiles(words), translation = null)
}
