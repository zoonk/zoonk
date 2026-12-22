package com.zoonk.android.feature.activities.listening

sealed interface ListenTarget {
    data class Chord(
        val pitchClasses: List<Int>,
        /** The music goes on whether or not it was right. */
        val inTime: Boolean = false,
    ) : ListenTarget

    data class Note(
        val midi: Int,
    ) : ListenTarget

    /** Only when each sound starts: claps, taps, drums, strums. */
    data object Rhythm : ListenTarget
}

/** In time, a strum is judged by the chord asked when it began, even once the next is asked. */
internal fun ListenTarget?.keepsStrumOf(before: ListenTarget?): Boolean =
    this is ListenTarget.Chord && inTime && before is ListenTarget.Chord

/** [at] and heardAt count seconds of microphone input, so they don't drift with another clock. */
sealed interface ListenerEvent {
    val at: Double

    data class Chord(
        override val at: Double,
        val heardAt: Double,
        val check: ChordCheck,
    ) : ListenerEvent

    data class Note(
        override val at: Double,
        val heardAt: Double,
        val note: HeardNote,
    ) : ListenerEvent

    data class Start(
        override val at: Double,
    ) : ListenerEvent
}

data class ListenerReading(
    val level: InputLevel = InputLevel.Silent,
    /** With decimals: 69.1 is A4, 10 cents high. Null while the pitch moves or stops. */
    val midi: Double? = null,
    /** Of microphone input since it opened. */
    val seconds: Double = 0.0,
)

/**
 * Hears which notes and chords an instrument plays: `createListener` of packages/player/src/listening, with the same
 * answers for the same sound. It isn't safe to share between threads; [InstrumentListening] runs one off the main thread.
 */
class Listener(
    private val sampleRate: Int,
) {
    private val meter = LevelMeter(sampleRate)
    private val onsets = OnsetDetector(sampleRate)
    private val pitches = PitchDetector(sampleRate)
    private val chords = ChordTracker(sampleRate, ::latest)
    private val notes = NoteTracker()
    private val history = DoubleArray(Frame.HISTORY)
    private val pending = DoubleArray(Frame.HOP)
    private var filled = 0
    private var heard = 0L
    private var isPaused = false
    private var lastStart = 0.0
    private var level = InputLevel.Silent
    private var target: ListenTarget? = null

    /** What sounds now, for a tuner or a meter. */
    val reading: ListenerReading get() = ListenerReading(level, notes.steadyPitch, heard.toDouble() / sampleRate)

    /** Drops what still sounds, except a strum in time. */
    fun setTarget(next: ListenTarget?) {
        val keepsStrum = next.keepsStrumOf(target)
        target = next
        if (!keepsStrum) reset()
    }

    /** Stops judging while the app itself makes a sound. */
    fun pause() {
        isPaused = true
        reset()
    }

    /** Judges only what starts from here on; a note still ringing doesn't count. */
    fun resume() {
        isPaused = false
        reset()
    }

    /** Takes samples from -1 to 1, in chunks of any size. */
    fun push(samples: FloatArray): List<ListenerEvent> =
        buildList {
            for (sample in samples) {
                pending[filled] = sample.toDouble()
                filled += 1

                if (filled == Frame.HOP) {
                    filled = 0
                    readHop(this)
                }
            }
        }

    private fun reset() {
        chords.reset()
        notes.reset()
    }

    private fun latest(count: Int): DoubleArray = history.copyOfRange(history.size - count, history.size)

    private fun readHop(events: MutableList<ListenerEvent>) {
        history.copyInto(history, 0, Frame.HOP)
        pending.copyInto(history, history.size - Frame.HOP)
        heard += Frame.HOP
        level = meter.read(pending)

        val now = heard.toDouble() / sampleRate
        val isStart = onsets.read(latest(Frame.ONSET_WINDOW), level.isPlaying)

        if (isPaused) {
            readNote(now)?.let { events += it }
            return
        }

        // The same chord strummed again over its own ring gets little louder.
        val isStrum = level.riseDb >= Level.STRIKE_RISE_DB || (target as? ListenTarget.Chord)?.inTime == true
        val at = now - (Frame.HOP + Frame.ONSET_WINDOW / 2).toDouble() / sampleRate

        if (isStart) {
            lastStart = at
            notes.attack()
            events += ListenerEvent.Start(at)
        }

        readNote(now)?.let { events += it }
        readChord(now, at.takeIf { isStart && isStrum })?.let { events += it }
    }

    private fun readNote(now: Double): ListenerEvent? {
        val isReading = heard / Frame.HOP % PitchLimit.HOPS_PER_READING == 0L
        val current = target
        if (!isReading || current is ListenTarget.Chord || current is ListenTarget.Rhythm) return null

        val pitch = if (level.isPlaying) pitches.read(latest(Frame.PITCH_WINDOW)) else null
        val asked = (current as? ListenTarget.Note)?.midi.takeUnless { isPaused }
        return notes.read(asked, level.db, pitch)?.let { ListenerEvent.Note(at = lastStart, heardAt = now, note = it) }
    }

    private fun readChord(
        now: Double,
        startedAt: Double?,
    ): ListenerEvent? {
        val asked = target as? ListenTarget.Chord ?: return null
        val chord = if (startedAt == null) chords.hop(now) else chords.attack(asked, startedAt, now)
        return chord?.let { ListenerEvent.Chord(at = it.at, heardAt = now, check = it.check) }
    }
}
