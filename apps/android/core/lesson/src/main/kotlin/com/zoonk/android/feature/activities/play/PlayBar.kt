package com.zoonk.android.feature.activities.play

import android.Manifest
import androidx.activity.compose.LocalActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.toggleableState
import androidx.compose.ui.state.ToggleableState
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.LifecycleStartEffect
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.feature.audio.LevelTrack
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.OutlinedIconButton
import com.zoonk.android.ui.components.Switch
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.enterHint

/** The set for [key], which goes on through a rotation and lets the microphone go when its screen is left or hidden. */
@Composable
fun rememberPlaySet(
    key: String,
    set: PlaySet,
    work: PlayWork?,
): PlaySetModel {
    val model = viewModel(key = "play:$key") { PlaySetModel.create(this, set, work) }
    val activity = LocalActivity.current
    LifecycleStartEffect(model) {
        onStopOrDispose { if (activity?.isChangingConfigurations != true) model.pause() }
    }
    return model
}

/** The tap that starts a set: it asks for the microphone first, and a learner who says no still plays along. */
@Composable
fun rememberPlayStart(model: PlaySetModel): (again: Boolean) -> Unit {
    val current by rememberUpdatedState(model)
    val fresh = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { current.start() }
    val over = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { current.start(again = true) }

    return { again ->
        when {
            current.canListen -> current.start(again = again)
            again -> over.launch(Manifest.permission.RECORD_AUDIO)
            else -> fresh.launch(Manifest.permission.RECORD_AUDIO)
        }
    }
}

/** While the learner plays, the bar shows that they're heard. It asks for a press only once the set is paused. */
@Composable
fun PlayBar(
    model: PlaySetModel,
    start: () -> Unit,
) {
    val snapshot = model.snapshot
    val isAlong = snapshot.isAlongToTheEnd

    if (!snapshot.stage.isRunning) {
        TaskActionBar {
            TaskActions { main ->
                if (!isAlong) NoMicrophoneButton(onClick = model::playAlong, enabled = !model.isOpening)
                Button(
                    onClick = { if (isAlong) model.start(along = true) else start() },
                    modifier = main,
                    busy = model.isOpening,
                    trailingIcon = enterHint(),
                ) { Text(stringResource(R.string.activities_play_continue)) }
            }
        }
        return
    }

    TaskActionBar {
        TaskActions { main ->
            Row(
                main.widthIn(min = WHOLE_BAR),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                SoundState(model, snapshot)
                if (snapshot.stage == PlayStage.Tuning) {
                    OutlinedButton(onClick = model::skipTuning) { Text(stringResource(R.string.activities_play_skip)) }
                }
                OutlinedIconButton(onClick = model::pause) {
                    Icon(painterResource(R.drawable.ic_pause), contentDescription = stringResource(R.string.activities_play_pause))
                }
            }
        }
    }
}

/** Starts or goes on with a set that isn't listened to: the app plays and the learner joins in. */
@Composable
fun NoMicrophoneButton(
    onClick: () -> Unit,
    enabled: Boolean = true,
) = OutlinedButton(
    onClick = onClick,
    enabled = enabled,
    leadingIcon = { Icon(painterResource(R.drawable.ic_mic_off), contentDescription = null) },
) { Text(stringResource(R.string.activities_play_no_microphone)) }

/** Wider than any bar, which caps it: the sound holds the bar's start and Pause its end. */
private val WHOLE_BAR = 4000.dp

@Composable
private fun RowScope.SoundState(
    model: PlaySetModel,
    snapshot: PlaySnapshot,
) {
    if (snapshot.isAlongToTheEnd) {
        Icon(painterResource(R.drawable.ic_mic_off), contentDescription = stringResource(R.string.activities_play_microphone_off))
        Spacer(Modifier.weight(1f))
        return
    }

    val isHeard = !snapshot.work.isAlong && !snapshot.isSounding
    Icon(painterResource(if (isHeard) R.drawable.ic_mic else R.drawable.ic_volume_up), contentDescription = null)
    Box(Modifier.weight(1f)) {
        if (!snapshot.work.isAlong) {
            LevelTrack(
                MaterialTheme.colorScheme.onSurface,
                levels = { if (isHeard) model.levels else emptyList() },
                modifier = Modifier.widthIn(max = 320.dp).fillMaxWidth(),
            )
        }
    }
}

/** What a set adds to its screen's "⋯". */
@Composable
fun PlayMenuItems(
    model: PlaySetModel,
    start: () -> Unit,
    close: () -> Unit,
) {
    val snapshot = model.snapshot
    val hasNoMicrophone = snapshot.isAlongToTheEnd

    SwitchItem(R.string.activities_play_no_microphone, R.drawable.ic_mic_off, hasNoMicrophone) {
        close()
        if (hasNoMicrophone) start() else model.playAlong()
    }

    if (model.set.strings == null) return

    val leftHanded = LocalLeftHanded.current
    SwitchItem(R.string.activities_play_left_handed, R.drawable.ic_flip, leftHanded.isOn) { leftHanded.change(!leftHanded.isOn) }

    if (!snapshot.work.isAlong && snapshot.stage == PlayStage.Playing) {
        DropdownMenuItem(
            text = { Text(stringResource(R.string.activities_play_tune)) },
            onClick = {
                close()
                model.tune()
            },
            leadingIcon = { Icon(painterResource(R.drawable.ic_graphic_eq), contentDescription = null) },
        )
    }
}

@Composable
private fun SwitchItem(
    text: Int,
    icon: Int,
    isOn: Boolean,
    onClick: () -> Unit,
) {
    DropdownMenuItem(
        text = { Text(stringResource(text)) },
        onClick = onClick,
        modifier =
            Modifier.semantics {
                role = Role.Switch
                toggleableState = ToggleableState(isOn)
            },
        leadingIcon = { Icon(painterResource(icon), contentDescription = null) },
        trailingIcon = { Switch(checked = isOn, onCheckedChange = null) },
    )
}
