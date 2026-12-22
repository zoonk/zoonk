package com.zoonk.android.feature.activities.play

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.key
import com.zoonk.android.feature.player.LessonTitle
import com.zoonk.android.ui.components.LocalTaskBarKeys
import com.zoonk.android.ui.components.TaskBarKey
import com.zoonk.android.ui.components.TaskBarKeys
import com.zoonk.android.ui.components.screenKeys
import com.zoonk.android.ui.components.taskColumn
import com.zoonk.android.ui.scaffold.ResultPages
import com.zoonk.android.ui.scaffold.TaskScaffold

/** The task a set is played in, in a lesson or a block of its own. While it plays, its tune names the screen. */
@Composable
fun PlayFrame(
    model: PlaySetModel,
    title: String,
    isPlaying: Boolean,
    onClose: () -> Unit,
    actions: @Composable RowScope.() -> Unit,
    progress: @Composable () -> Unit,
    bottomBar: @Composable () -> Unit,
    note: (@Composable () -> Unit)? = null,
    content: @Composable () -> Unit,
) {
    val barKeys = remember { TaskBarKeys(mainButtons = true) }
    val tune = model.set.parts[model.snapshot.work.part].title

    TaskScaffold(
        onClose = onClose,
        modifier =
            Modifier.screenKeys { event ->
                when (event.key) {
                    Key.Enter, Key.NumPadEnter -> barKeys.press(TaskBarKey.Main)
                    Key.Escape -> true.also { onClose() }
                    else -> false
                }
            },
        title = { LessonTitle(tune?.takeIf { isPlaying } ?: title) },
        actions = actions,
        bottomBar = { CompositionLocalProvider(LocalTaskBarKeys provides barKeys, content = bottomBar) },
        note = note,
    ) { padding ->
        Column(Modifier.fillMaxSize().padding(padding)) {
            progress()
            Box(Modifier.weight(1f).fillMaxWidth()) { content() }
        }
    }
}

/** Before the set: where the phone goes, over [words] that say what comes. */
@Composable
fun PlayBridgePages(
    model: PlaySetModel,
    words: @Composable ColumnScope.() -> Unit,
) = ResultPages(
    withMoment = false,
    columnModifier = Modifier.taskColumn(),
    done = words,
    next = { PlayBridgePicture(model) },
)

/** After it: the learner's own set, between its [title] and what's true whatever was heard. */
@Composable
fun PlayedPages(
    set: PlaySet,
    work: PlayWork?,
    title: @Composable ColumnScope.() -> Unit,
    explanation: @Composable ColumnScope.() -> Unit = {},
) = ResultPages(
    withMoment = false,
    columnModifier = Modifier.taskColumn(),
    done = title,
    next = {
        PlayedStrips(set, work)
        explanation()
    },
)
