package com.zoonk.android.feature.player

import androidx.compose.foundation.layout.RowScope
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import com.zoonk.android.feature.story.Story
import com.zoonk.android.feature.story.StoryBeat
import com.zoonk.android.feature.story.StoryOpening
import com.zoonk.android.feature.story.StoryTask
import com.zoonk.android.feature.story.storyBeats
import com.zoonk.android.feature.story.storyNext
import com.zoonk.android.navigation.AppRoute
import com.zoonk.api.models.StudyBlockCompletion

/** A finished block's story, which ends on what comes next in its goal; [onLeave] goes there when it isn't ready to start. */
@Composable
fun BlockStory(
    completion: StudyBlockCompletion,
    task: StoryTask,
    onLeave: (AppRoute) -> Unit,
    onClose: () -> Unit,
    navigate: (AppRoute) -> Unit,
    beats: List<StoryBeat> = remember(completion, task) { completion.storyBeats(task) },
    testedOut: Boolean = false,
    headerActions: @Composable RowScope.() -> Unit = {},
    opening: (@Composable (StoryOpening) -> Unit)? = null,
    secondAction: (@Composable (StoryBeat) -> Unit)? = null,
) {
    val next = remember(completion) { completion.storyNext }
    Story(
        beats = beats,
        live = true,
        onClose = onClose,
        navigate = navigate,
        testedOut = testedOut,
        headerActions = headerActions,
        opening = opening,
        next = next,
        onDone = { onLeave(next.route) },
        secondAction = secondAction,
    )
}
