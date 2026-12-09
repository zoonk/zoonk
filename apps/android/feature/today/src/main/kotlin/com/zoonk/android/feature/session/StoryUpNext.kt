package com.zoonk.android.feature.session

import androidx.compose.runtime.Composable
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.app.AppContainer
import com.zoonk.android.feature.story.UpNextStory
import com.zoonk.android.navigation.AppNavigator

/** Up next as a story's last screen, drawn at once from what the finished task's result says comes next. */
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

    UpNextScreen(
        ShownStop(input.goalId, next, stop),
        viewModel,
        skips,
        navigator,
        app.snackbars,
        app.warmUps,
        onClose = input.end.onClose,
        story = input.end,
        extra = input.extra.takeIf { came == null },
    )
}
