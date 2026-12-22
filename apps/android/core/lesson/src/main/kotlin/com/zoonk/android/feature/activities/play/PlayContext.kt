package com.zoonk.android.feature.activities.play

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.zoonk.android.feature.activities.listening.ListenTarget
import com.zoonk.android.feature.activities.listening.ListenerEvent
import com.zoonk.android.feature.activities.listening.NoteMatch
import com.zoonk.android.feature.activities.music.MusicNotes.OCTAVE
import com.zoonk.api.models.PlayLimits
import com.zoonk.api.models.PlayMark
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

enum class PlayStage {
    Idle,
    Tuning,
    Humming,
    Playing,
    Paused,
    Done,
    ;

    val isRunning: Boolean get() = this == Tuning || this == Humming || this == Playing
}

/** The string or key to ring: [midi] is null when nothing says which one it is. */
data class PlayHint(
    val midi: Int?,
)

data class PlaySnapshot(
    val work: PlayWork,
    val stage: PlayStage = PlayStage.Idle,
    /** The step shown large, counting repeats. */
    val step: Int = 0,
    val hint: PlayHint? = null,
    /** From 0 to 1, how much of a held hum is in. */
    val hummed: Float = 0f,
    /** The app is making the sound, so it isn't listening. */
    val isSounding: Boolean = false,
    /** Help turned Play along on for this part only: the next one is listened to again. */
    val listensNext: Boolean = false,
    /** Set while the part keeps time. */
    val timeline: PlayTimeline? = null,
    val tuning: TuningView? = null,
) {
    /** The learner chose Play along, or there's no microphone. */
    val isAlongToTheEnd: Boolean get() = work.isAlong && !listensNext

    /** What an unfinished set keeps: opened again, it listens unless Play along was to the end. */
    val toKeep: PlayWork get() = work.copy(isAlong = isAlongToTheEnd)
}

data class PlayNote(
    val inMs: Double,
    val lastsMs: Double,
    val midis: List<Int>,
)

interface PlaySound {
    fun click(inMs: Double)

    /** Returns how much later than asked the first of them can be heard, in milliseconds. */
    fun play(notes: List<PlayNote>): Double

    fun stop()
}

interface PlayEar {
    fun setTarget(target: ListenTarget?)

    fun pause()

    fun resume()
}

/** One event the listener told, with [at] on the session's clock. */
data class HeardEvent(
    val at: Double,
    val event: ListenerEvent,
)

/** One thing the learner does: tuning, humming, a step that waits or a part that keeps time. */
internal interface PlayPhase {
    fun hear(
        at: Double,
        events: List<HeardEvent>,
        midi: Double?,
    )

    fun tick(at: Double)
}

/** What a set's phases share: what the screen shows, the listener and the speaker. */
internal class PlayContext(
    val set: PlaySet,
    val sound: PlaySound,
    private val clock: () -> Double,
    work: PlayWork,
) {
    var read by mutableStateOf(
        PlaySnapshot(
            work,
            stage = if (work.isFinished(set)) PlayStage.Done else PlayStage.Idle,
            step = work.marks[work.part].size,
        ),
    )
        private set

    var ear: PlayEar? = null

    var soundsUntil = 0.0
        private set

    val now: Double get() = clock()
    val limits: PlayLimits get() = set.limits
    val part: PlayPart get() = set.parts[read.work.part]
    val marks: List<PlayMark> get() = read.work.marks[read.work.part]

    fun update(change: (PlaySnapshot) -> PlaySnapshot) {
        read = change(read)
    }

    fun setMarks(next: List<PlayMark>) {
        if (next == marks) return
        update { shown ->
            shown.copy(
                work = shown.work.copy(marks = shown.work.marks.mapIndexed { index, own -> if (index == shown.work.part) next else own }),
            )
        }
    }

    /** A part that keeps time is played in one go, so one that stopped midway starts over. */
    fun rewind() {
        if (!read.work.isAlong && part.keepsTime) setMarks(emptyList())
        update { it.copy(step = min(marks.size, part.sequence.lastIndex)) }
    }

    fun listenFor(target: ListenTarget?) {
        ear?.setTarget(target)
    }

    /** Pauses the listener while the app sounds, so it never hears itself. */
    fun soundUntil(until: Double) {
        soundsUntil = until
        ear?.pause()
        update { it.copy(isSounding = true) }
    }

    /** While the app plays a part for the learner, the ear stays closed between its notes too. */
    fun hush() {
        if (read.work.isAlong) ear?.pause() else ear?.resume()
        update { it.copy(isSounding = false) }
    }

    /** Clears what the last phase showed or sounded. */
    fun settle() {
        sound.stop()
        hush()
        update { it.copy(hint = null, hummed = 0f, timeline = null, tuning = null) }
    }

    /** Plays what the learner is asked for. */
    fun show(midis: List<Int>) {
        val late = sound.play(listOf(PlayNote(inMs = 0.0, lastsMs = TARGET_MS, midis = midis)))
        soundUntil(now + late + TARGET_MS + RING_MS)
    }

    companion object {
        private const val TARGET_MS = 1200.0

        /** What the speaker played takes this long to leave the room. */
        const val RING_MS = 250.0
    }
}

/** What a long silence asks for: the app plays the target once, and much later the set pauses. */
internal class QuietWait(
    private val limits: PlayLimits,
    since: Double,
) {
    enum class Ask { Pause, Show }

    private var quietSince = since
    private var isShown = false

    fun heard(at: Double) {
        quietSince = max(quietSince, at)
    }

    fun next(now: Double): Ask? {
        val quietMs = now - quietSince
        if (quietMs >= limits.help.pauseAfterMs) return Ask.Pause
        if (isShown || quietMs < limits.help.playAfterMs) return null
        isShown = true
        return Ask.Show
    }
}

internal fun PlayStep.midis(transpose: Int): List<Int> = (this as? PlayStep.Sounded)?.midis.orEmpty().map { it + transpose }

internal fun PlayStep.target(transpose: Int): ListenTarget? =
    when (this) {
        is PlayStep.Note -> ListenTarget.Note(midi + transpose)
        is PlayStep.Chord -> ListenTarget.Chord(pitchClasses)
        is PlayStep.Rest -> null
    }

/** Null for a sound that only started. */
internal fun ListenerEvent.isMatch(limits: PlayLimits): Boolean? =
    when (this) {
        is ListenerEvent.Chord -> check.isRight
        is ListenerEvent.Note -> note.match == NoteMatch.Right || (limits.anyOctave && note.match == NoteMatch.Octave)
        is ListenerEvent.Start -> null
    }

/** Whether a steady pitch is this single note's, in any octave. */
internal fun PlayStep.hasPitch(
    pitch: Double,
    transpose: Int,
): Boolean {
    val asked = (this as? PlayStep.Note)?.midi ?: return false
    val distance = abs(pitch - asked - transpose)
    return abs(distance - OCTAVE * (distance / OCTAVE).roundToInt()) <= PITCH_WITHIN
}

private const val PITCH_WITHIN = 0.5

/** The one string or key that carries a note missing from two tries. Two that share it can't be told apart. */
internal fun PlayStep.hintFor(missing: List<List<Int>>): PlayHint {
    val chord = this as? PlayStep.Chord ?: return PlayHint(null)
    val note = chord.pitchClasses.firstOrNull { pitch -> missing.count { pitch in it } >= MISSED_TWICE } ?: return PlayHint(null)
    return PlayHint(chord.midis.filter { it % OCTAVE == note }.singleOrNull())
}

private const val MISSED_TWICE = 2
