package com.zoonk.android.feature.questions

import android.os.SystemClock
import androidx.activity.compose.LocalActivity
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.semantics.text
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.R
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.feature.audio.SpeechPlayer
import com.zoonk.android.feature.audio.SpeechState
import com.zoonk.android.feature.audio.SpokenText
import com.zoonk.android.ui.components.FilledIconButton
import com.zoonk.android.ui.components.Meter
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.OutlinedCard
import com.zoonk.android.ui.format.formatClock
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonkType
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * Main's `ListeningStimulus`: a recording heard as in the exam, a set number of times from its
 * start, never paused, a play counted once its sound starts. The transcript shows once the set is
 * answered (then plays are free).
 * [count] counts a play elsewhere too (a mock's server) and is false when none were left there,
 * which stops the sound; [plays] are this device's.
 */
@Composable
fun ListeningStimulus(
    listening: ItemSet.Listening,
    playsKey: String,
    session: AuthenticatedSession,
    speech: SpeechPlayer,
    plays: ListeningPlays,
    modifier: Modifier = Modifier,
    countedElsewhere: Int = 0,
    count: (suspend () -> Boolean)? = null,
    practice: Boolean = false,
) {
    val audio = listening.audio ?: return
    val local by remember(playsKey, session) { plays.state(session, playsKey) }.collectAsStateWithLifecycle(PlaysState())
    val played = maxOf(local.played, countedElsewhere)
    val answered = listening.transcript != null
    val scope = rememberCoroutineScope()

    LaunchedEffect(playsKey, session) {
        if (plays.sounding?.key != playsKey) plays.interrupted(session, playsKey, restartOnce = practice)
    }

    Column(modifier, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        listening.task?.let { Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium) }

        ListeningPlayer(
            playsKey = playsKey,
            sounds = plays,
            url = audio.url,
            durationMs = audio.durationMs,
            title = listening.title,
            played = played,
            plays = if (answered) null else listening.plays,
            speech = speech,
            onPlayed = { stop ->
                plays.started(session, playsKey)
                count?.let { scope.launch { if (!it()) stop() } }
            },
            onEnded = { plays.ended(session, playsKey) },
            onInterrupted = { plays.interrupted(session, playsKey, restartOnce = practice) },
        )

        listening.transcript?.let { transcript ->
            var open by rememberSaveable(playsKey) { mutableStateOf(false) }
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

private val Question.numberOnRecording get() = (set?.position ?: 0) + 1

/** Main's `RecordingQuestions`: what else to listen for, since the recording plays only once or twice for all its [questions]. */
@Composable
fun RecordingQuestions(
    question: Question,
    questions: List<Question>,
) {
    val set = question.set?.takeIf { it.listening != null } ?: return
    val ahead = questions.dropWhile { it.itemId != question.itemId }.drop(1).filter { it.set?.id == set.id }
    if (ahead.isEmpty()) return
    val color = MaterialTheme.colorScheme.onSurfaceVariant

    Column(Modifier.padding(top = 8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            stringResource(R.string.listening_next_questions),
            modifier = Modifier.semantics { heading() },
            style = MaterialTheme.typography.bodyMedium,
            fontWeight = FontWeight.Medium,
        )
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            val number = MaterialTheme.typography.bodyMedium.withTabularFigures()
            val widest = ahead.maxOf { it.numberOnRecording }
            ahead.forEach { next ->
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    // Every number takes the widest one's room, so the questions share an edge.
                    Box {
                        Text("$widest.", Modifier.alpha(0f).clearAndSetSemantics {}, style = number)
                        Text("${next.numberOnRecording}.", color = color, style = number)
                    }
                    ItemLine(next.question, style = MaterialTheme.typography.bodyMedium.copy(color = color))
                }
            }
        }
    }
}

/**
 * Main's `ListeningPlayer`. [plays] null is review: play and stop freely. [onPlayed] gets a way to
 * stop the sound, for a play counted nowhere else. The sound plays on through a rotation or a fold, still the same play, and
 * stops when the learner leaves.
 */
@Composable
private fun ListeningPlayer(
    playsKey: String,
    sounds: ListeningPlays,
    url: String,
    durationMs: Long?,
    title: String?,
    played: Int,
    plays: Int?,
    speech: SpeechPlayer,
    onPlayed: (stop: () -> Unit) -> Unit,
    onEnded: () -> Unit,
    onInterrupted: () -> Unit,
) {
    val owner = "listening:$playsKey"
    val activity = LocalActivity.current
    val playback by speech.playback.collectAsStateWithLifecycle()
    val state = playback?.takeIf { it.owner == owner }?.state ?: SpeechState.Idle
    var startedAt by remember(playsKey) { mutableStateOf(sounds.sounding?.takeIf { it.key == playsKey }?.startedAt) }
    var elapsedMs by remember(playsKey) { mutableStateOf(0L) }
    val review = plays == null
    val usedUp = plays != null && played >= plays
    val playing = state == SpeechState.Playing
    val loading = state == SpeechState.Loading

    DisposableEffect(owner) {
        onDispose {
            if (activity?.isChangingConfigurations != true) {
                speech.stop(owner)
                if (sounds.sounding?.key == playsKey) sounds.sounding = null
            }
        }
    }

    LaunchedEffect(startedAt) {
        val start = startedAt ?: return@LaunchedEffect
        while (true) {
            elapsedMs = SystemClock.elapsedRealtime() - start
            delay(TICK_MS)
        }
    }

    // A play counts once its sound starts; one that stops short of its end was cut off.
    LaunchedEffect(state) {
        when {
            state == SpeechState.Playing && startedAt == null -> {
                val now = SystemClock.elapsedRealtime()
                startedAt = now
                sounds.sounding = ListeningPlays.Sounding(playsKey, now)
                if (!review) onPlayed { speech.stop(owner) }
            }

            state != SpeechState.Playing && state != SpeechState.Loading && startedAt != null -> {
                startedAt = null
                val mine = sounds.sounding?.takeIf { it.key == playsKey }
                val ended = mine?.reachedEnd == true
                if (mine != null) sounds.sounding = null
                if (ended) {
                    onEnded()
                } else if (!review) {
                    onInterrupted()
                }
            }
        }
    }

    fun play() {
        elapsedMs = 0
        speech.speak(owner, language = "", segments = listOf(SpokenText(text = null, recording = url))) {
            sounds.sounding?.takeIf { it.key == playsKey }?.reachedEnd = true
        }
    }

    OutlinedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                val label =
                    when {
                        playing && review -> stringResource(R.string.listening_stop)
                        playing -> stringResource(R.string.listening_playing)
                        played > 0 -> stringResource(R.string.listening_play_again)
                        else -> stringResource(R.string.listening_play)
                    }
                val playsLeft = plays?.let { playsLeft(it - played) }
                FilledIconButton(
                    onClick = { if (playing && review) speech.stop(owner) else play() },
                    enabled = (playing && review) || !(usedUp || playing || loading),
                    modifier =
                        Modifier
                            .size(48.dp)
                            .semantics {
                                contentDescription = label
                                // Once it has played, the live count says it instead.
                                if (playsLeft != null && played == 0) stateDescription = playsLeft
                            },
                ) {
                    Icon(
                        painterResource(
                            when {
                                playing && review -> R.drawable.ic_stop_filled
                                played > 0 && !review -> R.drawable.ic_replay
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
                    val total = durationMs ?: 0
                    Meter(if (total > 0) elapsedMs / total.toFloat() else 0f)
                    FlowRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        val style = MaterialTheme.zoonkType.data
                        val color = MaterialTheme.colorScheme.onSurfaceVariant
                        Text(
                            stringResource(
                                R.string.listening_elapsed,
                                formatClock(nearestSecond(elapsedMs)),
                                formatClock(nearestSecond(total)),
                            ),
                            color = color,
                            style = style,
                        )
                        playsLeft?.let {
                            // Silent until the sound ends, so TalkBack never reads it over the recording.
                            val spoken =
                                Modifier.clearAndSetSemantics {
                                    if (!playing) text = AnnotatedString(it)
                                    liveRegion = LiveRegionMode.Polite
                                }
                            Text(it, modifier = spoken, color = color, style = style)
                        }
                    }
                }
            }

            if (state is SpeechState.Failed) {
                Text(
                    stringResource(R.string.listening_failed),
                    modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
        }
    }
}

@Composable
private fun playsLeft(count: Int): String =
    if (count <= 0) stringResource(R.string.listening_no_plays_left) else pluralStringResource(R.plurals.listening_plays_left, count, count)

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

private const val TICK_MS = 250L
