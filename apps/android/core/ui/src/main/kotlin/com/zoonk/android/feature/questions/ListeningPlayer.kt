package com.zoonk.android.feature.questions

import androidx.activity.compose.LocalActivity
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalMinimumInteractiveComponentSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.layout.layout
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.feature.audio.SpeechPlayer
import com.zoonk.android.feature.audio.SpeechState
import com.zoonk.android.feature.audio.SpokenText
import com.zoonk.android.ui.components.FilledIconButton
import com.zoonk.android.ui.components.Meter
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.OutlinedCard
import com.zoonk.android.ui.format.formatClock
import com.zoonk.android.ui.theme.zoonkType
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/** A mock counts plays on the server. [record] is false when it had none left. */
class ServedPlays(
    val limit: Int,
    val played: Int,
    val record: suspend () -> Boolean,
)

/** Where a recording got to, kept for the screen's visit: turning the phone lays the player out anew elsewhere. */
internal class ListeningPlace : ViewModel() {
    var elapsedMs by mutableLongStateOf(0)
    var counted = false
    var refused by mutableStateOf(false)
}

/** Main's `ListeningStimulus`: a recording and its transcript, once that may show. What the exam says about it shows only in a mock. */
@Composable
fun ListeningStimulus(
    setId: String,
    listening: ItemSet.Listening,
    speech: SpeechPlayer,
    modifier: Modifier = Modifier,
    mock: ServedPlays? = null,
) {
    val audio = listening.audio ?: return

    Column(modifier, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        listening.task
            ?.takeIf {
                mock != null
            }?.let { Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium) }

        ListeningPlayer(setId, url = audio.url, totalMs = audio.durationMs ?: 0, title = listening.title, speech = speech, mock = mock)

        listening.transcript?.let { transcript ->
            var open by rememberSaveable { mutableStateOf(false) }
            Fold(stringResource(R.string.listening_transcript), open, onToggle = { open = !open }) {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    transcript.forEachIndexed { index, turn ->
                        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            if (transcript.getOrNull(index - 1)?.speaker !=
                                turn.speaker
                            ) {
                                Text(turn.speaker, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium)
                            }
                            Text(turn.text, style = MaterialTheme.typography.bodyMedium)
                        }
                    }
                }
            }
        }
    }
}

/**
 * Main's `ListeningPlayer`: plays, pauses and goes on from there, and a call or a headphone pulled out only pauses it. With
 * [mock], a play runs to its end and asking past the limit says why it can't. A play counts once its sound starts. The sound
 * plays on through a rotation, still the same play, and stops when the learner leaves.
 */
@Composable
private fun ListeningPlayer(
    setId: String,
    url: String,
    totalMs: Long,
    title: String?,
    speech: SpeechPlayer,
    mock: ServedPlays?,
) {
    val owner = "listening:$setId"
    val place = viewModel(key = owner) { ListeningPlace() }
    val activity = LocalActivity.current
    val playback by speech.playback.collectAsStateWithLifecycle()
    val state = playback?.takeIf { it.owner == owner }?.state ?: SpeechState.Idle
    val playing = state == SpeechState.Playing
    val pauses = playing && mock == null
    val replays = mock != null && mock.played > 0

    DisposableEffect(owner) {
        onDispose { if (activity?.isChangingConfigurations != true) speech.stop(owner) }
    }

    LaunchedEffect(playing) {
        if (!playing) {
            if (totalMs - place.elapsedMs < END_MS) place.elapsedMs = totalMs
            return@LaunchedEffect
        }

        if (mock != null && !place.counted) {
            place.counted = true
            place.viewModelScope.launch {
                if (!mock.record()) {
                    speech.stop(owner)
                    place.refused = true
                }
            }
        }

        while (true) {
            speech.positionMs(owner)?.let { place.elapsedMs = it }
            delay(TICK_MS)
        }
    }

    fun play() {
        if (mock != null && mock.played >= mock.limit) {
            place.refused = true
            return
        }

        if (mock != null || place.elapsedMs >= totalMs) place.elapsedMs = 0
        place.counted = false
        speech.speak(owner, language = "", segments = listOf(SpokenText(text = null, recording = url)), fromMs = place.elapsedMs)
    }

    fun pause() {
        speech.positionMs(owner)?.let { place.elapsedMs = it }
        speech.stop(owner)
    }

    OutlinedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                val label =
                    when {
                        pauses -> stringResource(R.string.listening_pause)
                        playing -> stringResource(R.string.listening_playing)
                        replays -> stringResource(R.string.listening_play_again)
                        else -> stringResource(R.string.listening_play)
                    }
                FilledIconButton(
                    onClick = { if (pauses) pause() else play() },
                    enabled = pauses || !(playing || state == SpeechState.Loading),
                    modifier = Modifier.size(48.dp).semantics { contentDescription = label },
                ) {
                    Icon(
                        painterResource(
                            when {
                                pauses -> R.drawable.ic_pause
                                replays -> R.drawable.ic_replay
                                else -> R.drawable.ic_play_arrow
                            },
                        ),
                        contentDescription = null,
                    )
                }
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Icon(painterResource(R.drawable.ic_headphones), contentDescription = null, modifier = Modifier.size(16.dp))
                        Text(
                            title ?: stringResource(R.string.listening_recording),
                            style = MaterialTheme.typography.bodyMedium,
                            fontWeight = FontWeight.Medium,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                    val time =
                        stringResource(
                            R.string.listening_elapsed,
                            formatClock(nearestSecond(place.elapsedMs)),
                            formatClock(nearestSecond(totalMs)),
                        )
                    val share = if (totalMs > 0) place.elapsedMs / totalMs.toFloat() else 0f
                    if (mock != null) {
                        Meter(share, color = MaterialTheme.colorScheme.onSurface)
                    } else {
                        SeekLine(share, title ?: stringResource(R.string.listening_recording), time) {
                            place.elapsedMs = (it * totalMs).toLong()
                            speech.seekTo(owner, place.elapsedMs)
                        }
                    }
                    Text(
                        time,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.zoonkType.data,
                    )
                }
            }

            if (state is SpeechState.Failed) PlayerNote(stringResource(R.string.listening_failed))
            if (place.refused) PlayerNote(stringResource(R.string.listening_mock_refused))
        }
    }
}

