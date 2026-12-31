package com.zoonk.android.feature.player

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.width
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.player.engine.CompletionStatus
import com.zoonk.android.feature.player.engine.LessonAction
import com.zoonk.android.feature.player.engine.LessonPlayerState
import com.zoonk.android.feature.practice.SaveErrorText
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.SavingProgressTitle
import com.zoonk.android.ui.components.StepTitle
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.taskColumn
import com.zoonk.android.ui.scaffold.ResultPages
import com.zoonk.android.ui.theme.zoonk

@Composable
fun LessonCompletionView(
    state: LessonPlayerState,
    onReportSaveFailure: () -> Unit = {},
) {
    val completion = state.completion ?: return
    val title =
        when (completion.status) {
            CompletionStatus.Ready -> R.string.player_nothing_left_title
            CompletionStatus.Failed -> R.string.player_lesson_not_saved
            else -> R.string.player_saving_progress
        }

    ResultPages(
        withMoment = false,
        columnModifier = Modifier.taskColumn(),
        done = {
            Column(Modifier.semantics { liveRegion = LiveRegionMode.Polite }, verticalArrangement = Arrangement.spacedBy(16.dp)) {
                if (completion.status == CompletionStatus.Saving) {
                    SavingProgressTitle()
                } else {
                    StepTitle(stringResource(title))
                }
                when (completion.status) {
                    CompletionStatus.Ready -> {
                        Text(
                            stringResource(R.string.player_nothing_left_description),
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            style = MaterialTheme.typography.bodyLarge,
                        )
                    }

                    CompletionStatus.Failed -> {
                        SaveErrorText(
                            failures = completion.saveFailures,
                            textStyle = MaterialTheme.typography.bodyLarge,
                            onReport = onReportSaveFailure,
                            firstFailureMessage = null,
                        )
                    }

                    else -> {}
                }
            }
        },
        next = {},
    )
}

internal fun completionMainAction(
    state: LessonPlayerState,
    viewModel: LessonRunViewModel,
): (() -> Unit)? =
    when (state.completion?.status) {
        CompletionStatus.Ready, CompletionStatus.Failed -> {
            { viewModel.dispatch(LessonAction.CompletionRetried) }
        }

        else -> {
            null
        }
    }

@Composable
fun CompletionActions(
    state: LessonPlayerState,
    viewModel: LessonRunViewModel,
) {
    val status = state.completion?.status ?: return
    val main = completionMainAction(state, viewModel)
    val label =
        when (status) {
            CompletionStatus.Ready -> R.string.player_finish
            CompletionStatus.Failed -> R.string.player_try_again
            else -> R.string.player_action_continue
        }

    TaskActions { width ->
        Button(onClick = { main?.invoke() }, busy = status == CompletionStatus.Saving, enabled = main != null, modifier = width) {
            Text(stringResource(label))
        }
    }
}
