package com.zoonk.android.feature.player.engine

import androidx.compose.runtime.Immutable
import com.zoonk.android.feature.activities.assignmentPairs
import com.zoonk.android.feature.player.drawing.DrawnScreen
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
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

/** Whether each situation of a drawn board went to its place on the first tap; null on any other step. */
internal fun LessonPlayerState.firstTaps(stepId: String): List<Boolean>? {
    val step = steps[stepId]?.takeIf { it.isDrawnBoard } ?: return null
    val pairs = (answers[stepId] as? LessonAnswer.Activity)?.answer?.assignmentPairs ?: return null
    val board = (step.content as StepContent.Activity).content as CategorizeContent
    return board.value.fields.items
        .map { pairs[it.id] == it.groupId }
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
): LessonPlayerState = if (drawnWork[stepId] == work) this else copy(drawnWork = drawnWork + (stepId to work))
