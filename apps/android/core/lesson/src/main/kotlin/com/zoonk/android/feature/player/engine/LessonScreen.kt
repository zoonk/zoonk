package com.zoonk.android.feature.player.engine

import androidx.compose.runtime.Immutable
import com.zoonk.android.feature.activities.PracticeTurn
import com.zoonk.android.feature.activities.answersOnTouch
import com.zoonk.android.feature.activities.checksItself
import com.zoonk.android.feature.activities.code.isRevealed
import com.zoonk.android.feature.activities.isHandsOn
import com.zoonk.android.feature.activities.isShownFirst
import com.zoonk.android.feature.activities.play.PlayWork
import com.zoonk.android.feature.activities.play.partSegments
import com.zoonk.android.feature.activities.play.playSet
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.StepKind
import com.zoonk.android.feature.player.model.writtenText
import com.zoonk.android.feature.player.steps.renderer
import com.zoonk.android.ui.components.MomentScore
import com.zoonk.android.ui.components.TaskSegment

enum class PrimaryLabel { Start, SeeResult, Check, Continue, NextStep, SeeAnswer, Send, TryAgain }

/** [words] name what pressing it does to the screen's drawing. [reveals]: a guess with nothing picked, whose See answer shows the answer without one (main's `reveal`). */
@Immutable
data class PrimaryAction(
    val isCheck: Boolean,
    val label: PrimaryLabel,
    val busy: Boolean = false,
    val enabled: Boolean = true,
    val reveals: Boolean = false,
    val turn: PracticeTurn? = null,
    val words: String? = null,
)

/**
 * What the header, the action bar and the keys read about the screen in view (main's
 * `getLessonScreen`), derived from the state so they never disagree.
 */
@Immutable
data class LessonScreen(
    val step: LessonStep?,
    val primary: PrimaryAction?,
    val segments: List<TaskSegment>,
    val canExplainFirst: Boolean,
    val canGoBack: Boolean,
    val canGoForward: Boolean,
    val canKnowThis: Boolean,
    val hyperdriveStreak: Int?,
    val quickCheck: Pair<Int, Int>?,
    val struggleOffer: LessonStep?,
    val unsentAnswer: Boolean,
    val showProgress: Boolean,
    val secondTry: Boolean = false,
)

val LessonStep.isMatchBoard: Boolean
    get() = kind == StepKind.MatchColumns || (content as? StepContent.Activity)?.frame?.template == MATCH_PAIRS

private const val MATCH_PAIRS = "matchPairs"

/** Main's self-checking screens: a match board checks each pair as it's made, a drawn board each tap, and some tools their last move. */
private val LessonStep.checksItself: Boolean
    get() = isMatchBoard || isDrawnBoard || (content as? StepContent.Activity)?.frame?.checksItself == true

private fun LessonAnswer?.isReady(): Boolean =
    when (this) {
        null -> false
        is LessonAnswer.Listening -> arrangedWords.isNotEmpty()
        is LessonAnswer.Reading -> arrangedWords.isNotEmpty()
        is LessonAnswer.Reply -> arrangedWords.isNotEmpty()
        else -> writtenText?.isNotBlank() ?: true
    }

private fun LessonPlayerState.readLabel(step: LessonStep): PrimaryLabel {
    val worked = step.content as? StepContent.WorkedExample
    if (worked != null && (revealed[step.id] ?: 1) < worked.content.steps.size) return PrimaryLabel.NextStep
    return PrimaryLabel.Continue
}

