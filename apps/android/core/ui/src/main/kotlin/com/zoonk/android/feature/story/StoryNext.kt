package com.zoonk.android.feature.story

import androidx.compose.runtime.Immutable
import com.zoonk.android.feature.session.GoalNextView
import com.zoonk.android.feature.session.afterTask
import com.zoonk.android.feature.session.toView
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.reached
import com.zoonk.api.models.StudyBlockCompletion
import java.util.UUID

/** What a finished task's result says comes next in its goal. */
@Immutable
data class StoryNext(
    val goalId: UUID?,
    val next: GoalNextView?,
    /** A chapter core offers to test out of, after a run of easy lessons. */
    val testOutChapterId: UUID? = null,
    /** The lesson-start cap holding the next stop, a lesson the learner can't start yet. */
    val held: Limit.Reached? = null,
) {
    /** Up next ends the story only for a stop with nothing to wait for; one still being written waits on its own screen. */
    val ready: GoalNextView.OnSet? get() = (next as? GoalNextView.OnSet)?.takeIf { goalId != null && it.next?.writing == false }

    /** Where the last Continue leads when Up next doesn't end the story. */
    val route: AppRoute get() = afterTask(goalId, next)
}

val StudyBlockCompletion.storyNext: StoryNext
    get() = StoryNext(goalId ?: finishedChapter?.goalId, goalNext?.toView(), testOutOffer?.chapterId, held?.reached())
