package com.zoonk.android.feature.placementtest

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.ModalBottomSheet
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.scaffold.pagePadding

/**
 * "Stop and use my answers" behind ✕, with [hint] in place of the line on what stopping does when stopping is worth
 * suggesting. While an answer
 * saves ([enabled] false) it waits for it, so the sheet never offers a stop the save would swallow.
 */
class TestStop(
    val hint: String? = null,
    val enabled: Boolean = true,
    val onStop: () -> Unit,
)

@Composable
fun rememberWaysOut(): MutableState<Boolean> = rememberSaveable { mutableStateOf(false) }

/**
 * The sheet behind a test's ✕ while [stop] is offered: "Finish later" leaves with the answers saved, "Stop and use my
 * answers" ends the test with them. Back opens it too while it can stop.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
@Suppress("LoudOtherAction") // A sheet's own actions, as main's sheet draws them.
fun TestWaysOut(
    stop: TestStop?,
    waysOut: MutableState<Boolean>,
    busy: Boolean = false,
    leave: () -> Unit,
) {
    BackHandler(enabled = stop != null && !waysOut.value) { waysOut.value = true }
    if (stop == null || !waysOut.value) return

    ModalBottomSheet(onDismissRequest = { waysOut.value = false }) {
        Column(
            Modifier.padding(pagePadding()).navigationBarsPadding(),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Column(Modifier.padding(bottom = 8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(
                    stringResource(R.string.placementtest_leave_test),
                    modifier = Modifier.semantics { heading() },
                    style = MaterialTheme.typography.titleLarge,
                )
                Text(
                    stop.hint ?: stringResource(R.string.placementtest_stop_keeps_answered),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
            Button(
                onClick = leave,
                modifier = Modifier.fillMaxWidth(),
                size = ButtonSize.Large,
                busy = busy,
            ) {
                Text(stringResource(R.string.placementtest_finish_later))
            }
            OutlinedButton(
                onClick = {
                    waysOut.value = false
                    stop.onStop()
                },
                modifier = Modifier.fillMaxWidth(),
                enabled = stop.enabled && !busy,
                size = ButtonSize.Large,
            ) {
                Text(stringResource(R.string.onboarding_placement_stop))
            }
        }
    }
}
