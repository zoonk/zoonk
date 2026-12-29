package com.zoonk.android.feature.player.engine

import com.zoonk.android.feature.catalog.toUuidOrNull
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.StepResult
import com.zoonk.api.models.LessonPlace
import com.zoonk.api.models.LessonPlaceExample
import com.zoonk.api.models.LessonPlaceGuess
import com.zoonk.api.models.LessonPlaceMissing
import com.zoonk.api.models.LessonPracticeRetry

internal fun LessonPlayerState.recordPlace(
    before: LessonPlayerState,
    action: LessonAction,
): LessonPlayerState {
    if (this === before || quickCheck != null || before.quickCheck != null || phase == LessonPhase.Completed) return this
    val step = currentStep ?: return this
    if (step.id in openerIds) return this
    if (original != null || before.original != null) {
        val id = step.id.toUuidOrNull() ?: return this
        val prior =
            before.localPlace ?: before.resumedPlace ?: LessonPlace(
                atMap = false,
                examples = emptyList(),
                guesses = emptyList(),
                missing = emptyList(),
                samples = emptyList(),
                stepId = id,
                round = practiceRound,
                view = LessonPlace.View.DEBRIEF,
            )
        val revision = (prior.retry?.revision ?: 0) + 1
        val draft =
            when (action) {
                is LessonAction.CheckResolved -> {
                    if (original == null) null else return this
                }

                is LessonAction.SelectAnswer, is LessonAction.PracticeEdit, is LessonAction.PracticeHint -> {
                    nextDraft(prior.retry?.draft) ?: return this
                }

                else -> {
                    return copy(localPlace = before.localPlace)
                }
            }
        return copy(
            localPlace = prior.copy(retry = LessonPracticeRetry(revision = revision, round = practiceRound, stepId = id, draft = draft)),
        )
    }
    val entered = step.id != before.currentStep?.id
    val practice = step.keepsWork
    val prior = localPlace ?: resumedPlace
    val retry = practice && practiceRound == 1L
    val changed =
        when (action) {
            is LessonAction.CheckResolved -> step.content is StepContent.Guess || practice
            is LessonAction.DontKnow, is LessonAction.RunResynced -> true
            is LessonAction.SelectAnswer, is LessonAction.PracticeEdit, is LessonAction.PracticeHint -> practice
            LessonAction.Continue -> entered || before.bridge || revealed != before.revealed
            LessonAction.ExplainFirst -> entered
            is LessonAction.DrawnWorked -> before.waitsForDrawing(step) && !waitsForDrawing(step)
            is LessonAction.SkipSkill -> entered && !action.opening
            else -> false
        }
    if (!changed || (!retry && queue.indexOf(step.id) != position)) return this

    val atMap = step.id == LESSON_MAP_STEP_ID || prior?.atMap == true
    val authored = lessonStepIds
    val last = authored.indexOf(prior?.stepId?.toString())
    if (prior?.round == 1L && !retry && step.id != LESSON_MAP_STEP_ID) return this
    val reached =
        if (retry) {
            authored.indexOf(step.id)
        } else if (atMap) {
            authored.lastIndex
        } else {
            maxOf(last, authored.indexOf(step.id))
        }
    val id = authored.getOrNull(reached)?.toUuidOrNull() ?: return this
    val stepId = step.id.toUuidOrNull()
    val guess = step.content is StepContent.Guess && step.id in results && step.id !in before.results
    val option = (answers[step.id] as? LessonAnswer.Hook)?.optionId
    val sample = action is LessonAction.DontKnow && step.id in skippedWritingStepIds
    val guesses = prior?.guesses.orEmpty()
    val examples = prior?.examples.orEmpty()
    val samples = prior?.samples.orEmpty()
    if (practice && id != stepId) return this
    val ahead = prior?.takeIf { !atMap && id != stepId && it.stepId == id }
    val view =
        when {
            !practice -> ahead?.view

            // The lesson's endings have no practice around them, so nothing to look back on.
            (step.content as? StepContent.Activity)?.drawn != null -> LessonPlace.View.EXERCISE

            phase == LessonPhase.Feedback -> LessonPlace.View.DEBRIEF

            bridge -> LessonPlace.View.BRIDGE

            else -> LessonPlace.View.EXERCISE
        }
    val previous = prior?.takeIf { it.stepId == id && it.round == practiceRound }?.draft
    val next =
        LessonPlace(
            stepId = id,
            retry = prior?.retry,
            view = view,
            round = ahead?.round ?: practiceRound.takeIf { practice },
            draft = ahead?.draft ?: if (view == LessonPlace.View.EXERCISE) nextDraft(previous) ?: previous else null,
            atMap = atMap,
            guesses =
                if (guess && stepId != null) {
                    guesses + LessonPlaceGuess(stepId = stepId, optionId = option)
                } else {
                    guesses
                },
            examples =
                seenHere(step)?.takeIf { stepId != null }?.let { shown ->
                    examples.filterNot { it.stepId == stepId } + LessonPlaceExample(stepId = requireNotNull(stepId), shown = shown)
                } ?: examples,
            samples = if (sample && stepId != null) samples + stepId else samples,
            missing =
                recovery.mapNotNull { (key, reason) ->
                    if (key in results || key in firstVerdicts) return@mapNotNull null
                    val missingId = key.toUuidOrNull() ?: return@mapNotNull null
                    LessonPlaceMissing(stepId = missingId, pictureReady = reason == LessonNotice.PictureReady)
                },
        )
    return copy(localPlace = next)
}

