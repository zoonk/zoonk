package com.zoonk.android.feature.goalcontent

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withStyle
import com.zoonk.android.R
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.Resource
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.stages.planGoal
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.MarkStatus
import com.zoonk.android.ui.components.NotFoundMessage
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.ProgressMark
import com.zoonk.android.ui.components.StatusMark
import com.zoonk.android.ui.components.markSize
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.LearnerSummary
import com.zoonk.api.models.LearnerSummaryGoal
import kotlinx.coroutines.launch

/** [number] as it's written ("4", or a notice's "1.2"), in the lesson list's quiet data face with its period. */
@Composable
internal fun numberedTitle(
    number: String,
    title: String,
): AnnotatedString {
    val style =
        MaterialTheme.zoonkType.data
            .toSpanStyle()
            .copy(color = MaterialTheme.colorScheme.onSurfaceVariant)
    val written = if (number.endsWith(".")) number else stringResource(R.string.lessons_position, number)
    return buildAnnotatedString {
        withStyle(style) { append("$written ") }
        append(title)
    }
}

/** Decorative: the row's words carry its state for TalkBack. */
@Composable
internal fun TopicMarkIcon(
    mark: TopicMark?,
    small: Boolean = false,
) {
    val scale = if (small) SMALL_MARK else 1f
    when (mark) {
        null -> {
            Box(Modifier.size(markSize()))
        }

        TopicMark.Studied, TopicMark.Known -> {
            StatusMark(MarkStatus.Done, Modifier.size(markSize() * scale))
        }

        TopicMark.ToStudy -> {
            StatusMark(MarkStatus.Todo, Modifier.size(markSize() * scale))
        }

        is TopicMark.InProgress -> {
            ProgressMark(mark.share.coerceAtLeast(MIN_RING_SHARE).toFloat(), Modifier.size(markSize() * scale))
        }

        TopicMark.NotPlanned -> {
            Box(Modifier.size(markSize()), contentAlignment = Alignment.Center) {
                Icon(
                    painter = painterResource(R.drawable.ic_do_not_disturb_on),
                    contentDescription = null,
                    modifier = Modifier.size(markSize() * MINUS_SHARE * scale),
                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    }
}

@Composable
internal fun topicMarkWords(mark: TopicMark?): String? =
    when (mark) {
        null -> null
        TopicMark.Studied -> stringResource(R.string.goalcontent_studied)
        TopicMark.Known -> stringResource(R.string.goalcontent_topic_known)
        TopicMark.ToStudy -> stringResource(R.string.goalcontent_topic_to_study)
        TopicMark.NotPlanned -> stringResource(R.string.goalcontent_not_in_plan)
        is TopicMark.InProgress -> stringResource(R.string.goalcontent_topic_in_progress)
    }

@Composable
internal fun ContinueButton(
    started: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Button(onClick = onClick, modifier = modifier, size = ButtonSize.Large) {
        Text(stringResource(if (started) R.string.goalcontent_continue else R.string.goalcontent_start))
    }
}

/**
 * Main's `FinishedBar`: a finished chapter's or unit's way on, the plan's next one ([onNext], named [nextLabel]) as the
 * main action with practice beside it. At the plan's last one, practice is the main action.
 */
@Composable
internal fun FinishedActions(
    nextLabel: String,
    practicing: Boolean,
    onPractice: () -> Unit,
    onNext: (() -> Unit)?,
    modifier: Modifier = Modifier,
) {
    val practice = stringResource(R.string.goalcontent_practice_action)
    if (onNext == null) {
        Button(onClick = onPractice, modifier = modifier, busy = practicing) { Text(practice) }
        return
    }
    OutlinedButton(onClick = onPractice, busy = practicing) { Text(practice) }
    Button(onClick = onNext, modifier = modifier) { Text(nextLabel) }
}

/**
 * A page about the learner's plan goal: loading while the summary loads, its failure with Retry,
 * and not found only once the summary says there's no plan goal.
 */
@Composable
internal fun WithPlanGoal(
    summary: Resource<LearnerSummary>,
    navigator: AppNavigator,
    frame: @Composable (
        content: @Composable (PaddingValues) -> Unit,
    ) -> Unit = { PageScaffold(onBack = { navigator.back() }, content = it) },
    content: @Composable (LearnerSummaryGoal) -> Unit,
) {
    val state by summary.collectShown()
    val scope = rememberCoroutineScope()
    val goal = state.value?.planGoal
    val goHome = { navigator.showRoot(AppTab.Learn) }

    when {
        goal != null -> content(goal)
        state.value != null || state == LoadState.Empty -> frame { NotFoundMessage(goHome, Modifier.padding(it)) }
        state is LoadState.Failed -> frame { LoadFailedMessage(onRetry = { scope.launch { summary.refresh() } }, Modifier.padding(it)) }
        else -> frame { PageLoading(Modifier.padding(it), MaterialTheme.colorScheme.tertiary) }
    }
}

private const val SMALL_MARK = 0.85f

private const val MINUS_SHARE = 0.7f

private const val MIN_RING_SHARE = 0.15
