package com.zoonk.android.feature.activities.listening

import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.log2
import kotlin.math.min

/** [clarity] is 1 for a perfectly periodic sound. */
internal class Pitch(
    val clarity: Double,
    val midi: Double,
)

private const val PARABOLA = 4

/** McLeod's pitch method: the normalized square difference of the window with itself, lag by lag. */
internal class PitchDetector(
    private val sampleRate: Int,
) {
    private val size = Frame.PITCH_WINDOW
    private val fft = Fft(size * 2)
    private val re = DoubleArray(size * 2)
    private val im = DoubleArray(size * 2)
    private val curve = DoubleArray(size)
    private val longest = min(size - 1, ceil(sampleRate / PitchLimit.MIN_HZ).toInt())
    private val shortest = floor(sampleRate / PitchLimit.MAX_HZ).toInt()

    fun read(window: DoubleArray): Pitch? {
        fillCurve(window)

        val tops = humpTops()
        val highest = tops.maxOfOrNull { curve[it] } ?: return null
        val first = tops.first { curve[it] >= highest * PitchLimit.FIRST_PEAK_SHARE }

        val before = curve[first - 1]
        val at = curve[first]
        val after = curve[first + 1]
        val bend = before - 2 * at + after
        val shift = if (bend == 0.0) 0.0 else (before - after) / (2 * bend)
        val midi = A4_MIDI + SEMITONES * log2(sampleRate / (first + shift) / A4_HZ)

        return Pitch(clarity = min(1.0, at - (before - after) * shift / PARABOLA), midi = midi)
    }

    private fun fillCurve(window: DoubleArray) {
        re.fill(0.0)
        im.fill(0.0)
        window.copyInto(re)
        fft.forward(re, im)

        for (i in re.indices) {
            re[i] = re[i] * re[i] + im[i] * im[i]
            im[i] = 0.0
        }

        fft.forward(re, im)

        var energy = 2 * re[0] / re.size

        for (lag in 0..longest) {
            if (lag > 0) energy -= window[lag - 1] * window[lag - 1] + window[size - lag] * window[size - lag]
            curve[lag] = if (energy > 0) 2 * re[lag] / re.size / energy else 0.0
        }
    }

    /** One index per hump: the highest lag between two crossings of zero. */
    private fun humpTops(): List<Int> {
        val tops = mutableListOf<Int>()
        var i = 1

        while (i < longest && curve[i] > 0) i += 1

        while (i < longest) {
            while (i < longest && curve[i] <= 0) i += 1

            var top = i

            while (i < longest && curve[i] > 0) {
                if (curve[i] > curve[top]) top = i
                i += 1
            }

            if (i < longest && top >= shortest) tops += top
        }

        return tops
    }
}
