package com.zoonk.android.feature.player.engine

import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.StepImage
import com.zoonk.android.feature.player.model.StepResult
import com.zoonk.api.models.LessonPlace
import com.zoonk.api.models.LibraryLessonCompletion
import kotlin.time.Instant

sealed interface LessonAction {
    data class SelectAnswer(
        val stepId: String,
        val answer: LessonAnswer?,
    ) : LessonAction

    /** [waits]: more edits follow in a row, so the server can get the latest a little later. */
    data class PracticeEdit(
        val stepId: String,
        val key: String,
        val value: String,
        val waits: Boolean = false,
    ) : LessonAction

    data class DrawnWorked(
        val stepId: String,
        val work: DrawnWork,
    ) : LessonAction

    data class PracticeHint(
        val stepId: String,
    ) : LessonAction

    data object Continue : LessonAction

    data object GoBack : LessonAction

    /** "I don't know yet": the answer shown without a verdict. */
    data class DontKnow(
        val stepId: String,
    ) : LessonAction

    /** "Can't write now" or "I can't talk now" for every screen ahead that needs the [skill]. */
    data class SkipSkill(
        val skill: DaySkill,
        val opening: Boolean = false,
    ) : LessonAction

    /** "Turn back on" while the skill's notice shows. */
    data object RestoreSkill : LessonAction

    data class SkipSteps(
        val stepIds: List<String>,
    ) : LessonAction

    data object ExplainFirst : LessonAction

    /** A hint showed on a code exercise's step, so its check says the learner had help. */
    data class Hinted(
        val stepId: String,
    ) : LessonAction

    data object TryAgain : LessonAction

    data object KnowThis : LessonAction

    data class PracticeDeferred(
        val stepId: String,
    ) : LessonAction

    data class CheckStarted(
        val stepId: String,
    ) : LessonAction

    /**
     * [counts] is false for a guess and for a typed answer the server didn't check. [answer] is one nobody typed or picked, such as
     * a line said aloud.
     */
    data class CheckResolved(
        val stepId: String,
        val result: StepResult,
        val counts: Boolean,
        val answer: LessonAnswer? = null,
    ) : LessonAction

    /** A try on a tool that didn't work: it stays there, and nothing is sent or scored. */
    data class TryMissed(
        val stepId: String,
        val result: StepResult,
    ) : LessonAction

    data class CheckFailed(
        val stepId: String,
        val issue: CheckIssue? = null,
    ) : LessonAction

    /** The server took back a wrong spoken take the learner said they said right. */
    data class TakeDisputed(
        val stepId: String,
    ) : LessonAction

    /** The server's word on an answer graded on the device, matched by [attemptId]. */
    data class CheckConfirmed(
        val stepId: String,
        val attemptId: String,
        val savedMistake: Boolean,
    ) : LessonAction

    data class RunStarted(
        val runId: String,
        val answers: List<RunAnswer>,
        val hyperdrive: HyperdriveStart,
        val startedAt: Instant,
        val optionalStepIds: List<String> = emptyList(),
        val heldAnswers: List<RunAnswer> = emptyList(),
        /** The learner already did something on this visit, so their screen stays where it is. */
        val keepsScreen: Boolean = false,
        val workedStepIds: Set<String> = emptySet(),
        val place: LessonPlace? = null,
    ) : LessonAction

    /** A fresh read of the lesson's screens while some pictures were still being drawn. */
    data class PicturesRead(
        val fresh: List<LessonStep>,
        val openedAt: Long,
    ) : LessonAction

    /** After a completion the server found incomplete: its answers say which screen to go back to. */
    data class RunResynced(
        val runId: String?,
        val answers: List<RunAnswer>,
        val optionalStepIds: List<String> = emptyList(),
        val pictures: Map<String, StepImage> = emptyMap(),
        val place: LessonPlace? = null,
    ) : LessonAction

    data class RunRefused(
        val refusal: LessonRefusal,
    ) : LessonAction

    data class CompletionSaved(
        val result: LibraryLessonCompletion,
    ) : LessonAction

    data object CompletionFailed : LessonAction

    data object CompletionRetried : LessonAction
}

