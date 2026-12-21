package com.zoonk.android.feature.audio

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.LongState
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameMillis
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.FilledIconButton
import com.zoonk.android.ui.components.Meter
import com.zoonk.android.ui.format.formatClock
import com.zoonk.android.ui.theme.layoutEnd
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonkType
import kotlinx.coroutines.delay

@Composable
fun TakePlayback(
    speech: SpeechPlayer,
    take: VoiceRecording,
) {
    val owner = remember { Any() }
    DisposableEffect(speech) { onDispose { speech.stop(owner) } }
    val playback by speech.playback.collectAsState()
    var failed by remember(take) { mutableStateOf(false) }
    val state = if (failed) SpeechState.Failed(null) else playback?.takeIf { it.owner == owner }?.state ?: SpeechState.Idle
    RecordingPlayer(
        state = state,
        lengthMs = take.durationMs,
        label = speechActionLabel(state, stringResource(R.string.listening_play)),
    ) {
        if (state == SpeechState.Playing) {
            speech.stop(owner)
        } else {
            failed = false
            speech.playTake(owner, take, 0, take.durationMs) { failed = !it }
        }
    }
}

@Composable
fun RecordingPlayer(
    state: SpeechState,
    lengthMs: Long?,
    label: String,
    enabled: Boolean = true,
    waiting: String? = null,
    elapsedMs: Long = rememberPlaybackTime(state).longValue,
    onClick: () -> Unit,
) {
    val pending = waiting != null
    val playing = state == SpeechState.Playing
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
        FilledIconButton(
            onClick = onClick,
            enabled = !pending && enabled,
            modifier = Modifier.size(48.dp).semantics { contentDescription = label },
        ) {
            if (pending) {
                CircularProgressIndicator(Modifier.size(buttonIconSize()), strokeWidth = 2.dp)
            } else {
                SpeechStatusIcon(state) {
                    Icon(
                        painterResource(R.drawable.ic_play_arrow),
                        contentDescription = null,
                        modifier = Modifier.size(buttonIconSize()),
                    )
                }
            }
        }
        if (waiting != null) {
            Text(
                waiting,
                modifier = Modifier.weight(1f).semantics { liveRegion = LiveRegionMode.Polite },
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
        } else {
            Meter(
                share = if (playing && lengthMs != null && lengthMs > 0) elapsedMs.toFloat() / lengthMs else 0f,
                modifier = Modifier.weight(1f),
                color = MaterialTheme.colorScheme.onSurface,
                height = 4.dp,
            )
            // The length's room is kept while it isn't known, so the line never jumps.
            Text(
                lengthMs?.let(::formatClock).orEmpty(),
                modifier = Modifier.widthIn(min = 36.dp),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.zoonkType.data.withTabularFigures(),
                textAlign = layoutEnd(),
            )
        }
    }
}

@Composable
fun rememberPlaybackTime(state: SpeechState): LongState {
    val playing = state == SpeechState.Playing
    val elapsedMs = remember { mutableLongStateOf(0L) }
    LaunchedEffect(playing) {
        elapsedMs.longValue = 0L
        if (!playing) return@LaunchedEffect
        val start = withFrameMillis { it }
        while (true) {
            delay(250L)
            withFrameMillis { elapsedMs.longValue = it - start }
        }
    }
    return elapsedMs
}
