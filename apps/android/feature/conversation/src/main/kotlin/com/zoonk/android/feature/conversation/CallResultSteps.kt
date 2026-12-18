package com.zoonk.android.feature.conversation

import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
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
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.result.ResultStep
import com.zoonk.android.feature.result.rememberResultSteps
import com.zoonk.android.feature.story.StoryOpening
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.StepDots
import com.zoonk.android.ui.components.screenKeys

@Composable
internal fun CallResultSteps(
    steps: List<ResultStep>,
    page: StoryOpening?,
    onClose: () -> Unit,
    wayOn: String,
    onWayOn: () -> Unit,
    ask: (@Composable () -> Unit)?,
    retry: (() -> Unit)? = null,
    yourCalls: (() -> Unit)? = null,
    @StringRes retryLabel: Int = R.string.conversation_try_again,
    options: @Composable () -> Unit = {},
) {
    val pager = rememberResultSteps(steps, startAtEnd = page?.returned == true)
    val step = pager.current
    val earned = page?.next

    CallFrame(
        title = { StepDots(steps.size + (page?.after ?: 0), pager.index) },
        onClose = onClose,
        modifier = Modifier.screenKeys(pager::onKey),
        centered = step.centered,
        wideActions = true,
        lonePage = true,
        bottomBar = {
            pager.Actions(ask = ask) { main ->
                if (yourCalls != null) {
                    OutlinedButton(onClick = yourCalls) { Text(stringResource(R.string.speaking_your_calls)) }
                }
                if (retry != null) {
                    OutlinedButton(onClick = retry) { Text(stringResource(retryLabel)) }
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
        item(key = step.id) {
            Column(Modifier.callItem(), verticalArrangement = Arrangement.spacedBy(16.dp)) { step.content() }
        }
    }
}
