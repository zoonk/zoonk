package com.zoonk.android.feature.player.engine

import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.StepResult

/**
 * A checked attempt comes back: the screen's answer, result and revealed steps start over, and its canvas with them. The
 * first attempt stays for the question's earlier copy to show.
 */
private fun LessonPlayerState.startOver(id: String): LessonPlayerState {
    val result = results[id]
    val first = if (result != null && id !in firstAttempts) LessonAttempt(answers[id], result, revealed[id], round(id)) else null
    return copy(
        answers = answers - id,
        firstAttempts = if (first != null) firstAttempts + (id to first) else firstAttempts,
        results = results - id,
        revealed = revealed - id,
        helped = helped - id,
        practiceWork = emptyMap(),
        rounds = rounds + (id to round(id) + 1),
        selfCorrected = selfCorrected - id,
    )
}

private fun LessonPlayerState.isEarlierCopy(index: Int): Boolean = queue.lastIndexOf(queue[index]) > index

/** A screen shows an attempt when it has a result, or is the earlier copy of a question whose retry started over. */
fun LessonPlayerState.hasAttemptAt(index: Int): Boolean {
    val id = queue.getOrNull(index) ?: return false
    return id in results || (id in firstAttempts && isEarlierCopy(index))
}

/** The state the screen in view shows: an earlier copy of a question shows its own attempt. */
fun LessonPlayerState.showAttemptInView(): LessonPlayerState {
    val id = queue.getOrNull(position) ?: return this
    if (original != null) return this
    val first = firstAttempts[id]?.takeIf { isEarlierCopy(position) } ?: return this
    return copy(
        answers = if (first.answer != null) answers + (id to first.answer) else answers - id,
        results = results + (id to first.result),
        revealed = if (first.revealed != null) revealed + (id to first.revealed) else revealed - id,
        rounds = rounds + (id to first.round),
    )
}

fun LessonPlayerState.round(stepId: String): Int = rounds[stepId] ?: 0

/**
 * A screen with a result opens answered, to review; a check in "I already know this" starts over, and so does a retry the
 * first time the learner reaches it, so Previous and Continue only revisit its answer.
 */
fun LessonPlayerState.enterPosition(
    position: Int,
    now: Long,
    byContinue: Boolean = false,
): LessonPlayerState {
    val id = queue.getOrNull(position)
    val isFirstRetry = id != null && queue.indexOf(id) < position && id !in firstAttempts
    val startsOver = id != null && id in results && (quickCheck != null || isFirstRetry)
    val entered = if (startsOver) startOver(id) else this
    val answered = entered.hasAttemptAt(position)
    return entered.copy(
        checkFailed = false,
        checkIssue = null,
        missedTry = null,
        notice = if (answered) null else entered.recoveryNotice(position),
        passed = if (quickCheck == null) passed + queue.take(position) else passed,
        phase = if (answered) LessonPhase.Feedback else LessonPhase.Playing,
        position = position,
        reviewing = answered,
        enteredByContinue = byContinue,
        stepStartedAt = now,
    )
}

/** Why a screen the recovery sent the learner back to is still to answer; its retry comes back like any other. */
private fun LessonPlayerState.recoveryNotice(index: Int): LessonNotice? {
    val id = queue.getOrNull(index) ?: return null
    return recovery[id]?.takeIf { id !in results && id !in firstVerdicts && queue.indexOf(id) == index }
}

internal fun LessonPlayerState.complete(status: CompletionStatus = CompletionStatus.Saving): LessonPlayerState =
    copy(completion = LessonCompletion(status, testedOut = quickCheck != null), phase = LessonPhase.Completed)

/** Once no other screen is left, retries included, the lesson's map comes before its end; "I already know this" skips it. */
fun LessonPlayerState.finish(
    status: CompletionStatus,
    now: Long,
): LessonPlayerState {
    if (!isMapAhead) return complete(status)
    return copy(queue = queue + LESSON_MAP_STEP_ID).enterPosition(queue.size, now)
}

private fun LessonPlayerState.leaveQuickCheck(now: Long): LessonPlayerState {
    val quick = quickCheck ?: return this
    val answered = queue.take(position + 1).filter(results::containsKey)
    val passed = answered.filter { results[it]?.isCorrect == true }.toSet()
    val missed = answered.filterNot(passed::contains)
    val rest =
        quick.returnQueue.filterIndexed { index, id ->
            index <= quick.returnPosition || (id !in passed && id !in missed)
        }

    return missed
        .fold(copy(queue = rest + missed, quickCheck = null, retried = (retried + missed).distinct()), LessonPlayerState::startOver)
        .enterPosition(quick.returnPosition, now)
}

