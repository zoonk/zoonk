package com.zoonk.android.feature.activities.listening

import kotlin.math.PI
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.ln1p
import kotlin.math.max
import kotlin.math.pow
import kotlin.math.roundToInt
import kotlin.math.sqrt

/** Finds where a sound starts: many bands getting louder at once, against how much they usually move. */
internal class OnsetDetector(
    sampleRate: Int,
) {
    private val size = Frame.ONSET_WINDOW
    private val fft = Fft(size)
    private val re = DoubleArray(size)
    private val im = DoubleArray(size)
    private val hann = DoubleArray(size) { 1 - cos(2 * PI * it / size) }
    private val edges =
        IntArray(Onset.BANDS + 1) { band ->
            val hz = Onset.LOWEST_HZ * (Onset.HIGHEST_HZ / Onset.LOWEST_HZ).pow(band.toDouble() / Onset.BANDS)
            (hz * size / sampleRate).roundToInt()
        }
    private val past = ArrayDeque<DoubleArray>()
    private val rises = ArrayDeque<Double>()
    private val minGap = ceil(Onset.MIN_GAP_SECONDS * sampleRate / Frame.HOP).toInt()
    private var sinceOnset = minGap

    /**
     * Called once per hop with the newest samples. True one hop after the rise peaks. A rise too quiet to be playing, such
     * as a hand brushing the strings, doesn't hide the strum right behind it.
     */
    fun read(
        window: DoubleArray,
        isPlaying: Boolean,
    ): Boolean {
        val bands = readBands(window)
        val rise = riseOf(bands)
        past.addLast(bands)
        rises.addLast(rise)
        sinceOnset += 1

        if (rises.size > Onset.MEAN_FRAMES) {
            rises.removeFirst()
            past.removeFirst()
        }

        val peak = rises.getOrElse(rises.size - 2) { 0.0 }
        val earlier = rises.getOrElse(rises.size - 3) { 0.0 }
        val isPeak = peak >= earlier && peak > rise
        val isLoud = isPlaying && peak > Onset.THRESHOLD + rises.average() * Onset.OVER_MEAN
        val starts = isPeak && isLoud && sinceOnset >= minGap

        if (starts) sinceOnset = 0
        return starts
    }

    private fun readBands(window: DoubleArray): DoubleArray {
        im.fill(0.0)
        for (i in 0 until size) re[i] = window[i] * hann[i] / 2
        fft.forward(re, im)

        return DoubleArray(Onset.BANDS) { band ->
            val from = edges[band]
            val to = max(from + 1, edges[band + 1])
            var sum = 0.0
            for (i in from until to) sum += sqrt(re[i] * re[i] + im[i] * im[i])
            ln1p(Onset.LOUDNESS * sum / (to - from))
        }
    }

    private fun riseOf(bands: DoubleArray): Double {
        val before = past.getOrNull(past.size - Onset.LAG) ?: return 0.0
        var sum = 0.0
        for (band in bands.indices) sum += max(0.0, bands[band] - before[band])
        return sum / Onset.BANDS
    }
}
