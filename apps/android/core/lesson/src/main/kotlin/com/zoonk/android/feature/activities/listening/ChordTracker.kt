package com.zoonk.android.feature.activities.listening

import kotlin.math.floor
import kotlin.math.min

private class Strum(
    val at: Double,
) {
    var isDone = false
    var lastString = at
    val readings = mutableListOf<DoubleArray>()
}

internal class HeardChord(
    val at: Double,
    val check: ChordCheck,
)

/** Judges one strum at a time, once a slow strum's last string has had time to ring. */
internal class ChordTracker(
    private val sampleRate: Int,
    private val latest: (count: Int) -> DoubleArray,
) {
    private val spectrum = NoteSpectrum(sampleRate)
    private var strum: Strum? = null
    private var hops = 0

    fun attack(
        asked: List<Int>,
        at: Double,
        now: Double,
    ): HeardChord? {
        val current = strum?.takeIf { !it.isDone }

        if (current != null && at - current.lastString < ChordLimit.STRUM_GAP_SECONDS) {
            current.lastString = at
            current.readings.clear()
            return null
        }

        val heard = current?.let { cutShort(it, asked, now) }
        strum = Strum(at)
        return heard
    }

    fun hop(
        asked: List<Int>,
        now: Double,
    ): HeardChord? {
        hops += 1
        val current = strum
        if (current == null || current.isDone || hops % ChordLimit.HOPS_PER_READING != 0) return null

        val since = now - current.lastString
        if (since < ChordLimit.FIRST_READING_SECONDS) return null

        read(current, now)
        return if (since < ChordLimit.DECIDE_SECONDS) null else judge(current, asked)
    }

    fun reset() {
        strum = null
    }

    private fun read(
        strum: Strum,
        now: Double,
    ) {
        val length = floor((now - strum.at - ChordLimit.SKIP_SECONDS) * sampleRate).toInt()
        strum.readings += soundingNotes(spectrum.read(latest(min(Frame.SPECTRUM_WINDOW, length))))
    }

    private fun judge(
        strum: Strum,
        asked: List<Int>,
    ): HeardChord? {
        val average = DoubleArray(SEMITONES) { note -> strum.readings.sumOf { it[note] } / strum.readings.size }
        val check = checkChord(asked, average)
        strum.isDone = true
        return if (check.sounding.size < ChordLimit.MIN_SOUNDING) null else HeardChord(strum.at, check)
    }

    /** The next strum came early: enough was heard to say yes, not to say no. */
    private fun cutShort(
        strum: Strum,
        asked: List<Int>,
        now: Double,
    ): HeardChord? {
        if (now - strum.lastString < ChordLimit.SHORTEST_SECONDS) return null
        read(strum, now)
        return judge(strum, asked)?.takeIf { it.check.isRight }
    }
}
