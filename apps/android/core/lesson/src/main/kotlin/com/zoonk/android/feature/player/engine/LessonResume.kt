package com.zoonk.android.feature.player.engine

import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.api.models.LessonPlace

/** Each screen's first answer, oldest first; a take the learner disputed counts neither way, so it's none, nor a break in a streak. */
internal fun runVerdicts(answers: List<RunAnswer>): Map<String, Boolean> =
    answers.filterNot { it.result.disputed || !it.counted }.distinctBy(RunAnswer::stepId).associate { it.stepId to it.isCorrect }

private fun LessonPlayerState.owedReturns(answers: List<RunAnswer>): List<String> {
    val turns =
        queue.mapNotNull(steps::get).groupBy { step -> step.secondTurn(answers.filter { it.stepId == step.id }, targetLanguage) }
    val played = turns[SecondTurn.Played].orEmpty()

    return turns[SecondTurn.Owed]
        .orEmpty()
        .fold(emptyList<LessonStep>()) { owed, step -> if (step.returnsAsAny(played + owed)) owed else owed + step }
        .map(LessonStep::id)
}

/** Tiles the learner missed and left before putting them right. */
private fun LessonPlayerState.unfinishedFix(answers: List<RunAnswer>): RunAnswer? =
    answers.lastOrNull()?.takeIf { last ->
        last.stepId in queue && last.answer != null && !last.isCorrect && last.counted && !last.result.disputed &&
            answers.count { it.stepId == last.stepId && !it.result.disputed } == 1 &&
            steps[last.stepId]?.canSelfCorrect(last.answer) == true
    }

private fun retriedIn(answers: List<RunAnswer>): List<String> {
    val stepIds = answers.filterNot { it.result.disputed || !it.counted }.map(RunAnswer::stepId)
    return stepIds.filterIndexed { index, id -> stepIds.indexOf(id) != index }.distinct()
}

private fun LessonPlayerState.resumePosition(lessonLength: Int): Int {
    val firstOpen = queue.indexOfFirst { steps[it]?.isAnswerable == true && it !in results }
    val bound = if (firstOpen < 0) lessonLength else firstOpen
    if (firstOpen >= 0 && queue[firstOpen] in recovery) return firstOpen

    val reached = resumedPlace?.let { queue.indexOf(it.stepId.toString()) } ?: -1
    if (resumedPlace?.round == 1L || (resumedPlace?.atMap == true && LESSON_MAP_STEP_ID in steps)) return bound
    val last = queue.take(bound).indexOfLast { steps[it]?.isAnswerable == true }
    val id = queue.getOrNull(last)
    val keepFeedback = id != null && (id in skippedWritingStepIds || steps[id]?.practice != null)
    val afterScore = if (keepFeedback) last else last + 1
    return minOf(bound, maxOf(reached, afterScore))
}

private fun LessonPlayerState.answeredAs(saved: List<RunAnswer>): LessonPlayerState {
    val last = saved.associateBy(RunAnswer::stepId)
    val picks = last.values.mapNotNull { run -> run.answer?.let { run.stepId to it } }.toMap()

    return copy(answers = answers + picks, results = results + last.mapValues { it.value.result })
}

/** A lesson already under way goes on from its own screens. */
private fun LessonPlayerState.withoutOpeners(): LessonPlayerState =
    copy(steps = steps - openerIds, queue = queue.filterNot(openerIds::contains), openerIds = emptySet())

/**
 * A run the learner comes back to shows each answered screen as they left it and continues at the first screen still
 * to answer; a missed one comes back at the end.
 */