/** The line, dragged back to hear something again. */
@Composable
private fun SeekLine(
    share: Float,
    title: String,
    time: String,
    onSeek: (Float) -> Unit,
) {
    val color = MaterialTheme.colorScheme.onSurface
    val line = remember { SliderState(value = share) }
    line.value = share

    CompositionLocalProvider(LocalMinimumInteractiveComponentSize provides Dp.Unspecified) {
        Slider(
            state = line,
            onValueChange = onSeek,
            modifier =
                Modifier.touchedPastItsLine().semantics {
                    contentDescription = title
                    stateDescription = time
                },
            thumb = { Box(Modifier.size(SEEK_DOT).background(color, CircleShape)) },
            track = { Meter(share, Modifier.pastTheInsets(), color = color) },
        )
    }
}

/** Takes a full touch target around the dot without spreading the words above and below it. */
private fun Modifier.touchedPastItsLine() =
    layout { measurable, constraints ->
        val height = TOUCH_TARGET.roundToPx()
        val line = measurable.measure(constraints.copy(minHeight = height, maxHeight = height))
        val shown = SEEK_DOT.roundToPx()
        layout(line.width, shown) { line.place(0, (shown - height) / 2) }
    }

/** Material starts a slider's track half a thumb in; this one shares the edge of the words around it. */
private fun Modifier.pastTheInsets() =
    layout { measurable, constraints ->
        val inset = SEEK_DOT.roundToPx() / 2
        val width = constraints.maxWidth + 2 * inset
        val line = measurable.measure(constraints.copy(minWidth = width, maxWidth = width))
        layout(constraints.maxWidth, line.height) { line.place(-inset, 0) }
    }

@Composable
private fun PlayerNote(text: String) {
    Text(
        text,
        modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.bodyMedium,
    )
}

@Composable
private fun Fold(
    label: String,
    open: Boolean,
    onToggle: () -> Unit,
    content: @Composable () -> Unit,
) {
    val state = stringResource(if (open) R.string.disclosure_expanded else R.string.disclosure_collapsed)

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        OutlinedButton(onClick = onToggle, modifier = Modifier.semantics { stateDescription = state }) {
            Text(label)
            Icon(
                painterResource(R.drawable.ic_expand_more),
                contentDescription = null,
                modifier = Modifier.padding(start = 8.dp).size(18.dp).rotate(if (open) 180f else 0f),
            )
        }
        if (open) content()
    }
}

/** `formatClock` rounds up, for a countdown; a recording's times go to the nearest second, as main's do. */
private fun nearestSecond(millis: Long) = (millis + 500) / 1000 * 1000

private val SEEK_DOT = 14.dp

private val TOUCH_TARGET = 48.dp

private const val TICK_MS = 250L

/** Closer to the end than this, a recording has ended: the position is read only every tick. */
private const val END_MS = 2 * TICK_MS