private fun LessonPlayerState.primaryAction(step: LessonStep): PrimaryAction? {
    if (phase == LessonPhase.Completed || run is LessonRun.Refused) return null
    if (phase == LessonPhase.Feedback) return PrimaryAction(isCheck = false, label = PrimaryLabel.Continue)
    val tool = step.content as? StepContent.Activity
    if (bridge) return PrimaryAction(false, if (tool?.frame?.isHandsOn == true) PrimaryLabel.Continue else PrimaryLabel.Start)
    // Where touching is the answer, touching again is the next try: there's nothing to press first.
    if (missedTry != null && tool?.answersOnTouch == true) return PrimaryAction(true, PrimaryLabel.Continue, enabled = false)
    if (missedTry != null) return PrimaryAction(isCheck = false, label = PrimaryLabel.TryAgain)
    if (phase == LessonPhase.Checking) return copy(phase = LessonPhase.Playing).primaryAction(step)?.copy(busy = true, enabled = false)
    if (waitsForDrawing(step)) {
        val press = step.drawnPlay?.press
        return PrimaryAction(isCheck = false, label = PrimaryLabel.Continue, words = press)
    }
    if (step.isReadStep) return PrimaryAction(isCheck = false, label = readLabel(step))

    if (step.practice != null) {
        val task = step.content as StepContent.Activity
        val given = (answers[step.id] as? LessonAnswer.Activity)?.answer
        val turn =
            if (given.isRevealed) {
                null
            } else {
                task.frame.renderer
                    ?.practice
                    ?.read
                    ?.invoke(task, given)
                    ?.turn
            }
        if (turn != null) return PrimaryAction(false, PrimaryLabel.SeeResult, enabled = !step.isRequiredPictureDrawing, turn = turn)
        return PrimaryAction(
            true,
            when {
                step.exploration && !notebook -> PrimaryLabel.SeeResult
                step.checksItself || (task.answersOnTouch && !notebook) -> PrimaryLabel.Continue
                else -> PrimaryLabel.Check
            },
            enabled = !step.isRequiredPictureDrawing && step.practiceReady(answers[step.id]),
        )
    }

    // A match board sends its last pair by itself, and a code runner its matching run: there's nothing to check by hand.
    if (step.checksItself) {
        return PrimaryAction(isCheck = true, label = PrimaryLabel.Continue, enabled = answers[step.id].isReady())
    }

    val isGuess = step.content is StepContent.Guess

    if (isGuess && step.id !in answers) {
        return PrimaryAction(isCheck = false, label = PrimaryLabel.SeeAnswer, enabled = !step.isRequiredPictureDrawing, reveals = true)
    }

    return PrimaryAction(
        isCheck = true,
        label =
            when {
                isGuess -> PrimaryLabel.SeeAnswer
                step.kind == StepKind.Reply -> PrimaryLabel.Send
                else -> PrimaryLabel.Check
            },
        enabled = answers[step.id].isReady() && !step.isRequiredPictureDrawing,
    )
}

private fun LessonPlayerState.passedSegment(index: Int): TaskSegment {
    val stepId = queue[index]
    val isFirstCopy = queue.indexOf(stepId) == index
    val verdict = if (isFirstCopy) firstVerdicts[stepId] else results[stepId]?.isCorrect
    val shown = if (isFirstCopy) firstAttempts[stepId]?.result ?: results[stepId] else results[stepId]
    val answer = if (isFirstCopy) firstAttempts[stepId]?.answer ?: answers[stepId] else answers[stepId]
    // A Solution the learner asked for counts as a miss, but reads as a reveal, like a guess they didn't make.
    if (verdict == false && (answer as? LessonAnswer.Activity)?.answer.isRevealed) return TaskSegment.Done

    return when (verdict) {
        null -> TaskSegment.Done
        true -> TaskSegment.Right
        false -> if ((shown?.score ?: 0.0) > 0.0) TaskSegment.Almost else TaskSegment.Wrong
    }
}

/** Main's `wasPassed`: a screen Previous went back over, or a retry answered before going back, is still finished. */
private fun LessonPlayerState.wasPassed(index: Int): Boolean {
    val id = queue[index]
    if (quickCheck != null) return false
    return if (queue.indexOf(id) == index) id in passed else id in firstAttempts && id in results
}

