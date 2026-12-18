package com.zoonk.android.feature.player.engine

import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.SimulationContent
import com.zoonk.android.feature.player.model.Situation.Choice
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.StepResult
import com.zoonk.api.models.LessonPlace
import com.zoonk.api.models.LessonPlaceCase
import com.zoonk.api.models.LessonPlaceExample
import com.zoonk.api.models.LessonPlaceGuess
import com.zoonk.api.models.LessonPlaceMissing
import com.zoonk.api.models.SituationChoice
import java.util.UUID

private fun String.stepUuid(): UUID? = runCatching { UUID.fromString(this) }.getOrNull()

internal fun LessonPlayerState.recordPlace(
    before: LessonPlayerState,
    action: LessonAction,
): LessonPlayerState {
    if (this === before || quickCheck != null || before.quickCheck != null || phase == LessonPhase.Completed) return this
    val step = currentStep ?: return this
    val entered = step.id != before.currentStep?.id
    val changed =
        when (action) {
            is LessonAction.CheckResolved -> step.content is StepContent.Guess
            is LessonAction.DontKnow, is LessonAction.RunResynced -> true
            LessonAction.Continue -> entered || revealed != before.revealed
            LessonAction.SwitchOrder -> entered
            is LessonAction.SkipSkill -> entered && !action.opening
            else -> false
        }
    if (!changed || queue.indexOf(step.id) != position) return this

    val atMap = step.id == LESSON_MAP_STEP_ID || localPlace?.atMap == true
    val authored = lessonStepIds
    val last = authored.indexOf(localPlace?.stepId?.toString())
    val reached = if (atMap) authored.lastIndex else maxOf(last, authored.indexOf(step.id))
    val id = authored.getOrNull(reached)?.stepUuid() ?: return this
    val stepId = step.id.stepUuid()
    val confirmed = step.decision != null && step.id in revealed && step.id !in before.revealed
    val guess = step.content is StepContent.Guess && (confirmed || (step.id in results && step.id !in before.results))
    val option = (answers[step.id] as? LessonAnswer.Hook)?.optionId
    val sample = action is LessonAction.DontKnow && step.id in skippedWritingStepIds
    val case = step.content as? StepContent.Case
    val path = (case?.progress(answers[step.id], revealed[step.id] ?: 0) as? CaseProgress.Playing)?.confirmed
    val guesses = localPlace?.guesses.orEmpty()
    val examples = localPlace?.examples.orEmpty()
    val cases = localPlace?.cases.orEmpty()
    val samples = localPlace?.samples.orEmpty()
    val next =
        LessonPlace(
            stepId = id,
            atMap = atMap,
            guesses =
                if (guess && stepId != null) {
                    guesses.filterNot { it.stepId == stepId } + LessonPlaceGuess(stepId = stepId, optionId = option)
                } else {
                    guesses
                },
            examples =
                if (step.content is StepContent.WorkedExample && stepId != null) {
                    val shown = (revealed[step.id] ?: 1).toLong()
                    examples.filterNot { it.stepId == stepId } + LessonPlaceExample(stepId = stepId, shown = shown)
                } else {
                    examples
                },
            cases =
                if (path != null && stepId != null) {
                    cases.filterNot { it.stepId == stepId } +
                        LessonPlaceCase(stepId = stepId, choices = path.map { SituationChoice(it.beat, it.inputs, it.move) })
                } else {
                    cases
                },
            samples = if (sample && stepId != null) samples + stepId else samples,
            missing =
                recovery.mapNotNull { (key, reason) ->
                    if (key in results || key in firstVerdicts) return@mapNotNull null
                    val missingId = key.stepUuid() ?: return@mapNotNull null
                    LessonPlaceMissing(stepId = missingId, pictureReady = reason == LessonNotice.PictureReady)
                },
        )
    return copy(localPlace = next)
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

    for (guess in saved.guesses) {
        val id = guess.stepId.toString()
        if (id in protected || id in feedback) continue
        val step = steps[id] ?: continue
        val option = guess.optionId
        if (step.decision != null && step.content is StepContent.Guess && option != null) {
            picks[id] = LessonAnswer.Hook(option)
            shown[id] = 1
            continue
        }
        val result = revealGuess(step, option) ?: continue
        guess.optionId?.let { picks[id] = LessonAnswer.Hook(it) }
        feedback[id] = result
    }
    for (example in saved.examples) {
        val id = example.stepId.toString()
        val content = steps[id]?.content as? StepContent.WorkedExample ?: continue
        if (id in protected) continue
        val count =
            example.shown
                .coerceAtMost(
                    content.content.steps.size
                        .toLong(),
                ).toInt()
        shown[id] = maxOf(shown[id] ?: 1, count)
    }
    for (case in saved.cases) {
        val id = case.stepId.toString()
        val content = steps[id]?.content as? StepContent.Case ?: continue
        if (id in protected || id in feedback) continue
        val choices = case.choices.map { Choice(it.beat, it.move, it.inputs) }
        if (content.scene.runSituation(choices) == SituationRun.Invalid) continue
        if (choices.isNotEmpty()) picks[id] = LessonAnswer.Simulation(choices)
        shown[id] = choices.size + 1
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
        results = feedback,
        revealed = shown,
        recovery = missing,
        skippedWritingStepIds = skipped.toList(),
        resumedPlace = saved,
    )
}

/**
 * A world's decision row opens its lesson again on the screen where that decision is made (main's `getReplayPlace`): every
 * situation screen carries the same situation, so a kept decision from any of them replays on the lesson's run screen, with
 * the screens before it one tap back.
 */
fun replayPlace(
    steps: List<LessonStep>,
    replay: String?,
): LessonPlace? {
    if (steps.none { it.id == replay && it.content is StepContent.Simulation }) return null
    val decision = steps.find { (it.content as? StepContent.Simulation)?.content?.screen?.kind == SimulationContent.Kind.Run }
    val id = decision?.id?.stepUuid() ?: return null
    return LessonPlace(
        atMap = false,
        cases = emptyList(),
        examples = emptyList(),
        guesses = emptyList(),
        missing = emptyList(),
        samples = emptyList(),
        stepId = id,
    )
}