/** Main's `lessonPlayerReducer`: one pure step from a state and an action; [now] is epoch milliseconds. */
fun reduce(
    state: LessonPlayerState,
    action: LessonAction,
    now: Long,
): LessonPlayerState =
    when (action) {
        is LessonAction.SelectAnswer -> {
            state.selectAnswer(action)
        }

        is LessonAction.PracticeEdit -> {
            if (action.stepId == state.currentStep?.id) state.editPractice(action.key, action.value) else state
        }

        is LessonAction.DrawnWorked -> {
            state.keepDrawnWork(action.stepId, action.work)
        }

        is LessonAction.PracticeHint -> {
            state.showHint(action.stepId)
        }

        LessonAction.Continue -> {
            state.continueFrom(now)
        }

        LessonAction.GoBack -> {
            if (state.original != null && state.phase == LessonPhase.Checking) state else state.original ?: state.goBack(now)
        }

        is LessonAction.DontKnow -> {
            state.revealAnswer(action.stepId)
        }

        is LessonAction.SkipSkill -> {
            state.skipSkill(action.skill, action.opening, now)
        }

        LessonAction.RestoreSkill -> {
            state.restoreSkill(now)
        }

        is LessonAction.SkipSteps -> {
            state.skipSteps(action.stepIds, now)
        }

        is LessonAction.PracticeDeferred -> {
            if (state.currentStep?.id != action.stepId) {
                state
            } else {
                state.copy(phase = LessonPhase.Playing).skipSteps(listOf(action.stepId), now)
            }
        }

        LessonAction.ExplainFirst -> {
            state.explainFirst(now)
        }

        is LessonAction.Hinted -> {
            if (action.stepId in state.helped) state else state.copy(helped = state.helped + action.stepId)
        }

        LessonAction.TryAgain -> {
            val step = state.currentStep
            if (step?.practice != null && state.phase == LessonPhase.Feedback) {
                val id = step.id
                val saved = (state.localPlace ?: state.resumedPlace)?.retry
                val draft = saved?.takeIf { it.stepId.toString() == id && it.round == state.practiceRound }?.draft
                val retry = if (draft == null) step.retryAnswer(state.answers[id], state.results[id]?.expected) else null
                state
                    .copy(
                        original = state.original ?: state,
                        phase = LessonPhase.Playing,
                        answers = if (retry == null) state.answers - id else state.answers + (id to retry),
                        results = state.results - id,
                        revealed = state.revealed - id,
                        reviewing = true,
                        practiceWork = emptyMap(),
                        rounds = state.rounds + (id to state.round(id) + 1),
                        checkFailed = false,
                    ).restorePractice(draft)
            } else {
                state.copy(missedTry = null)
            }
        }

        LessonAction.KnowThis -> {
            state.startQuickCheck(now)
        }

        is LessonAction.CheckStarted -> {
            state.startChecking()
        }

        is LessonAction.CheckResolved -> {
            if (state.phase ==
                LessonPhase.Completed
            ) {
                state
            } else {
                val answers = if (action.answer == null) state.answers else state.answers + (action.stepId to action.answer)
                state.copy(answers = answers).resolveCheck(action.stepId, action.result, action.counts)
            }
        }

        is LessonAction.TryMissed -> {
            if (state.phase == LessonPhase.Playing && state.currentStep?.id == action.stepId) {
                state.copy(checkFailed = false, missedTry = action.result)
            } else {
                state
            }
        }

        is LessonAction.CheckFailed -> {
            state.failCheck(action)
        }

        is LessonAction.CheckConfirmed -> {
            state.confirmCheck(action)
        }

        is LessonAction.TakeDisputed -> {
            state.uncountTake(action.stepId)
        }

        is LessonAction.RunStarted -> {
            state.startRun(action, now)
        }

        is LessonAction.PicturesRead -> {
            state.withPictures(action.fresh, action.openedAt, now)
        }

        is LessonAction.RunResynced -> {
            state.resync(action, now)
        }

        is LessonAction.RunRefused -> {
            state.copy(run = LessonRun.Refused(action.refusal))
        }

        is LessonAction.CompletionSaved -> {
            state.withCompletion { it.copy(status = CompletionStatus.Saved, result = action.result, saveFailures = 0) }
        }

        LessonAction.CompletionFailed -> {
            state.withCompletion { it.copy(status = CompletionStatus.Failed, saveFailures = it.saveFailures + 1) }
        }

        LessonAction.CompletionRetried -> {
            state.withCompletion { it.copy(status = CompletionStatus.Saving) }
        }
    }

