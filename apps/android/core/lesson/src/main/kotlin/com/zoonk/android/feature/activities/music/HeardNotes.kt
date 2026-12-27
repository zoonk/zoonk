package com.zoonk.android.feature.activities.music

import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.Saver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.feature.activities.BarAction
import com.zoonk.android.feature.activities.BarSide
import com.zoonk.android.ui.components.OutlinedIconButton
import kotlinx.coroutines.delay

private const val SECOND = 1000L

/** How long a note or a chord is left to ring before anything is said about it. */
private const val RING_MILLIS = 1000L

/** How long a sound lasts until its last note has rung. */
internal fun soundMillis(sounds: List<MusicSound>): Long = ((sounds.maxOfOrNull { it.at } ?: 0.0) * SECOND).toLong() + RING_MILLIS

/** The notes heard so far ([count]), so each lights as it sounds. */
@Stable
internal class HeardNotes(
    isDone: Boolean,
) {
    var isDone by mutableStateOf(isDone)
        private set

    var isPlaying by mutableStateOf(false)
        private set

    var count by mutableIntStateOf(0)
        private set

    internal var round by mutableIntStateOf(0)
        private set

    fun start() {
        count = 0
        isPlaying = true
        round += 1
    }

    internal suspend fun follow(sounds: List<MusicSound>) {
        var passed = 0L
        sounds.forEachIndexed { index, sound ->
            val at = (sound.at * SECOND).toLong()
            delay(at - passed)
            passed = at
            count = index + 1
        }
        delay(soundMillis(sounds) - passed)
        isPlaying = false
        isDone = true
    }

    companion object {
        val Saver = Saver<HeardNotes, Boolean>(save = { it.isDone }, restore = { HeardNotes(it) })
    }
}

@Composable
internal fun rememberHeardNotes(sounds: List<MusicSound>): HeardNotes {
    val heard = rememberSaveable(saver = HeardNotes.Saver) { HeardNotes(isDone = false) }
    val current by rememberUpdatedState(sounds)
    LaunchedEffect(heard, heard.round) { if (heard.round > 0) heard.follow(current) }
    return heard
}

/** The sound the screen asks about, as its main action. */
@Composable
internal fun ListenAction(
    busy: Boolean = false,
    onPress: () -> Unit,
) = BarAction(stringResource(R.string.player_listen), onPress, plays = true, busy = busy)

/** The same sound beside the main action, once the learner is finding its notes. */
@Composable
internal fun ListenAgain(onPress: () -> Unit) {
    val press by rememberUpdatedState(onPress)
    val button =
        remember {
            @Composable {
                OutlinedIconButton(onClick = { press() }) {
                    Icon(painterResource(R.drawable.ic_volume_up), contentDescription = stringResource(R.string.player_listen))
                }
            }
        }
    BarSide(button)
}
