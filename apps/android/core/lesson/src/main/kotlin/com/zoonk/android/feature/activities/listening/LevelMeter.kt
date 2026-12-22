package com.zoonk.android.feature.activities.listening

import kotlin.math.abs
import kotlin.math.log10
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt

data class InputLevel(
    /** Loudness of the newest samples: 0 is the loudest the microphone can take. */
    val db: Double,
    val isClipped: Boolean,
    /** Loud enough, for this room and this player, to be worth judging. */
    val isPlaying: Boolean,
    /** Over the quietest moment just before, so a new strum stands out from one still ringing. */
    val riseDb: Double,
) {
    companion object {
        val Silent = InputLevel(db = Level.SILENCE_DB, isClipped = false, isPlaying = false, riseDb = 0.0)
    }
}

private const val DB_PER_TENFOLD = 20

internal class LevelMeter(
    sampleRate: Int,
) {
    private val hopSeconds = Frame.HOP.toDouble() / sampleRate
    private var loudest = Level.SILENCE_DB
    private var room = 0.0
    private var clippedShare = 0.0
    private val recent = ArrayDeque<Double>()

    fun read(hop: DoubleArray): InputLevel {
        var energy = 0.0
        var clipped = 0

        for (sample in hop) {
            energy += sample * sample
            if (abs(sample) >= Level.CLIPPED_VALUE) clipped += 1
        }

        val db = max(Level.SILENCE_DB, DB_PER_TENFOLD * log10(sqrt(energy / hop.size)))
        room = min(db, room + Level.ROOM_RISE_DB_PER_SECOND * hopSeconds)
        loudest = max(db, loudest - Level.LOUDEST_FALL_DB_PER_SECOND * hopSeconds)
        recent.addLast(db)
        if (recent.size > Level.RISE_HOPS) recent.removeFirst()
        clippedShare += (clipped.toDouble() / hop.size - clippedShare) * hopSeconds

        return InputLevel(
            db = db,
            isClipped = clippedShare > Level.CLIPPED_SHARE,
            isPlaying = db > Level.QUIET_DB && db > room + Level.OVER_ROOM_DB && db > loudest - Level.UNDER_LOUDEST_DB,
            riseDb = recent.max() - recent.min(),
        )
    }
}
