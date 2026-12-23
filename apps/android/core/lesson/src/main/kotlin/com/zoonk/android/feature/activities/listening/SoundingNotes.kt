package com.zoonk.android.feature.activities.listening

import kotlin.math.exp
import kotlin.math.max

private const val NOTES = Spectrum.HIGHEST_NOTE - Spectrum.LOWEST_NOTE + 1

/** The first kernel spans two octaves below a note, where what it could be an overtone of lies. */
private const val REACH_BELOW = 24

/**
 * How sure we are that each of the 12 notes sounds in some octave, from 0 to 1. Two small layers of
 * weights, trained on recordings, tell a played note from the overtones of the ones below it.
 */
internal fun soundingNotes(bins: DoubleArray): DoubleArray {
    val matches = overtoneMatches(bins)
    val blend = NoteWeights.blend
    val strongest = DoubleArray(SEMITONES) { Double.NEGATIVE_INFINITY }

    for (note in 0 until NOTES) {
        var sum = blend.bias[0]
        for (channel in blend.kernel.indices) sum += blend.kernel[channel] * neighborMatch(channel, matches, note)

        val name = (Spectrum.LOWEST_NOTE + note) % SEMITONES
        strongest[name] = max(strongest[name], sum)
    }

    return DoubleArray(SEMITONES) { 1 / (1 + exp(-strongest[it])) }
}

private fun overtoneMatches(bins: DoubleArray): DoubleArray {
    val bias = NoteWeights.overtones.bias
    val kernel = NoteWeights.overtones.kernel
    val width = kernel.size / bias.size
    val matches = DoubleArray(bias.size * NOTES)

    for (channel in bias.indices) {
        for (note in 0 until NOTES) {
            val midi = Spectrum.LOWEST_NOTE + note - REACH_BELOW - Spectrum.LOWEST_MIDI
            val start = midi * Spectrum.BINS_PER_SEMITONE
            var sum = bias[channel]

            for (i in max(0, -start) until minOf(width, bins.size - start)) {
                sum += kernel[channel * width + i] * bins[start + i]
            }

            matches[channel * NOTES + note] = max(0.0, sum)
        }
    }

    return matches
}

private fun neighborMatch(
    channel: Int,
    matches: DoubleArray,
    note: Int,
): Double {
    val bias = NoteWeights.neighbors.bias
    val kernel = NoteWeights.neighbors.kernel
    val inputs = NoteWeights.overtones.bias.size
    val width = kernel.size / bias.size / inputs
    val start = note - (width - 1) / 2
    var sum = bias[channel]

    for (input in 0 until inputs) {
        val row = (channel * inputs + input) * width

        for (i in max(0, -start) until minOf(width, NOTES - start)) {
            sum += kernel[row + i] * matches[input * NOTES + start + i]
        }
    }

    return max(0.0, sum)
}
