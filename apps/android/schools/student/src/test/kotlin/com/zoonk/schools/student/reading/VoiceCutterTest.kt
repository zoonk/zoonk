package com.zoonk.schools.student.reading

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** A word cut in two is heard as two wrong ones, and the child is told they misread it. */
class VoiceCutterTest {
    private val pieces = mutableListOf<FloatArray>()
    private val cutter = VoiceCutter { pieces += it }

    private fun sound(
        ms: Int,
        level: Float,
    ) = FloatArray(VOICE_RATE / 1000 * ms) { if (it % 2 == 0) level else -level }

    private fun seconds(piece: FloatArray) = piece.size / VOICE_RATE.toDouble()

    @Test
    fun aPieceEndsAtAPauseAndNeverBeforeTwoSeconds() {
        cutter.add(sound(1000, 0.5f) + sound(400, 0.01f) + sound(1500, 0.5f) + sound(300, 0.01f))

        assertEquals(listOf(3.15), pieces.map(::seconds))
    }

    @Test
    fun aWhisperHasPausesToo() {
        cutter.add(sound(2200, 0.02f) + sound(300, 0.001f))

        assertEquals(1, pieces.size)
    }

    @Test
    fun aVoiceThatNeverStopsIsCutWhereItIsLowest() {
        cutter.add(sound(6000, 0.5f) + sound(100, 0.2f) + sound(2900, 0.5f))

        assertEquals(listOf(6.05), pieces.map(::seconds))
    }

    @Test
    fun nothingSaidIsLostHoweverItArrives() {
        val said = sound(2400, 0.5f) + sound(300, 0.01f) + sound(1300, 0.4f)
        said.toList().chunked(777).forEach { cutter.add(it.toFloatArray()) }
        cutter.end()

        val sent = pieces.fold(FloatArray(0), FloatArray::plus)
        assertTrue(sent.contentEquals(said.copyOf(sent.size)))
        assertTrue(said.size - sent.size < VOICE_RATE / 20)
    }
}
