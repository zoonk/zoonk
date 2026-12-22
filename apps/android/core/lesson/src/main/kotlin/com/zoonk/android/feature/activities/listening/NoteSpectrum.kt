package com.zoonk.android.feature.activities.listening

import kotlin.math.PI
import kotlin.math.atan2
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt

private const val BINS = (Spectrum.HIGHEST_MIDI - Spectrum.LOWEST_MIDI) * Spectrum.BINS_PER_SEMITONE + 1

/** A spectrum on the piano's scale, moved to concert pitch, so a flat guitar reads like a tuned one. */
internal class NoteSpectrum(
    sampleRate: Int,
) {
    private val size = Frame.SPECTRUM_WINDOW
    private val fft = Fft(size)
    private val re = DoubleArray(size)
    private val im = DoubleArray(size)
    private val magnitudes = DoubleArray(size / 2 + 1)
    private val centers = DoubleArray(BINS) { binHz(it) * size / sampleRate }
    private val reach = 2.0.pow(1.0 / (2 * SEMITONES * Spectrum.BINS_PER_SEMITONE))

    fun read(samples: DoubleArray): DoubleArray {
        fillMagnitudes(samples)

        val raw = DoubleArray(BINS) { readBin(centers[it]) }
        val top = raw.max()
        val scaled = DoubleArray(BINS) { if (top > 0) sqrt(raw[it] / top) else 0.0 }
        val shift = tuningShift(scaled)

        return DoubleArray(BINS) { interpolate(scaled, (it + shift).coerceIn(0.0, BINS - 1.0)) }
    }

    private fun fillMagnitudes(samples: DoubleArray) {
        re.fill(0.0)
        im.fill(0.0)
        for (i in samples.indices) re[i] = samples[i] * (1 - cos(2 * PI * i / samples.size)) / 2
        fft.forward(re, im)
        for (i in magnitudes.indices) magnitudes[i] = sqrt(re[i] * re[i] + im[i] * im[i])
    }

    private fun readBin(center: Double): Double {
        var best = interpolate(magnitudes, center)
        for (i in ceil(center / reach).toInt()..floor(center * reach).toInt()) best = max(best, magnitudes[i])
        return best
    }
}

private fun binHz(bin: Int): Double {
    val midi = Spectrum.LOWEST_MIDI + bin.toDouble() / Spectrum.BINS_PER_SEMITONE
    return A4_HZ * 2.0.pow((midi - A4_MIDI) / SEMITONES)
}

private fun interpolate(
    values: DoubleArray,
    position: Double,
): Double {
    val index = floor(position).toInt()
    val share = position - index
    return values[index] * (1 - share) + values.getOrElse(index + 1) { 0.0 } * share
}

/** How far the peaks sit from concert pitch, in bins. */
private fun tuningShift(spectrum: DoubleArray): Double {
    var x = 0.0
    var y = 0.0

    for (bin in spectrum.indices) {
        val value = contrast(spectrum, bin)
        val angle = 2 * PI * bin / Spectrum.BINS_PER_SEMITONE
        x += value * cos(angle)
        y += value * sin(angle)
    }

    return atan2(y, x) * Spectrum.BINS_PER_SEMITONE / (2 * PI)
}

/** What a bin holds above the average around it, so only peaks say how the sound is tuned. */
private fun contrast(
    spectrum: DoubleArray,
    bin: Int,
): Double {
    val radius = Spectrum.CONTRAST_RADIUS
    var sum = 0.0
    for (i in bin - radius..bin + radius) sum += spectrum[i.coerceIn(0, spectrum.lastIndex)]
    return max(0.0, spectrum[bin] - sum / (radius * 2 + 1))
}
