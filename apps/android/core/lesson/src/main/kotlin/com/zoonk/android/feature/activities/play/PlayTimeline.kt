package com.zoonk.android.feature.activities.play

import kotlin.math.ceil
import kotlin.math.max
import kotlin.math.min

/** Every moment of a part that keeps time, in milliseconds on the session's clock. */
data class PlayTimeline(
    val beatMs: Double,
    /** When each click of the count-in falls. */
    val clicks: List<Double>,
    val endsAt: Double,
    /** The step it starts on: later than the first when Play along takes over midway. */
    val from: Int,
    /** When a sound starts counting for each step, a little before its own time. */
    val opens: List<Double>,
    /** When each step is shown large: ahead of its time, so the hands can get there. */
    val shows: List<Double>,
    val starts: List<Double>,
) {
    val firstAt: Double get() = starts[from]

    /** The step whose moment has come, by one of the lists of times. */
    fun stepAt(
        now: Double,
        times: List<Double>,
    ): Int = max(from, times.indexOfLast { it <= now })

    companion object {
        /** The learner sees where the hands go before the count starts. */
        private const val READY_MS = 1500
        private const val MIN_COUNT = 3
        private const val LATE_SHARE = 3
        private const val MS_PER_MINUTE = 60_000.0

        /** A chord is judged this long after it's strummed, so its step can't give way sooner. */
        private const val CHORD_VERDICT_MS = 650

        fun of(
            part: PlayPart,
            from: Int,
            now: Double,
            earlyMs: Long,
        ): PlayTimeline {
            val steps = part.sequence
            val beatMs = MS_PER_MINUTE / part.tempo
            val count = part.countBeats(from)
            val firstAt = now + READY_MS + count * beatMs
            val starts = part.beats.map { firstAt + (it - part.beats[from]) * beatMs }
            val beforeMs = { index: Int ->
                if (index ==
                    from
                ) {
                    Double.POSITIVE_INFINITY
                } else {
                    (steps.getOrNull(index - 1)?.beats ?: 0.0) * beatMs
                }
            }
            val earlyOf = { index: Int ->
                if (steps.getOrNull(index - 1) is PlayStep.Chord) {
                    max(0.0, min(earlyMs.toDouble(), beforeMs(index) - CHORD_VERDICT_MS))
                } else {
                    min(earlyMs.toDouble(), beforeMs(index) / LATE_SHARE)
                }
            }

            return PlayTimeline(
                beatMs = beatMs,
                clicks = List(ceil(count).toInt()) { firstAt + (it - count) * beatMs },
                endsAt = starts.last(),
                from = from,
                opens = steps.indices.map { starts[it] - earlyOf(it) },
                shows = steps.indices.map { starts[it] - min(beatMs, beforeMs(it) / 2) },
                starts = starts.dropLast(1),
            )
        }

        /** A bar of clicks, or two short ones, and then what comes before a tune that starts mid-bar. */
        private fun PlayPart.countBeats(from: Int): Double {
            val bar = if (beatsPerBar < MIN_COUNT) beatsPerBar * 2 else beatsPerBar
            return bar + if (from == 0 && pickup > 0) beatsPerBar - pickup else 0.0
        }
    }
}
