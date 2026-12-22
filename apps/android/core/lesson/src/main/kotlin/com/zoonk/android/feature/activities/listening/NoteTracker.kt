package com.zoonk.android.feature.activities.listening

import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

enum class NoteMatch { Octave, Other, Right }

data class HeardNote(
    /** From the asked note when it was right, from the nearest note otherwise. */
    val cents: Int,
    val match: NoteMatch,
    val midi: Int,
)

private fun median(values: List<Double>): Double = values.sorted()[values.size / 2]

private fun matchOf(
    midi: Double,
    asked: Int,
): NoteMatch {
    val distance = abs(midi - asked)
    if (distance <= NoteLimit.RIGHT_WITHIN) return NoteMatch.Right

    val fromOctave = abs(distance - (distance / SEMITONES).roundToInt() * SEMITONES)
    return if (fromOctave <= NoteLimit.RIGHT_WITHIN) NoteMatch.Octave else NoteMatch.Other
}

private fun heardNote(
    midi: Double,
    asked: Int,
): HeardNote {
    val match = matchOf(midi, asked)
    val nearest = if (match == NoteMatch.Right) asked else midi.roundToInt()
    return HeardNote(cents = ((midi - nearest) * CENTS).roundToInt(), match = match, midi = nearest)
}

/** [rise] is how far it climbed back from its quietest since it was heard. */
private class Ringing(
    val midi: Double,
    var quietest: Double,
    var rise: Double = 0.0,
)

/**
 * Follows one steady pitch at a time and judges it once. A note already heard counts again only when
 * it's struck again, louder than it had faded to, so one still ringing is never a new answer.
 */
internal class NoteTracker {
    private val steady = mutableListOf<Double>()
    private var gap = 0
    private var loudness = Level.SILENCE_DB
    private var ringing: Ringing? = null
    private var isJudged = false

    /** The pitch once it holds still, for a tuner; null while it moves or stops. */
    val steadyPitch: Double? get() = if (steady.size < NoteLimit.RIGHT_READINGS) null else median(steady)

    fun attack() {
        steady.clear()
        isJudged = false
    }

    /** What sounds now belongs to the question before. */
    fun reset() {
        keepRinging()
        attack()
    }

    fun read(
        asked: Int?,
        db: Double,
        pitch: Pitch?,
    ): HeardNote? {
        hearLoudness(db)

        if (pitch == null || pitch.clarity < PitchLimit.MIN_CLARITY) {
            gap += 1
            if (gap >= NoteLimit.GAP_READINGS) attack()
            return null
        }

        gap = 0
        follow(pitch.midi)

        if (asked == null || isJudged || steady.size < NoteLimit.RIGHT_READINGS) return null

        val midi = median(steady)
        val heard = heardNote(midi, asked)

        if (heard.match != NoteMatch.Right && steady.size < NoteLimit.OTHER_READINGS) return null
        if (isStillRinging(midi)) return null

        isJudged = true
        keepRinging()
        return heard
    }

    private fun hearLoudness(db: Double) {
        loudness += (db - loudness) * NoteLimit.LOUDNESS_SHARE

        ringing?.let {
            it.quietest = min(it.quietest, loudness)
            it.rise = max(it.rise, loudness - it.quietest)
        }
    }

    private fun follow(midi: Double) {
        if (steady.isNotEmpty() && abs(midi - median(steady)) > NoteLimit.STEADY_WITHIN) attack()
        steady += midi
    }

    private fun isStillRinging(midi: Double): Boolean =
        ringing?.let { abs(it.midi - midi) <= NoteLimit.STEADY_WITHIN && it.rise < Level.STRIKE_RISE_DB } ?: false

    private fun keepRinging() {
        if (steady.isNotEmpty()) ringing = Ringing(midi = median(steady), quietest = loudness)
    }
}