/** Under a first miss, the learner's first change to their answer does what Try again does. */
private fun LessonPlayerState.selectAnswer(action: LessonAction.SelectAnswer): LessonPlayerState {
    if (phase != LessonPhase.Playing) return this
    if (currentStep?.practice != null) {
        if (action.stepId != currentStep?.id || bridge) return this
        // Touching the same thing again is another try.
        if (answers[action.stepId] == action.answer) return if (missedTry == null) this else copy(missedTry = null)
    }
    val changed = if (answers[action.stepId] == action.answer) this else copy(missedTry = null)
    val answer = action.answer ?: return changed.copy(answers = answers - action.stepId, checkFailed = false, checkIssue = null)
    return changed.copy(answers = answers + (action.stepId to answer))
}

private fun LessonPlayerState.continueFrom(now: Long): LessonPlayerState {
    if (phase == LessonPhase.Feedback) return advance(now)

    val step = currentStep ?: return this

    if (phase != LessonPhase.Playing) return this
    if (bridge) return copy(startedPractices = startedPractices + step.id, stepStartedAt = now)
    if (waitsForDrawing(step)) return this
    if (step.isReadStep) return continueReading(now)

    return this
}

private fun LessonPlayerState.startChecking(): LessonPlayerState =
    if (phase == LessonPhase.Playing &&
        missedTry == null
    ) {
        copy(checkFailed = false, checkIssue = null, phase = LessonPhase.Checking)
    } else {
        this
    }

private fun LessonPlayerState.failCheck(action: LessonAction.CheckFailed): LessonPlayerState =
    if (phase == LessonPhase.Checking) copy(checkFailed = true, checkIssue = action.issue, phase = LessonPhase.Playing) else this

private fun LessonPlayerState.confirmCheck(action: LessonAction.CheckConfirmed): LessonPlayerState {
    val id = action.stepId
    val current = results[id]?.takeIf { it.attemptId == action.attemptId }?.copy(savedMistake = action.savedMistake)
    val setAside = firstAttempts[id]?.takeIf { it.result.attemptId == action.attemptId }

    return copy(
        results = if (current != null) results + (id to current) else results,
        firstAttempts =
            if (setAside != null) {
                firstAttempts + (id to setAside.copy(result = setAside.result.copy(savedMistake = action.savedMistake)))
            } else {
                firstAttempts
            },
    )
}

private fun LessonPlayerState.withCompletion(change: (LessonCompletion) -> LessonCompletion): LessonPlayerState =
    completion?.let { copy(completion = change(it)) } ?: this

/** Starts over in authored order. A canvas starts over only where its answer changes. */
private fun LessonPlayerState.resumeFrom(
    answers: List<RunAnswer>,
    now: Long,
    place: LessonPlace?,
): LessonPlayerState {
    val (openers, own) = steps.values.partition { it.id in openerIds }
    val fresh =
        LessonPlayerState.initial(
            lessonId,
            own,
            now,
            openers.takeUnless { phase == LessonPhase.Completed }.orEmpty(),
            targetLanguage,
        )
    val restore = skillRestore.takeIf { notice == LessonNotice.SkillSkipped }
    val before = restore?.let(::putBack) ?: this
    val skipped = before.skippedWritingStepIds.filterNot { it in before.results }
    val unavailable = before.unavailableStepIds
    val isGuess = { id: String -> steps[id]?.content is StepContent.Guess && resumedPlace == null }
    val available =
        fresh.copy(
            answers = this.answers.filterKeys(isGuess),
            queue = fresh.queue.filterNot { it in unavailable || it in skipped },
            results = results.filterKeys(isGuess),
            rounds = rounds,
            skippedWritingStepIds = skipped,
            drawnWork = drawnWork,
        )

    if (available.queue.isEmpty()) return this

    val resumed = available.resume(answers, now, place).copy(run = run, unavailableStepIds = unavailable)
    val changed = (this.answers.keys + resumed.answers.keys).filterTo(mutableSetOf()) { this.answers[it] != resumed.answers[it] }
    if (resumed.practiceWork != practiceWork) resumed.currentStep?.id?.let { changed.add(it) }
    val restarted = resumed.copy(rounds = resumed.rounds + changed.associateWith { round(it) + 1 })
    return if (restore != null) restarted.skipSkill(restore.skill, opening = true, now = now) else restarted
}

