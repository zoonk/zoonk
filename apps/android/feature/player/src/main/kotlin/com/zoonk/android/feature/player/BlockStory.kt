package com.zoonk.android.feature.player

import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.RowScope
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import com.zoonk.android.feature.story.Story
import com.zoonk.android.feature.story.StoryBeat
import com.zoonk.android.feature.story.StoryOpening
import com.zoonk.android.feature.story.StoryTask
import com.zoonk.android.feature.story.queue
import com.zoonk.android.feature.story.storyBeats
import com.zoonk.android.navigation.AppRoute
import com.zoonk.api.models.StudyBlockCompletion

/** Main's `SessionStory`: what one of the day's tasks earned, ending on Up next, or going where the day goes on. */
@Composable
fun BlockStory(
    completion: StudyBlockCompletion,
    task: StoryTask,
    move: SessionMove,
    onContinue: () -> Unit,
    onClose: () -> Unit,
    navigate: (AppRoute) -> Unit,
    beats: List<StoryBeat> = remember(completion, task) { completion.storyBeats(task) },
    testedOut: Boolean = false,
    headerActions: @Composable RowScope.() -> Unit = {},
    opening: (@Composable (StoryOpening) -> Unit)? = null,
    secondAction: (@Composable (StoryBeat) -> Unit)? = null,
    duelScreen: (@Composable ColumnScope.(StoryBeat.DuelOutcome, arrives: Boolean) -> Unit)? = null,
) {
    Story(
        beats = beats,
        live = true,
        onClose = onClose,
        navigate = navigate,
        testedOut = testedOut,
        headerActions = headerActions,
        opening = opening,
        queue = completion.queue,
        onDone = onContinue,
        doneBusy = move.busy,
        doneNote = move.failed?.let { failed -> { SessionMoveFailure(failed) } },
        secondAction = secondAction,
        duelScreen = duelScreen,
    )
}