/** Continue stops at every screen; after a recovery, only at a screen still to answer or a retry. */
internal fun LessonPlayerState.continueStopsAt(index: Int): Boolean {
    if (recovery.isEmpty() || quickCheck != null) return true
    val id = queue[index]
    return (steps[id]?.isAnswerable == true && id !in results) || queue.indexOf(id) < index
}

private fun LessonPlayerState.nextPosition(): Int = (position + 1 until queue.size).firstOrNull { continueStopsAt(it) } ?: queue.size

fun LessonPlayerState.advance(now: Long): LessonPlayerState {
    if (quickCheck?.missed == true) return leaveQuickCheck(now)

    val available = queue.filterIndexed { index, id -> index <= position || id !in unavailableStepIds }
    val state = if (available.size == queue.size) this else copy(queue = available)
    val next = state.nextPosition()

    if (next >= available.size) return state.finish(CompletionStatus.Saving, now)

    return state.enterPosition(next, now, byContinue = true)
}

fun LessonPlayerState.leaveOutAhead(
    isLeftOut: (String) -> Boolean,
    completionStatus: CompletionStatus,
    now: Long,
): LessonPlayerState {
    if (phase == LessonPhase.Completed) return this

    val start = position + if (phase == LessonPhase.Playing) 0 else 1
    val ahead = queue.drop(start).filterNot(isLeftOut)

    if (ahead.size == queue.size - start) return this

    val next = copy(queue = queue.take(start) + ahead)

    if (next.queue.getOrNull(position) == queue.getOrNull(position)) return next

    return if (position >= next.queue.size) next.finish(completionStatus, now) else next.enterPosition(position, now)
}

/** Leaves out screens that can't be played (a numbered picture that never came), the one in view too. */
fun LessonPlayerState.skipSteps(
    stepIds: Collection<String>,
    now: Long,
): LessonPlayerState {
    val added = stepIds.filter { it in steps && it !in unavailableStepIds }.distinct()

    if (added.isEmpty()) return this

    val unavailable = unavailableStepIds + added
    val isLeftOut = { id: String -> id in unavailable }
    val quick =
        quickCheck?.let { quick ->
            quick.copy(
                returnPosition = quick.returnQueue.take(quick.returnPosition).count { !isLeftOut(it) },
                returnQueue = quick.returnQueue.filterNot(isLeftOut),
            )
        }

    return copy(quickCheck = quick, unavailableStepIds = unavailable).leaveOutAhead(isLeftOut, CompletionStatus.Ready, now)
}

fun LessonPlayerState.continueReading(now: Long): LessonPlayerState {
    val step = currentStep
    val workedExample = step?.content as? StepContent.WorkedExample ?: return advance(now)
    val shown = revealed[step.id] ?: 1

    if (shown >= workedExample.content.steps.size) return advance(now)

    return copy(revealed = revealed + (step.id to shown + 1))
}

val LessonPlayerState.canGoBack: Boolean
    get() =
        (phase == LessonPhase.Playing || phase == LessonPhase.Feedback) && quickCheck == null &&
            run !is LessonRun.Refused && position > 0 && !comesBackLater(position - 1)

/** An earlier copy of a question with no attempt to show would ask it again, which its retry does. */
private fun LessonPlayerState.comesBackLater(index: Int): Boolean = isEarlierCopy(index) && !hasAttemptAt(index)

fun LessonPlayerState.goBack(now: Long): LessonPlayerState {
    val previousId = queue.getOrNull(position - 1)

    if (!canGoBack || previousId == null) return this

    val reviewingPrevious = hasAttemptAt(position - 1)

    // Going back is looking, not undoing: the screen left keeps its answer and work for when the learner returns.
    return copy(
        checkFailed = false,
        checkIssue = null,
        missedTry = null,
        notice = if (reviewingPrevious) null else recoveryNotice(position - 1),
        phase = if (reviewingPrevious) LessonPhase.Feedback else LessonPhase.Playing,
        position = position - 1,
        reviewing = reviewingPrevious,
        stepStartedAt = now,
    )
}

private fun LessonPlayerState.offerSelfCorrection(
    stepId: String,
    result: StepResult,
): LessonPlayerState =
    copy(
        checkFailed = false,
        firstVerdicts = if (stepId in firstVerdicts) firstVerdicts else firstVerdicts + (stepId to false),
        missedTry = result,
        phase = LessonPhase.Playing,
        misses = missesAfter(counts = true, isCorrect = false, steps[stepId]),
        selfCorrected = selfCorrected + stepId,
    )

