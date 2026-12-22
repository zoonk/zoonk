package com.zoonk.android.feature.activities.play

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.key
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.player.LessonTitle
import com.zoonk.android.ui.components.LocalTaskBarKeys
import com.zoonk.android.ui.components.TaskBarKey
import com.zoonk.android.ui.components.TaskBarKeys
import com.zoonk.android.ui.components.screenKeys
import com.zoonk.android.ui.components.taskColumn
import com.zoonk.android.ui.scaffold.ResultPages
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.api.models.PlayedSet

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

/** Why the phone is about to ask for the microphone. */
@Composable
fun MicrophoneNote() {
    val quiet = MaterialTheme.colorScheme.onSurfaceVariant

    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Icon(painterResource(R.drawable.ic_mic), contentDescription = null, Modifier.size(20.dp), tint = quiet)
        Text(stringResource(R.string.activities_play_listens_here), color = quiet, style = MaterialTheme.typography.bodyMedium)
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
    played: PlayedSet,
    title: @Composable ColumnScope.() -> Unit,
    explanation: @Composable ColumnScope.() -> Unit = {},
) = ResultPages(
    withMoment = false,
    columnModifier = Modifier.taskColumn(),
    done = title,
    next = {
        PlayedStrips(set, played)
        explanation()
    },
)
