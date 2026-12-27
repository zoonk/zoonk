package com.zoonk.android.feature.player.engine

import androidx.compose.runtime.Immutable
import com.zoonk.android.feature.player.drawing.DrawnScreen
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import kotlinx.serialization.Serializable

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

/** A screen to watch or try waits for it to be done, except one they already went past. */
fun LessonPlayerState.waitsForDrawing(step: LessonStep): Boolean {
    val screen = step.drawnPlay ?: return false
    val work = drawnWork[step.id]
    return step.id !in passed && (work == null || !work.isTried || !screen.isDoneAt(work.place))
}

fun LessonPlayerState.keepDrawnWork(
    stepId: String,
    work: DrawnWork,
): LessonPlayerState = if (drawnWork[stepId] == work) this else copy(drawnWork = drawnWork + (stepId to work))