private fun LessonPlayerState.startRun(
    action: LessonAction.RunStarted,
    now: Long,
): LessonPlayerState {
    val carried =
        action.answers
            .filter { it.answeredAt < action.startedAt }
            .map(RunAnswer::stepId)
            .toSet()
    val answers = withHeld(action.answers, action.heldAnswers, steps).filter { it.stepId in steps }
    val started =
        copy(run = LessonRun.Started(action.runId, action.hyperdrive, carried))
            .skipSteps(action.optionalStepIds, now)

    if (action.keepsScreen) {
        val protected = action.workedStepIds + listOfNotNull(currentStep?.id)
        return started.fillUntouched(answers, action.workedStepIds, now).restorePlace(action.place, protected)
    }
    // An answer that counts neither way has no verdict to compare, so only placing the run again shows it.
    val showsTheRun =
        answers.all { it.result.checked } && missedTry == null && action.place == null && resumedPlace == null &&
            firstVerdicts == runVerdicts(answers)
    if (showsTheRun && phase != LessonPhase.Completed) {
        return started.fillUntouched(answers, action.workedStepIds, now)
    }

    return started.resumeFrom(answers, now, action.place)
}

/**
 * The server's answers, then the device's held ones in turn. One the server has too was saved and only its reply was lost, and
 * the server records nothing on a screen once a right answer settles it.
 */
internal fun withHeld(
    answers: List<RunAnswer>,
    held: List<RunAnswer>,
    steps: Map<String, LessonStep>,
): List<RunAnswer> =
    held
        .filterNot { own -> answers.any { it.stepId == own.stepId && it.answer == own.answer } }
        .fold(answers) { all, answer ->
            val isSettled = steps[answer.stepId]?.isSettled(all.filter { it.stepId == answer.stepId }) == true
            if (isSettled) all else all + answer
        }

/**
 * Pictures drawn since are restored first; then every screen the server has no answer for is marked with why, and the
 * learner lands on the first of them with the whole lesson around it.
 */
private fun LessonPlayerState.resync(
    action: LessonAction.RunResynced,
    now: Long,
): LessonPlayerState {
    if (phase != LessonPhase.Completed) return this

    val started = run as? LessonRun.Started

    if (started != null && action.runId != null && action.runId != started.runId) {
        return withCompletion { it.copy(status = CompletionStatus.Failed, saveFailures = it.saveFailures + 1) }
    }

    val available = skipSteps(action.optionalStepIds, now)
    val drawn = action.pictures.filterKeys { it in available.unavailableStepIds && it !in action.optionalStepIds }
    val resumed =
        available
            .copy(
                steps = available.steps.mapValues { (id, step) -> drawn[id]?.let { step.copy(image = it, imagePending = false) } ?: step },
                unavailableStepIds = available.unavailableStepIds - drawn.keys,
            ).resumeFrom(action.answers, now, action.place ?: resumedPlace)
            .restorePlace(localPlace)
            .copy(localPlace = localPlace)
    val missing = resumed.queue.distinct().filter { resumed.steps[it]?.isAnswerable == true && it !in resumed.results }
    val first =
        missing.firstOrNull() ?: return withCompletion { it.copy(status = CompletionStatus.Failed, saveFailures = it.saveFailures + 1) }
    val recovery = missing.associateWith { if (it in drawn) LessonNotice.PictureReady else LessonNotice.AnswerNotSaved }

    return resumed.copy(recovery = recovery, completion = null).enterPosition(resumed.queue.indexOf(first), now)
}
