package com.zoonk.schools.messages

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.res.stringResource
import com.zoonk.android.feature.audio.AudioOutput
import com.zoonk.android.feature.audio.PlaybackEnd
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.schools.R
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import com.zoonk.android.R as ZoonkR

/** The whole recording, as the player names a clip with no end. */
private const val TO_THE_END = Long.MIN_VALUE

private enum class Hearing { Idle, Loading, Playing, Failed }

/** What a family said aloud, fetched only when somebody wants to hear it. */
@Composable
internal fun SaidAloud(
    output: AudioOutput,
    fetch: suspend () -> ByteArray?,
) {
    val scope = rememberCoroutineScope()
    var hearing by remember { mutableStateOf(Hearing.Idle) }
    var job by remember { mutableStateOf<Job?>(null) }
    val stop = {
        job?.cancel()
        output.stop()
        hearing = Hearing.Idle
    }
    DisposableEffect(output) { onDispose { if (hearing == Hearing.Playing) output.stop() } }

    OutlinedButton(
        onClick = {
            if (hearing == Hearing.Playing) {
                stop()
            } else {
                job =
                    scope.launch {
                        hearing = Hearing.Loading
                        val recording = fetch()
                        if (recording != null) hearing = Hearing.Playing
                        val isHeard = recording != null && output.playTake(recording, 0, TO_THE_END) != PlaybackEnd.Failed
                        hearing = if (isHeard) Hearing.Idle else Hearing.Failed
                    }
            }
        },
        busy = hearing == Hearing.Loading,
        size = ButtonSize.Small,
        leadingIcon = {
            ButtonIcon(
                when (hearing) {
                    Hearing.Playing -> ZoonkR.drawable.ic_stop_filled
                    Hearing.Failed -> ZoonkR.drawable.ic_refresh
                    else -> ZoonkR.drawable.ic_volume_up
                },
            )
        },
    ) { Text(stringResource(if (hearing == Hearing.Failed) R.string.school_messages_voice_failed else R.string.school_messages_voice)) }
}
