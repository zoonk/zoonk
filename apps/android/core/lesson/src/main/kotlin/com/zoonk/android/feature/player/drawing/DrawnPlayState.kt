package com.zoonk.android.feature.player.drawing

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.platform.LocalView
import com.zoonk.android.feature.audio.LocalLessonSounds
import com.zoonk.android.feature.audio.SoundCue
import com.zoonk.android.feature.player.engine.DrawnWork
import com.zoonk.android.feature.player.engine.LessonPlayerState
import com.zoonk.android.feature.player.engine.drawnPlay
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.ui.components.FeedbackTone
import com.zoonk.android.ui.theme.animationsOff
import kotlinx.coroutines.delay

/** The watch or try in view, which the drawing and the bar's button both play. */
@Stable
class DrawnPlayState internal constructor(
    initial: DrawnPlay,
    begun: MutableState<Boolean>,
) {
    var play by mutableStateOf(initial)
        internal set

    /** Whether they've touched this screen's drawing or its button, on this visit or before. */
    var isBegun by begun
        private set

    /** Goes up as they touch a drawing where only the bar's button does something, for the button to say so. */
    var points by mutableIntStateOf(0)
        private set

    fun begin() {
        isBegun = true
    }

    fun press() {
        begin()
        play = play.press()
    }

    fun replay() {
        play = play.replay()
    }

    fun move(place: Int) {
        begin()
        play = play.move(place)
    }

    fun touch() {
        val watched = play.screen is DrawnScreen.Watch
        if (watched) {
            press()
        } else if (!play.isBusy && play.result == null) {
            points++
        }
    }
}

val LocalDrawnPlay = staticCompositionLocalOf<DrawnPlayState?> { null }

/** Plays [step], when something happens on its drawing: goes on by itself as time passes and hands [onWork] what to keep. */
@Composable
fun rememberDrawnPlay(
    step: LessonStep?,
    state: LessonPlayerState?,
    onWork: (stepId: String, work: DrawnWork) -> Unit,
): DrawnPlayState? {
    val screen = step?.drawnPlay ?: return null
    val work = state?.drawnWork?.get(step.id)
    val isPast = step.id in state?.passed.orEmpty()
    val begun = rememberSaveable(step.id) { mutableStateOf(isPast || work != null) }
    val held = remember(step.id) { DrawnPlayState(DrawnPlay.of(screen, work, isPast), begun) }
    val still = animationsOff()
    val audio = LocalLessonSounds.current
    val view = LocalView.current
    val silent = !audio.soundsOn()
    val keep by rememberUpdatedState(onWork)

    // What the server kept can arrive once the screen is up. It stands until they do something here.
    LaunchedEffect(held, work, isPast) {
        if ((work != null || isPast) && !held.isBegun) {
            held.play = DrawnPlay.of(screen, work, isPast)
            held.begin()
        }
    }

    val play = held.play

    LaunchedEffect(audio.sounds) { audio.sounds?.preload(listOf(SoundCue.Right)) }
    LaunchedEffect(held, play.turn) {
        if (play.turn == 0) return@LaunchedEffect
        play.work?.let { keep(step.id, it) }
        delay(play.waitMillis(still) ?: return@LaunchedEffect)
        val next = play.elapsed()
        if (play.result == null && next.result?.tone == FeedbackTone.Right) audio.sounds?.play(SoundCue.Right, view, silent)
        held.play = next
    }
    return held
}