/** What the learner has been through on [step] before it lets them go on; null on a screen that holds nobody. */
private fun LessonPlayerState.seenHere(step: LessonStep): Long? =
    when {
        step.content is StepContent.WorkedExample -> (revealed[step.id] ?: 1).toLong()
        (step.drawnPlay != null || step.shownTool != null) && step.id in drawnWork && !waitsForDrawing(step) -> 1
        else -> null
    }

internal fun StepContent.TypedAnswer.sample() = StepResult(isCorrect = false, checked = false, correctAnswer = content.sampleAnswer)

internal fun LessonPlayerState.restorePlace(
    saved: LessonPlace?,
    protected: Set<String> = emptySet(),
): LessonPlayerState {
    if (saved == null || saved.stepId.toString() !in steps) return this
    val picks = answers.toMutableMap()
    val feedback = results.toMutableMap()
    val shown = revealed.toMutableMap()
    val skipped = skippedWritingStepIds.toMutableSet()
    val missing = recovery.toMutableMap()
    val played = drawnWork.toMutableMap()

    for (guess in saved.guesses) {
        val id = guess.stepId.toString()
        if (id in protected || id in feedback) continue
        val result = revealGuess(steps[id] ?: continue, guess.optionId) ?: continue
        guess.optionId?.let { picks[id] = LessonAnswer.Hook(it) }
        feedback[id] = result
    }
    for (example in saved.examples) {
        val id = example.stepId.toString()
        if (id in protected) continue
        steps[id]?.playedThrough?.let { played.putIfAbsent(id, it) }
        val content = steps[id]?.content as? StepContent.WorkedExample ?: continue
        val count =
            example.shown
                .coerceAtMost(
                    content.content.steps.size
                        .toLong(),
                ).toInt()
        shown[id] = maxOf(shown[id] ?: 1, count)
    }
    for (sample in saved.samples) {
        val id = sample.toString()
        val content = steps[id]?.content as? StepContent.TypedAnswer ?: continue
        if (id in protected || id in feedback || steps[id]?.isWritingStep != true) continue
        feedback[id] = content.sample()
        skipped += id
    }
    for (mark in saved.missing) {
        val id = mark.stepId.toString()
        if (id in queue && id !in feedback && steps[id]?.isAnswerable == true) {
            missing[id] = if (mark.pictureReady) LessonNotice.PictureReady else LessonNotice.AnswerNotSaved
        }
    }

    return copy(
        answers = picks,
        drawnWork = played,
        results = feedback,
        revealed = shown,
        recovery = missing,
        skippedWritingStepIds = skipped.toList(),
        resumedPlace = saved,
    )
}

internal fun LessonPlace?.withPendingPractice(
    pending: LessonPlace?,
    steps: List<String>,
): LessonPlace? {
    val latest = listOfNotNull(this?.retry, pending?.retry).filter { it.stepId.toString() in steps }.maxByOrNull { it.revision }
    val place = withPendingExercise(pending, steps) ?: pending?.takeIf { latest != null }
    return place?.copy(retry = latest)
}

/** [other] is a place the server never heard of: the furthest screen of the two, with what each saw. */
internal fun LessonPlace?.adding(
    other: LessonPlace?,
    steps: List<String>,
): LessonPlace? {
    if (other == null || other.stepId.toString() !in steps) return this
    if (this == null) return other
    val reached = compareBy<LessonPlace>({ it.atMap }, { it.round ?: 0 }, { steps.indexOf(it.stepId.toString()) })
    val (ahead, behind) = if (reached.compare(other, this) > 0) other to this else this to other
    val here = listOf(ahead, behind).filter { it.stepId == ahead.stepId && (it.round ?: 0) == (ahead.round ?: 0) }
    val views = listOf(LessonPlace.View.BRIDGE, LessonPlace.View.EXERCISE, LessonPlace.View.DEBRIEF)
    val view = here.mapNotNull { it.view }.maxByOrNull(views::indexOf)
    return ahead.copy(
        view = view,
        draft = here.mapNotNull { it.draft }.maxByOrNull { it.revision }.takeIf { view == LessonPlace.View.EXERCISE },
        retry = listOfNotNull(ahead.retry, behind.retry).maxByOrNull { it.revision },
        examples = (ahead.examples + behind.examples).sortedByDescending { it.shown }.distinctBy { it.stepId },
        guesses = (ahead.guesses + behind.guesses).distinctBy { it.stepId },
        samples = (ahead.samples + behind.samples).distinct(),
    )
}

private fun LessonPlace?.withPendingExercise(
    pending: LessonPlace?,
    steps: List<String>,
): LessonPlace? {
    if (pending?.draft == null || pending.view != LessonPlace.View.EXERCISE || pending.stepId.toString() !in steps) return this
    if (this == null) return pending
    if (atMap) return this
    val localRound = pending.round ?: 0
    val remoteRound = round ?: 0
    if (localRound != remoteRound) return if (localRound > remoteRound) pending else this
    if (stepId != pending.stepId) return if (steps.indexOf(pending.stepId.toString()) > steps.indexOf(stepId.toString())) pending else this
    if (view == LessonPlace.View.DEBRIEF || (draft?.revision ?: 0) >= (pending.draft?.revision ?: 0)) return this
    return copy(view = pending.view, round = pending.round, draft = pending.draft)
}