internal fun LessonPlayerState.resume(
    answers: List<RunAnswer>,
    now: Long,
    place: LessonPlace? = null,
): LessonPlayerState {
    val isUnderWay = place != null || answers.any { it.stepId in steps && it.stepId !in openerIds }
    if (isUnderWay && openerIds.isNotEmpty()) return withoutOpeners().resume(answers, now, place)

    val known = answers.filter { it.stepId in steps }

    if (known.isEmpty() && place == null) return this

    val fixing = unfinishedFix(known)
    val missed = owedReturns(known.filter { it.stepId != fixing?.stepId })
    val resumedQueue = queue + missed
    val resumed =
        copy(firstVerdicts = runVerdicts(known), queue = resumedQueue, retried = (retriedIn(known) + missed).distinct())
            .answeredAs(known)
            .restorePlace(place)
    if (fixing != null) {
        return resumed
            .copy(results = resumed.results - fixing.stepId)
            .enterPosition(resumedQueue.indexOf(fixing.stepId), now)
            .copy(missedTry = fixing.result, selfCorrected = setOf(fixing.stepId))
    }

    val last = known.lastOrNull()

    val retryId = if (place?.round == 1L) place.stepId.toString() else last?.stepId?.takeIf { it in retriedIn(known) }
    if (place?.atMap != true && retryId != null && steps[retryId]?.practice != null) {
        val indexOfRetry = resumedQueue.lastIndexOf(retryId)
        if (indexOfRetry >= queue.size) return resumed.enterPosition(indexOfRetry, now).restoreExercise()
        val tries = known.filter { it.stepId == retryId }
        if (tries.size > 1 && last?.stepId == retryId) {
            val first = tries.first()
            return resumed
                .copy(
                    queue = queue + retryId + missed,
                    firstAttempts = mapOf(retryId to LessonAttempt(first.answer, first.result, null, 0)),
                    rounds = rounds + (retryId to 1),
                ).enterPosition(queue.size, now)
        }
    }
    val position = resumed.resumePosition(queue.size)

    if (position >= resumedQueue.size) return resumed.copy(position = resumedQueue.size - 1).finish(CompletionStatus.Ready, now)

    return resumed.enterPosition(position, now).restoreExercise()
}

private fun LessonPlayerState.restoreExercise(): LessonPlayerState {
    val place = resumedPlace ?: return this
    if (place.stepId.toString() != currentStep?.id || place.round != practiceRound || place.view != LessonPlace.View.EXERCISE) return this
    return restorePractice(place.draft)
}

/**
 * A run that lands after the learner acted on this visit leaves them where they are. Screens they worked on, and the one in
 * play, keep what they show; every other one takes the run's answer, result and retry. First verdicts are the run's wherever
 * it has one, since it counts those.
 */
internal fun LessonPlayerState.fillUntouched(
    answers: List<RunAnswer>,
    workedStepIds: Set<String>,
    now: Long,
): LessonPlayerState {
    val inView = currentStep?.id?.takeIf { phase != LessonPhase.Completed }
    val inPlay = inView?.takeIf { it !in results }
    val known = answers.filter { it.stepId in steps }
    val answered = known.map(RunAnswer::stepId).toSet()
    val untouched =
        steps.values
            .filter { it.isAnswerable && it.id != inPlay }
            .map(LessonStep::id)
            .filter { it !in workedStepIds || (it in skippedWritingStepIds && it in results && it in answered) }
            .toSet()
    val saved = known.filter { it.stepId in untouched }
    val lesson = quickCheck?.returnQueue ?: queue
    val lessonPosition = quickCheck?.returnPosition ?: position
    val kept = lesson.filterIndexed { index, id -> index <= lessonPosition || id !in untouched || lesson.indexOf(id) == index }
    val cleared =
        copy(answers = this.answers - untouched, results = results - untouched, queue = kept.distinct()).answeredAs(saved)
    val missed = cleared.owedReturns(saved)
    val lessonQueue = kept + missed.filter { id -> kept.count { it == id } == 1 }
    val changed = untouched.filter { this.answers[it] != cleared.answers[it] || results[it] != cleared.results[it] }
    val filled =
        cleared.copy(
            firstVerdicts = firstVerdicts.filterKeys(workedStepIds::contains) + runVerdicts(known),
            queue = if (quickCheck == null) lessonQueue else queue,
            quickCheck = quickCheck?.copy(returnQueue = lessonQueue),
            retried = (retried - untouched + retriedIn(saved) + missed).distinct(),
            skippedWritingStepIds = skippedWritingStepIds.filterNot { it in untouched && it in answered },
            rounds = rounds + changed.associateWith { round(it) + 1 },
        )

    return if (inView != null && inView != inPlay && inView !in filled.results) filled.enterPosition(position, now) else filled
}

