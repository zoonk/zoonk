package com.zoonk.android.feature.session

import androidx.compose.runtime.Composable
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.app.AppContainer
import com.zoonk.android.feature.story.UpNextStory
import com.zoonk.android.feature.wait.rememberFirstLessonTries
import com.zoonk.android.navigation.AppNavigator

/** Up next as a story's last screen, drawn at once from what the finished task's result says comes next, with the cap that holds it. */
@Composable
fun StoryUpNext(
    input: UpNextStory,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val viewModel = viewModel(key = "story-up-next") { UpNextViewModel(app) }
    val skips = viewModel(key = "story-up-next-skip") { StopSkipViewModel(app) }
    val came = viewModel.came
    val next = came ?: input.next
    val stop = next.next ?: return

    // The cap the result named holds only the stop it named, not one that came after.
    val held = input.held?.takeIf { came == null && stop.kind == StopKind.Lesson && stop.status == StopStatus.Todo }
    UpNextScreen(
        ShownStop(input.goalId, next, stop, limit = held),
        viewModel,
        skips,
        navigator,
        app.snackbars,
        lessonsFor = { goal, lesson -> rememberFirstLessonTries(app, goal, lesson, navigator::open) },
        onClose = input.end.onClose,
        story = input.end,
        extra = input.extra.takeIf { came == null },
    )
}
