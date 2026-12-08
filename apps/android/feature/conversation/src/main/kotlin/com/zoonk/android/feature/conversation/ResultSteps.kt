package com.zoonk.android.feature.conversation

import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.R
import com.zoonk.android.feature.story.StoryOpening
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.StepDots
import com.zoonk.android.ui.components.StepPagerActions
import com.zoonk.android.ui.components.WritingWait
import com.zoonk.android.ui.scaffold.BarError

/**
 * A step of a call's result and its [title], which the bar's main action says on the step before it. A [centered] step (the
 * stars, Brain Power) stands in the middle of the room, as main's `Stage` does.
 */
internal class ResultStep(
    val title: String?,
    val centered: Boolean = false,
    val content: @Composable ColumnScope.() -> Unit,
)

/**
 * Main's `Steps` on a call's result: one step at a time, the bar Back · the next step's title, or [wayOn] on the last step
 * (Continue to what the call earned, when the story has more) · the buddy's [ask] on every step, and the last step's options.
 */
@Composable
internal fun ResultSteps(
    steps: List<ResultStep>,
    page: StoryOpening?,
    onClose: () -> Unit,
    wayOn: String,
    onWayOn: () -> Unit,
    ask: (@Composable () -> Unit)?,
    retry: TryAgain? = null,
    @StringRes retryLabel: Int = R.string.conversation_try_again,
    @StringRes retryHint: Int = R.string.speaking_opens_when_ready,
    options: @Composable () -> Unit = {},
) {
    var index by rememberSaveable { mutableIntStateOf(if (page?.returned == true) steps.lastIndex else 0) }
    val shown = index.coerceIn(0, steps.lastIndex)
    val earned = page?.next
    val step = steps[shown]
    val again = retry.takeIf { shown == steps.lastIndex }
    val writing = again?.writing
    val generation = writing?.generationId?.collectAsStateWithLifecycle()?.value
    val waiting = writing.takeIf { generation != null }

    CallFrame(
        title = { StepDots(steps.size + (page?.after ?: 0), shown) },
        onClose = onClose,
        centered = step.centered,
        note =
            when {
                waiting != null -> ({ WritingWait(waiting, stringResource(retryHint)) })
                again?.failed == true -> ({ BarError(stringResource(R.string.conversation_start_failed)) })
                else -> null
            },
        bottomBar = {
            StepPagerActions(
                steps.size,
                shown,
                onIndexChange = { index = it },
                ask = ask,
                nextLabel = steps.getOrNull(shown + 1)?.title,
            ) { main ->
                if (again != null && waiting == null) {
                    OutlinedButton(busy = again.starting, onClick = again.onStart, leadingIcon = { ButtonIcon(R.drawable.ic_refresh) }) {
                        Text(stringResource(retryLabel))
                    }
                }
                options()
                if (earned != null) {
                    Button(onClick = { earned(steps.size) }, modifier = main) { Text(stringResource(R.string.steps_continue)) }
                } else {
                    Button(onClick = onWayOn, modifier = main) { Text(wayOn) }
                }
            }
        },
    ) {
        item(key = "step-$shown") {
            Column(Modifier.callItem(), content = step.content)
        }
    }
}