private fun LessonPlayerState.segment(index: Int): TaskSegment {
    val id = queue[index]
    val inView = index == position && (phase == LessonPhase.Playing || phase == LessonPhase.Checking)
    val answered = quickCheck == null && queue.indexOf(id) == index && (id in results || id in firstVerdicts)
    val toPlay = index > position && phase != LessonPhase.Completed && !answered && !wasPassed(index) && continueStopsAt(index)

    return when {
        inView -> TaskSegment.Current
        toPlay -> if (queue.indexOf(id) == index) TaskSegment.Ahead else TaskSegment.Returns
        else -> passedSegment(index)
    }
}

/** The work is one segment and its result lands on it, and a set played on an instrument one for each of its parts. */
private fun LessonPlayerState.exerciseSegments(
    stepId: String,
    segment: TaskSegment,
): List<TaskSegment> {
    val parts = steps[stepId]?.playSet?.parts ?: return listOf(segment)
    if (segment != TaskSegment.Current) return parts.map { segment }
    val current = steps[stepId]?.playSet?.let { PlayWork.decode(practiceWork[PlayWork.KEY], it) }?.part ?: 0
    return partSegments(parts.size, current)
}

private fun LessonPlayerState.segments(index: Int): List<TaskSegment> {
    val id = queue[index]
    val status = segment(index)
    boardSegments(id, status)?.let { return it }
    val task = steps[id]?.takeIf { it.practice != null }?.content as? StepContent.Activity
    return when {
        task == null || queue.indexOf(id) != index -> listOf(status)
        !task.isShownFirst -> exerciseSegments(id, status)
        status == TaskSegment.Ahead -> listOf(status) + exerciseSegments(id, status)
        status == TaskSegment.Current && bridge -> listOf(status) + exerciseSegments(id, TaskSegment.Ahead)
        else -> listOf(TaskSegment.Done) + exerciseSegments(id, status)
    }
}

private val JUDGED = setOf(TaskSegment.Right, TaskSegment.Almost, TaskSegment.Wrong)

/** How the lesson's own screens went. A drawn board asks about several things on one screen, so each of its first taps counts. */
fun LessonPlayerState.score(): MomentScore {
    val answered =
        queue.indices
            .filterNot { queue[it] in openerIds }
            .flatMap { segments(it) }
            .filter { it in JUDGED }
    return MomentScore(answered = answered.size, correct = answered.count { it == TaskSegment.Right })
}

private fun LessonPlayerState.segments(): List<TaskSegment> =
    queue.indices.flatMap(::segments) + listOfNotNull(TaskSegment.Ahead.takeIf { isMapAhead && phase != LessonPhase.Completed })

fun LessonPlayerState.screen(): LessonScreen {
    val step = if (phase == LessonPhase.Completed) null else currentStep
    val isPlaying = phase == LessonPhase.Playing && run !is LessonRun.Refused
    val awaitingCheck = phase == LessonPhase.Playing || phase == LessonPhase.Checking

    return LessonScreen(
        step = step,
        primary = step?.let(::primaryAction),
        segments = original?.segments() ?: segments(),
        canExplainFirst =
            isPlaying && step != null && step.practice == null && step.isQuestionStep && step.id !in answers &&
                // An opener's idea was taught in its own lesson, so what follows it here explains another.
                step.id !in openerIds && explanationsAfter().isNotEmpty(),
        canGoBack = original != null || (step != null && canGoBack),
        canGoForward =
            step != null && run !is LessonRun.Refused &&
                (phase == LessonPhase.Feedback || (phase == LessonPhase.Playing && (step.isReadStep || bridge) && !waitsForDrawing(step))),
        canKnowThis = isPlaying && quickCheck == null && step?.content is StepContent.Explanation && quickCheckQueue().isNotEmpty(),
        hyperdriveStreak = if (original == null && phase == LessonPhase.Feedback && step != null) hyperdriveStreak(step.id) else null,
        quickCheck = quickCheck?.let { position to queue.size },
        struggleOffer = struggleOffer(),
        showProgress = phase != LessonPhase.Completed,
        unsentAnswer = awaitingCheck && step != null && answers[step.id]?.writtenText?.isNotBlank() == true,
        secondTry = quickCheck == null && step != null && queue.indexOf(step.id) < position,
    )
}