/** "I don't know yet": an open answer's sample, or the guess's answer with no pick, without a verdict; neither counts. */
internal fun LessonPlayerState.revealAnswer(stepId: String): LessonPlayerState {
    val step = currentStep?.takeIf { it.id == stepId && phase == LessonPhase.Playing } ?: return this
    val shown = copy(checkFailed = false, checkIssue = null, notice = null, phase = LessonPhase.Feedback)

    return when (val content = step.content) {
        is StepContent.TypedAnswer -> {
            shown.copy(
                results = results + (stepId to content.sample()),
                skippedWritingStepIds = (skippedWritingStepIds + stepId).distinct(),
            )
        }

        is StepContent.Guess -> {
            val answer = revealGuess(step, optionId = null) ?: return this
            shown.copy(answers = answers - stepId, results = results + (stepId to answer))
        }

        else -> {
            this
        }
    }
}

/**
 * "Can't write now" or "I can't talk now" leaves out every screen ahead that needs the [skill], for the rest of the day, the one
 * in view too while it's being answered; "Turn back on" puts them back. [opening] when the lesson opens with the skill already
 * off, so a lesson left with nothing to do waits for its finish instead of saving it. A second skip of the same skill while its
 * notice shows keeps the first one's restore, so one "Turn back on" puts back both.
 */
internal fun LessonPlayerState.skipSkill(
    skill: DaySkill,
    opening: Boolean,
    now: Long,
): LessonPlayerState {
    if (phase == LessonPhase.Completed) return this

    val isLeftOut = { id: String -> steps[id]?.let(skill::leavesOut) == true }
    val start = position + if (phase == LessonPhase.Playing) 0 else 1
    val leftOut =
        queue
            .drop(start)
            .filter(isLeftOut)
            .distinct()
            // One that only came back after a miss is already answered.
            .filterNot { it in leftOutBy(skill) || (skill == DaySkill.Writing && it in firstVerdicts) }
    val next =
        withLeftOut(skill, leftOutBy(skill) + leftOut)
            .leaveOutAhead(isLeftOut, if (opening) CompletionStatus.Ready else CompletionStatus.Saving, now)

    if (next.phase != LessonPhase.Playing || phase != LessonPhase.Playing || leftOut.isEmpty()) return next

    val earlier = skillRestore?.takeIf { notice == LessonNotice.SkillSkipped && it.skill::class == skill::class }
    val restore =
        earlier?.copy(skill = skill, leftOut = earlier.leftOut + leftOut) ?: SkillRestore(skill, position, queue, leftOut)

    return next.copy(notice = LessonNotice.SkillSkipped, skillRestore = restore)
}

/** What was left out since for another reason, such as a dictation, stays out. */
internal fun LessonPlayerState.restoreSkill(now: Long): LessonPlayerState {
    val restore = skillRestore

    if (restore == null || notice != LessonNotice.SkillSkipped || phase != LessonPhase.Playing) return this

    val back = putBack(restore)
    val leftOut = (back.unavailableStepIds + back.skippedWritingStepIds).toSet()
    val queue = restore.queue.filterIndexed { index, id -> index < restore.position || id !in leftOut }

    return back.copy(notice = null, queue = queue, skillRestore = null).enterPosition(restore.position, now)
}

/** Left-out writing goes to the server as skipped; left-out speaking stays with the screens this device can't play. */
private fun LessonPlayerState.leftOutBy(skill: DaySkill): List<String> =
    when (skill) {
        DaySkill.Writing -> skippedWritingStepIds
        is DaySkill.Speaking -> unavailableStepIds
    }

private fun LessonPlayerState.withLeftOut(
    skill: DaySkill,
    stepIds: List<String>,
): LessonPlayerState =
    when (skill) {
        DaySkill.Writing -> copy(skippedWritingStepIds = stepIds)
        is DaySkill.Speaking -> copy(unavailableStepIds = stepIds)
    }

internal fun LessonPlayerState.putBack(restore: SkillRestore): LessonPlayerState =
    withLeftOut(restore.skill, leftOutBy(restore.skill) - restore.leftOut.toSet())
