package com.zoonk.android.feature.activities.play

import android.app.Application
import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider.AndroidViewModelFactory.Companion.APPLICATION_KEY
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.CreationExtras
import com.zoonk.android.feature.activities.listening.Heard
import com.zoonk.android.feature.activities.listening.InstrumentListening
import com.zoonk.android.feature.activities.listening.ListenTarget
import com.zoonk.android.feature.activities.music.MusicAudio
import com.zoonk.android.feature.activities.music.MusicClock
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlin.math.max

/**
 * One set on this device: its microphone, its speaker, and letting both go. It outlives a rotation, so a phone turned on its
 * stand goes on listening.
 */
class PlaySetModel(
    context: Context,
    val set: PlaySet,
    work: PlayWork?,
    private val saved: SavedStateHandle,
) : ViewModel() {
    private val tuned = TunedOnDevice(context)
    private val listened = ListenedOnDevice(context)
    private val music = MusicAudio(context)
    private val listening = InstrumentListening(context, music)
    private val sound = InstrumentSound(set, music)
    private val ear =
        object : PlayEar {
            override fun setTarget(target: ListenTarget?) = listening.setTarget(target)

            override fun pause() = listening.pause()

            override fun resume() = listening.resume()
        }
    private var clock: Job? = null
    private var session by mutableStateOf(open(work ?: PlayWork.start(set)))

    val snapshot: PlaySnapshot get() = session.snapshot
    val canListen: Boolean get() = listening.hasPermission
    val hasListened: Boolean get() = listened.hasListened

    /** Between Start and the microphone's first sound. */
    var isOpening by mutableStateOf(false)
        private set

    /** The learner asked to be heard and the device wouldn't listen, so the app plays along. */
    var isMicrophoneOff by mutableStateOf(false)
        private set

    /** The pitch heard now, for a singer to see where their voice is. */
    var pitch by mutableStateOf<Double?>(null)
        private set

    /** How loud the microphone hears, newest last, each from 0 to 1. */
    var levels by mutableStateOf(emptyList<Float>())
        private set

    private var loudest = 0f
    private var levelAt = 0.0

    /** The set as it was last played to its end, kept while the learner reads it back. */
    val played: PlayWork? get() = if (snapshot.stage == PlayStage.Done) snapshot.work else PlayWork.decode(saved.get<String>(PLAYED), set)

    init {
        listening.onHeard = ::heard
        listening.onEnded = ::pause
        listening.onUnavailable = {
            isMicrophoneOff = true
            begin(ear = null)
        }
        music.onInterruption = ::pause
    }

    private fun open(work: PlayWork) =
        PlaySession(set, sound, work, now = { MusicClock.now() * MS }, onTuned = { tuned.keepTuned(set.instrument) })

    /** Takes the work a lesson read back after this model was made, unless the learner already started. */
    fun restore(work: PlayWork) {
        if (snapshot.stage == PlayStage.Idle && !isOpening && work != snapshot.toKeep) session = open(work)
    }

    /** Forgets the set played to its end, for a screen that shows the new one while the learner is asked for the microphone. */
    fun startOver() {
        session = open(PlayWork.start(set))
    }

    /** From the tap that starts the set or goes on with it, once the learner was asked for the microphone. */
    fun start(
        along: Boolean = false,
        again: Boolean = false,
    ) {
        listening.close()
        isMicrophoneOff = false
        if (again) startOver()

        if (along) {
            begin(ear = null)
        } else {
            isOpening = true
            listening.open()
        }
    }

    private fun begin(ear: PlayEar?) {
        isOpening = false
        session.start(ear, tunes = tuned.needsTuning(set.instrument))
        clock?.cancel()
        clock =
            viewModelScope.launch {
                while (isActive) {
                    delay(TICK_MS)
                    session.tick()
                    letGo()
                }
            }
    }

    private fun heard(heard: Heard) {
        if (isOpening) {
            listened.keepListened()
            begin(ear)
        }
        pitch = heard.reading.midi
        readLevel(heard.reading.level.db)
        session.hear(heard.events.map { HeardEvent((heard.openedAt + it.at) * MS, it) }, heard.reading.midi)
        letGo()
    }

    private fun readLevel(db: Double) {
        val share = ((db - QUIET_DB) / (FULL_DB - QUIET_DB)).coerceIn(0.0, 1.0).toFloat()
        loudest = max(loudest, share * share)
        val now = MusicClock.now()
        if (now - levelAt < LEVEL_SECONDS) return
        levels = (levels + loudest).takeLast(MAX_LEVELS)
        loudest = 0f
        levelAt = now
    }

    fun playAlong() {
        if (snapshot.stage.isRunning) {
            session.playAlong()
            letGo()
        } else {
            start(along = true)
        }
    }

    fun tune() = session.tune()

    fun skipTuning() = session.skipTuning()

    fun pause() {
        isOpening = false
        if (snapshot.stage.isRunning) session.pause()
        listening.close()
        letGo()
    }

    /** The microphone is open only while the set listens, and the speaker held only while it runs. */
    private fun letGo() {
        val stage = snapshot.stage
        if (snapshot.isAlongToTheEnd || !stage.isRunning) {
            listening.close()
            levels = emptyList()
            pitch = null
        }
        if (stage.isRunning) return
        clock?.cancel()
        music.release()
        if (stage == PlayStage.Done) saved[PLAYED] = snapshot.toKeep.encode()
    }

    override fun onCleared() {
        listening.close()
        music.onInterruption = null
        music.release()
    }

    companion object {
        private const val MS = 1000.0
        private const val TICK_MS = 40L
        private const val FULL_DB = -15.0
        private const val QUIET_DB = -60.0
        private const val LEVEL_SECONDS = 0.08
        private const val MAX_LEVELS = 160
        private const val PLAYED = "played"

        internal fun create(
            extras: CreationExtras,
            set: PlaySet,
            work: PlayWork?,
        ) = PlaySetModel(extras[APPLICATION_KEY] as Application, set, work, extras.createSavedStateHandle())
    }
}
