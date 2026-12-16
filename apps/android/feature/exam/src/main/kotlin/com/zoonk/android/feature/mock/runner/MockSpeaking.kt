package com.zoonk.android.feature.mock.runner

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.R
import com.zoonk.android.feature.conversation.taskActivity
import com.zoonk.android.feature.conversation.taskMinutes
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.AlertDialog
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.StepTitle
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.WritingWait
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.api.models.MockExamCurrent
import com.zoonk.api.models.SpeakingSectionTasksInner

/** Main's `MockSpeakingView`: each task is a call that comes back here. */
@Composable
internal fun MockSpeaking(
    viewModel: MockRunnerViewModel,
    run: MockRun,
    current: MockExamCurrent,
    navigator: AppNavigator,
    onClose: () -> Unit,
) {
    val speaking = run.view.speaking
    val section = run.view.sections.getOrNull(current.section.toInt())
    val isLast = current.section.toInt() == run.view.sections.lastIndex
    val left = speaking?.tasks?.count { it.status != SpeakingSectionTasksInner.Status.COMPLETED } ?: 0
    var confirming by rememberSaveable { mutableStateOf(false) }
    val writing by viewModel.speakingPaper.generationId.collectAsStateWithLifecycle()

    MockStepFrame(
        viewModel,
        run,
        onClose,
        title = { SectionClock(current.deadline) },
        actions = {
            if (speaking != null || writing == null) {
                TaskActions { main ->
                    if (speaking == null) {
                        MockMainButton(
                            stringResource(R.string.mock_speaking_start),
                            busy = run.busy == MockStep.StartSpeaking,
                            enabled = !run.pending,
                            onClick = viewModel::startSpeaking,
                            modifier = main,
                        )
                    } else if (left > 0) {
                        OutlinedButton(
                            busy = run.busy == MockStep.Submit,
                            enabled = !run.pending,
                            onClick = { confirming = true },
                            modifier = main,
                        ) {
                            Text(stringResource(if (isLast) R.string.mock_hand_in else R.string.mock_hand_in_section))
                        }
                    } else {
                        MockMainButton(
                            stringResource(if (isLast) R.string.mock_hand_in else R.string.mock_hand_in_section),
                            busy = run.busy == MockStep.Submit,
                            enabled = !run.pending,
                            onClick = { confirming = true },
                            modifier = main,
                        )
                    }
                }
            }
        },
    ) {
        StepHeader {
            StepTitle(section?.name ?: speaking?.paper ?: stringResource(R.string.mock_speaking))
            if (speaking != null || writing == null) {
                StepDetail(
                    when {
                        speaking == null -> stringResource(R.string.mock_speaking_intro)
                        left > 0 -> stringResource(R.string.mock_speaking_left)
                        else -> stringResource(R.string.mock_speaking_all_done)
                    },
                )
            }
        }
        if (speaking == null &&
            writing != null
        ) {
            WritingWait(viewModel.speakingPaper, hint = stringResource(R.string.mock_speaking_paper_opens))
        }
        if (speaking != null) {
            val next = speaking.tasks.indexOfFirst { it.status != SpeakingSectionTasksInner.Status.COMPLETED }
            Column {
                speaking.tasks.forEachIndexed { index, task ->
                    if (index > 0) HorizontalDivider()
                    TaskRow(
                        index + 1,
                        task,
                        next = index == next,
                    ) { navigator.open(AppRoute.Conversation(task.conversationId.toString(), mock = run.view.blockId.toString())) }
                }
            }
        }
    }

    if (confirming) {
        AlertDialog(
            onDismissRequest = { confirming = false },
            title = { Text(stringResource(if (isLast) R.string.mock_hand_in_mock_title else R.string.mock_hand_in_section_title)) },
            text = {
                Text(
                    if (left >
                        0
                    ) {
                        pluralStringResource(R.plurals.mock_speaking_hand_in_left, left, left)
                    } else {
                        stringResource(R.string.mock_speaking_hand_in_done)
                    },
                )
            },
            confirmButton = {
                TextButton(
                    onClick = {
                        confirming = false
                        viewModel.submitSection()
                    },
                ) { Text(stringResource(R.string.mock_hand_in)) }
            },
            dismissButton = { TextButton(onClick = { confirming = false }) { Text(stringResource(R.string.mock_keep_going)) } },
        )
    }
}

@Composable
private fun TaskRow(
    number: Int,
    task: SpeakingSectionTasksInner,
    next: Boolean,
    onStart: () -> Unit,
) {
    Row(
        Modifier
            .fillMaxWidth()
            .heightIn(min = 64.dp)
            .padding(vertical = 8.dp)
            .semantics(mergeDescendants = true) {},
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(
                stringResource(R.string.mock_speaking_task, number, taskMinutes(task.minutes.min, task.minutes.max)),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.labelMedium.withTabularFigures(),
            )
            Text(taskActivity(task.activity, task.name), style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium)
        }
        if (task.status == SpeakingSectionTasksInner.Status.COMPLETED) {
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                DoneMark()
                Text(
                    stringResource(R.string.mock_speaking_done),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
        } else {
            val label = stringResource(R.string.mock_speaking_start_task_number, number)
            val modifier = Modifier.semantics { contentDescription = label }
            val start = stringResource(R.string.mock_speaking_start_task)
            if (next) {
                Button(onClick = onStart, modifier = modifier) { Text(start) }
            } else {
                OutlinedButton(onClick = onStart, modifier = modifier) { Text(start) }
            }
        }
    }
}
