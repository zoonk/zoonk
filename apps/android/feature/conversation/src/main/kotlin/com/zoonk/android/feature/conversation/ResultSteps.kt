package com.zoonk.android.feature.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.lazy.LazyListLayoutInfo
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.computedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.story.StoryOpening
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.StepDots
import com.zoonk.android.ui.components.StepPagerActions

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
 * (Continue to what the call earned, when the story has more) · the buddy's [ask] on every step, and what the last step
 * offers under it.
 */
@Composable
internal fun ResultSteps(
    steps: List<ResultStep>,
    page: StoryOpening?,
    onClose: () -> Unit,
    wayOn: String,
    onWayOn: () -> Unit,
    ask: (@Composable () -> Unit)?,
    options: @Composable ColumnScope.() -> Unit = {},
) {
    var index by rememberSaveable { mutableIntStateOf(if (page?.returned == true) steps.lastIndex else 0) }
    val shown = index.coerceIn(0, steps.lastIndex)
    val earned = page?.next
    val listState = rememberLazyListState()
    val roomHeight by remember(listState) { computedStateOf { listState.layoutInfo.roomHeight() } }
    val room = with(LocalDensity.current) { roomHeight.toDp() }
    val step = steps[shown]

    CallFrame(
        title = { StepDots(steps.size + (page?.after ?: 0), shown) },
        onClose = onClose,
        listState = listState,
        bottomBar = {
            StepPagerActions(
                steps.size,
                shown,
                onIndexChange = { index = it },
                ask = ask,
                nextLabel = steps.getOrNull(shown + 1)?.title,
            ) { main ->
                if (earned != null) {
                    Button(onClick = { earned(steps.size) }, modifier = main) { Text(stringResource(R.string.steps_continue)) }
                } else {
                    Button(onClick = onWayOn, modifier = main) { Text(wayOn) }
                }
            }
        },
    ) {
        item(key = "step-$shown") {
            Column(
                Modifier.callItem().then(if (step.centered) Modifier.heightIn(min = room) else Modifier),
                verticalArrangement =
                    if (step.centered) Arrangement.spacedBy(20.dp, Alignment.CenterVertically) else Arrangement.spacedBy(20.dp),
            ) {
                step.content(this)
                if (shown == steps.lastIndex) options()
            }
        }
    }
}

/** The list's visible height inside its padding, so a centered step can fill it and still grow and scroll at large text. */
private fun LazyListLayoutInfo.roomHeight(): Int = (viewportSize.height - beforeContentPadding - afterContentPadding).coerceAtLeast(0)
