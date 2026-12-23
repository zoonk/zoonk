package com.zoonk.android.feature.practice.block

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.LifecycleStartEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.feature.activities.play.LocalLeftHanded
import com.zoonk.android.feature.activities.play.MicrophoneNote
import com.zoonk.android.feature.activities.play.NoMicrophoneButton
import com.zoonk.android.feature.activities.play.PlayBar
import com.zoonk.android.feature.activities.play.PlayBridgePages
import com.zoonk.android.feature.activities.play.PlayFrame
import com.zoonk.android.feature.activities.play.PlayMenuItems
import com.zoonk.android.feature.activities.play.PlaySet
import com.zoonk.android.feature.activities.play.PlaySetView
import com.zoonk.android.feature.activities.play.PlayStage
import com.zoonk.android.feature.activities.play.PlayWork
import com.zoonk.android.feature.activities.play.PlayedPages
import com.zoonk.android.feature.activities.play.fits
import com.zoonk.android.feature.activities.play.partSegments
import com.zoonk.android.feature.activities.play.rememberLeftHanded
import com.zoonk.android.feature.activities.play.rememberPlaySet
import com.zoonk.android.feature.activities.play.rememberPlayStart
import com.zoonk.android.feature.activities.play.says
import com.zoonk.android.feature.activities.play.toPlayedSet
import com.zoonk.android.feature.practice.RunLoading
import com.zoonk.android.feature.session.LocalStudyBlockSkip
import com.zoonk.android.feature.session.TaskBlockMenu
import com.zoonk.android.feature.session.blockTitle
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.StepTitle
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.TaskSegments
import com.zoonk.android.ui.components.enterHint
import com.zoonk.android.ui.components.taskColumn
import com.zoonk.android.ui.scaffold.ResultScreen
import com.zoonk.api.models.StudyBlock
import com.zoonk.api.models.StudyBlockCompletion

/** An instrument course's practice, Review or stage end: one set, then what it earned. */
@Composable
internal fun PlayBlock(
    key: BlockKey,
    block: StudyBlock,
    set: PlaySet,
    session: AuthenticatedSession,
    app: AppContainer,
    onClose: () -> Unit,
    finished: @Composable (StudyBlockCompletion) -> Unit,
) {
    val viewModel =
        viewModel(key = "playBlock:${key.blockId}:${session.accountId}") {
            PlayBlockViewModel(key, app.questionBlocks, app.drafts.open(session, "play:${key.blockId}", PlayWork.serializer()))
        }
    val opening by viewModel.opening.collectAsStateWithLifecycle()
    val finish by viewModel.finish.collectAsStateWithLifecycle()

    when (val done = finish) {
        is PlayBlockViewModel.Finish.Done -> {
            finished(done.completion)
        }

        else -> {
            val kept = opening
            if (kept == null) {
                RunLoading(onClose)
            } else {
                CompositionLocalProvider(LocalLeftHanded provides rememberLeftHanded(app.learningProfile)) {
                    ResultScreen { PlayBlockSet(key, block, set, kept.kept, viewModel, done, onClose) }
                }
            }
        }
    }
}

@Composable
private fun PlayBlockSet(
    key: BlockKey,
    block: StudyBlock,
    set: PlaySet,
    kept: PlayWork?,
    viewModel: PlayBlockViewModel,
    finish: PlayBlockViewModel.Finish,
    onClose: () -> Unit,
) {
    val model = rememberPlaySet(key.blockId.toString(), set, kept?.takeIf { it.fits(set) })
    val requestStart = rememberPlayStart(model)
    val start = { requestStart(false) }
    val snapshot = model.snapshot
    val work = snapshot.toKeep
    val isDone = snapshot.stage == PlayStage.Done
    val isPlaying = !isDone && (work.isStarted || model.isOpening)

    LaunchedEffect(work, isDone) { if (work.isStarted) viewModel.keep(work, isDone) }
    LifecycleStartEffect(viewModel) { onStopOrDispose { viewModel.flush() } }

    PlayFrame(
        model = model,
        title = blockTitle(block),
        isPlaying = isPlaying,
        onClose = onClose,
        actions = {
            TaskBlockMenu(
                LocalStudyBlockSkip.current,
                other = if (isPlaying) ({ close -> PlayMenuItems(model, start, close) }) else null,
            )
        },
        progress = {
            val done = if (isDone) set.parts.size else work.part
            Box(
                Modifier
                    .fillMaxWidth()
                    .wrapContentWidth(Alignment.CenterHorizontally)
                    .taskColumn()
                    .padding(bottom = 8.dp),
            ) {
                TaskSegments(partSegments(set.parts.size, done), contentDescription = stringResource(R.string.player_progress), done = done)
            }
        },
        note =
            when {
                !isPlaying && !isDone && !model.hasListened -> {
                    { MicrophoneNote() }
                }

                finish == PlayBlockViewModel.Finish.Failed -> {
                    { Text(stringResource(R.string.player_practice_error), color = MaterialTheme.colorScheme.error) }
                }

                else -> {
                    null
                }
            },
        bottomBar = {
            when {
                isPlaying -> {
                    PlayBar(model, start)
                }

                isDone -> {
                    val isSaving = finish == PlayBlockViewModel.Finish.Saving
                    TaskActionBar {
                        TaskActions { main ->
                            OutlinedButton(
                                enabled = !isSaving,
                                onClick = {
                                    viewModel.startAgain()
                                    requestStart(true)
                                },
                            ) { Text(stringResource(R.string.activities_play_again)) }
                            Button(
                                onClick = { viewModel.finish(work.toPlayedSet(set)) },
                                modifier = main,
                                busy = isSaving,
                                trailingIcon = enterHint(),
                            ) { Text(stringResource(R.string.activities_play_continue)) }
                        }
                    }
                }

                else -> {
                    TaskActionBar {
                        TaskActions { main ->
                            NoMicrophoneButton(onClick = { model.start(along = true) })
                            Button(onClick = start, modifier = main, trailingIcon = enterHint()) {
                                Text(stringResource(R.string.activities_play_start))
                            }
                        }
                    }
                }
            }
        },
    ) {
        when {
            isPlaying -> {
                PlaySetView(model)
            }

            isDone -> {
                PlayedPages(set, work.toPlayedSet(set), title = {
                    StepTitle(
                        stringResource(if (work.listened) set.says.played else set.says.playedAlong),
                    )
                })
            }

            else -> {
                PlayBridgePages(model) { StepTitle(stringResource(R.string.activities_play_keep_in_sight)) }
            }
        }
    }
}
