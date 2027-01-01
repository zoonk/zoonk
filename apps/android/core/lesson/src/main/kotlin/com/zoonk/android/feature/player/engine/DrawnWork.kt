package com.zoonk.android.feature.player.engine

import androidx.compose.runtime.Immutable
import com.zoonk.android.feature.activities.assignmentPairs
import com.zoonk.android.feature.player.drawing.BoardProgress
import com.zoonk.android.feature.player.drawing.DrawnScreen
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.ui.components.TaskSegment
import kotlinx.serialization.Serializable
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentCategorizeValue as CategorizeContent

/** What the learner did on a screen where something happens on the drawing: where they left it, and whether they pressed there. */
@Immutable
@Serializable
data class DrawnWork(
    val place: Int,
    val isTried: Boolean = true,
)

val LessonStep.drawnPlay: DrawnScreen.Played? get() = (content as? StepContent.Explanation)?.drawn as? DrawnScreen.Played

/** The lesson's own endings, where each item is answered with a tap and put right at once. */
val LessonStep.isDrawnBoard: Boolean get() = (content as? StepContent.Activity)?.drawn != null

/** Each situation of a drawn board is a question of its own, so it has a segment of its own, judged by its first tap; null on any other step. */
internal fun LessonPlayerState.boardSegments(
    stepId: String,
    status: TaskSegment,
): List<TaskSegment>? {
    val step = steps[stepId]?.content as? StepContent.Activity
    val asks = step?.drawn?.content?.asks ?: return null
    val homes =
        (step.content as CategorizeContent)
            .value.fields.items
            .associate { it.id to it.groupId }
    val isCurrent = status == TaskSegment.Current
    val sent = (answers[stepId] as? LessonAnswer.Activity)?.answer?.assignmentPairs
    val made = if (isCurrent && sent == null) BoardProgress.read(practiceWork[BoardProgress.KEY]).reopened(asks.size) else null
    val landed = made?.landed ?: asks.size
    val taps = sent ?: made?.firstTaps

    return asks.mapIndexed { index, ask ->
        when {
            isCurrent && index > landed -> TaskSegment.Ahead
            status == TaskSegment.Ahead || taps == null || index >= landed -> status
            taps[ask.itemId] == homes[ask.itemId] -> TaskSegment.Right
            else -> TaskSegment.Wrong
        }
    }
}

/** Whether the lesson draws or runs what it teaches. */
val LessonPlayerState.isDrawn: Boolean
    get() =
        steps.values.any { step ->
            when (val content = step.content) {
                is StepContent.Explanation -> content.drawn != null
                is StepContent.Fact -> content.drawn != null
                else -> false
            }
        }

/** A screen of the lesson's own that shows a real tool at work. */
val LessonStep.shownTool: DrawnScreen.Tool? get() = (content as? StepContent.Explanation)?.drawn as? DrawnScreen.Tool

/** What's kept of a drawing or a tool that was played, on a device that doesn't know how; null on a screen with none. */
val LessonStep.playedThrough: DrawnWork?
    get() = if (shownTool != null) DrawnWork(place = 0) else drawnPlay?.let { DrawnWork(it.donePlace) }

/** A screen to watch or try waits for it to be done, except one they already went past. */
fun LessonPlayerState.waitsForDrawing(step: LessonStep): Boolean {
    val work = drawnWork[step.id]
    if (step.shownTool != null) return step.id !in passed && work == null
    val screen = step.drawnPlay ?: return false
    return step.id !in passed && (work == null || !work.isTried || !screen.isDoneAt(work.place))
}

fun LessonPlayerState.keepDrawnWork(
    stepId: String,
    work: DrawnWork,
): LessonPlayerState {
    val before = drawnWork[stepId]
    val step = steps[stepId]
    if (before == work || step == null) return this
    val kept = copy(drawnWork = drawnWork + (stepId to work))

    return when {
        waitsForDrawing(step) && !kept.waitsForDrawing(step) -> kept.copy(misses = emptyList())
        work.isTried && before?.isTried != true && step.isMissedAt(work.place) -> kept.copy(misses = misses + Miss(stepId, step.skillId))
        else -> kept
    }
}

/** It counts against nobody's score: it only says when the learner could use help. What comes out of a surprise is nobody's miss. */
private fun LessonStep.isMissedAt(place: Int): Boolean {
    val screen = drawnPlay as? DrawnScreen.Try ?: return false
    return screen.content.surprise != true && !screen.isDoneAt(place)
}

/** How many of a drawn board's situations were tapped wrong first; null on any other step. */
internal fun LessonPlayerState.missedSituations(stepId: String): Int? =
    if (steps[stepId]?.isDrawnBoard == true && stepId in answers) {
        boardSegments(stepId, TaskSegment.Done)?.count { it == TaskSegment.Wrong }
    } else {
        null
    }
