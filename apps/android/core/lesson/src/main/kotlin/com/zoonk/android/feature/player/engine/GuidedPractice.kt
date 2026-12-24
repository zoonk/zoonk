package com.zoonk.android.feature.player.engine

import com.zoonk.android.feature.guide.GuideWork
import com.zoonk.android.feature.guide.GuidedTurn
import com.zoonk.android.feature.guide.endsInGoal
import com.zoonk.android.feature.guide.isGoal
import com.zoonk.android.feature.guide.playedTurns
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.ui.components.TaskSegment
import com.zoonk.api.models.PracticeGuide

val LessonStep.guide: PracticeGuide? get() = (content as? StepContent.Activity)?.guide

private val LessonPlayerState.activityAnswer get() = (answers[currentStep?.id] as? LessonAnswer.Activity)?.answer

private fun LessonPlayerState.guideWork(guide: PracticeGuide): GuideWork {
    activityAnswer.playedTurns?.let { return GuideWork.played(it, guide) }
    val work = GuideWork.decode(practiceWork[GuideWork.KEY], guide)
    // Its goal answered, a practice stands on the tool that reached it.
    return if (phase == LessonPhase.Feedback) work.copy(at = guide.turns.lastIndex) else work
}

/**
 * The practice's turn in view, while its guide is what plays it. The whole tool with a goal, and a practice answered without
 * its guide, are the lesson's own screen. The notebook asks a goal on its own, with the tool it's reached on.
 */
val LessonPlayerState.guided: GuidedTurn?
    get() {
        val guide = currentStep?.guide?.takeIf { phase != LessonPhase.Completed && !(notebook && it.endsInGoal) } ?: return null
        val answer = activityAnswer
        if (answer != null && answer.playedTurns == null && viewedTurn == null) return null
        val work = guideWork(guide)
        val index = (viewedTurn ?: work.at).coerceIn(guide.turns.indices)
        return GuidedTurn(guide, work, index, isReviewing = phase == LessonPhase.Feedback).takeUnless { it.turn.isGoal }
    }

/** One turn back, which only shows it again; null when Previous leaves the practice. */
fun LessonPlayerState.previousTurn(): LessonPlayerState? {
    if (phase != LessonPhase.Playing && phase != LessonPhase.Feedback) return null
    val shown = guided?.index ?: goalTurn() ?: return null
    return if (shown > 0) copy(viewedTurn = shown - 1) else null
}

/** The tool a practice ends on, which the lesson's own screen shows. */
private fun LessonPlayerState.goalTurn(): Int? {
    val guide = currentStep?.guide?.takeIf { it.endsInGoal && !notebook } ?: return null
    return guideWork(guide).at.takeIf { guide.turns[it].isGoal }
}

/** One turn on; null where the turn isn't done, or is the practice's last. */
fun LessonPlayerState.nextTurn(): LessonPlayerState? {
    val shown = guided ?: return null
    val at = shown.work.at
    return when {
        shown.index < at -> {
            copy(viewedTurn = (shown.index + 1).takeIf { it < at })
        }

        phase == LessonPhase.Playing && shown.progress.isDone && !shown.isLast -> {
            copy(practiceWork = practiceWork + (GuideWork.KEY to shown.work.copy(at = at + 1).encode()))
        }

        else -> {
            null
        }
    }
}

/** A segment a turn. Nobody is scored on them, so a turn passed is only done. */
internal fun LessonPlayerState.guideSegments(
    guide: PracticeGuide,
    segment: TaskSegment,
): List<TaskSegment> {
    if (segment != TaskSegment.Current) return guide.turns.map { if (segment == TaskSegment.Ahead) segment else TaskSegment.Done }
    val at = guideWork(guide).at
    return guide.turns.indices.map { index ->
        when {
            index < at -> TaskSegment.Done
            index == at -> TaskSegment.Current
            else -> TaskSegment.Ahead
        }
    }
}