private fun LessonPlayerState.missesAfter(
    counts: Boolean,
    isCorrect: Boolean,
    step: LessonStep?,
): List<Miss> {
    if (!counts || step == null || step.id in openerIds) return misses
    if (isCorrect) return emptyList()

    // A drawn board asks about several situations, each one a question of its own.
    return misses + List(missedSituations(step.id) ?: 1) { Miss(step.id, step.skillId) }
}

fun LessonPlayerState.resolveCheck(
    stepId: String,
    result: StepResult,
    counts: Boolean,
): LessonPlayerState {
    if (original != null) {
        val answer = answers[stepId] ?: return this
        val first = original.firstAttempts[stepId]
        if (first != null && original.isEarlierCopy(original.position)) {
            val updated = first.copy(answer = answer, result = result, round = round(stepId))
            return original.copy(firstAttempts = original.firstAttempts + (stepId to updated))
        }
        return original.copy(
            queue =
                if (result.isCorrect) {
                    original.queue.filterIndexed {
                        index,
                        id,
                        ->
                        index <= original.position || id != stepId
                    }
                } else {
                    original.queue
                },
            answers = original.answers + (stepId to answer),
            results = original.results + (stepId to result),
            rounds = rounds,
        )
    }

    val step = steps[stepId]
    val isFirst = counts && stepId !in firstVerdicts
    val isMiss = counts && !result.isCorrect

    if (isMiss && stepId !in selfCorrected && quickCheck == null && step?.canSelfCorrect(answers[stepId]) == true) {
        return offerSelfCorrection(stepId, result)
    }

    // Tiles put right in place were still missed. A child who only hears the question is done once it's right.
    val wasMissed = isMiss || (stepId in selfCorrected && step?.isHeard != true)
    val willRetry =
        wasMissed && quickCheck == null && comesBack(stepId) && stepId !in retried && stepId !in unavailableStepIds &&
            step?.returnsAsAny(returnsAhead) != true

    return copy(
        checkFailed = false,
        practiceWork = emptyMap(),
        firstVerdicts = if (isFirst) firstVerdicts + (stepId to result.isCorrect) else firstVerdicts,
        missedTry = null,
        misses = missesAfter(counts, result.isCorrect, step),
        phase = LessonPhase.Feedback,
        queue = if (willRetry) queue + stepId else queue,
        quickCheck = if (isMiss) quickCheck?.copy(missed = true) else quickCheck,
        results = results + (stepId to result),
        retried = if (willRetry) retried + stepId else retried,
    )
}

/**
 * "I said it right" took back a wrong spoken take: it counts neither way, as a take the server didn't score, so its first
 * verdict, its miss, the streak that miss ended and its return at the end go. Its result stays, disputed, for the screen to say
 * "Not counted".
 */
fun LessonPlayerState.uncountTake(stepId: String): LessonPlayerState {
    val result = results[stepId]?.takeUnless { it.disputed || it.isCorrect } ?: return this
    val missAt = misses.indexOfLast { it.stepId == stepId }
    return copy(
        firstVerdicts = if (firstVerdicts[stepId] == false) firstVerdicts - stepId else firstVerdicts,
        misses = if (missAt == -1) misses else misses.filterIndexed { index, _ -> index != missAt },
        queue = queue.filterIndexed { index, id -> id != stepId || index <= position || queue.indexOf(id) == index },
        results = results + (stepId to result.copy(disputed = true)),
    )
}

fun LessonPlayerState.explainFirst(now: Long): LessonPlayerState {
    val step = currentStep

    if (phase != LessonPhase.Playing || step == null || !step.isQuestionStep) return this

    val ids = explanationsAfter()

    if (ids.isEmpty()) return this

    val before = queue.take(position)
    val rest = queue.drop(position).filterNot(ids::contains)

    return copy(
        helped = helped + step.id,
        queue = before + ids + rest,
        stepStartedAt = now,
    )
}

fun LessonPlayerState.startQuickCheck(now: Long): LessonPlayerState {
    val checks = quickCheckQueue()

    if (phase != LessonPhase.Playing || quickCheck != null || checks.isEmpty()) return this

    return copy(
        queue = checks,
        quickCheck = QuickCheck(missed = false, returnPosition = position, returnQueue = queue - LESSON_MAP_STEP_ID),
    ).enterPosition(0, now)
}
