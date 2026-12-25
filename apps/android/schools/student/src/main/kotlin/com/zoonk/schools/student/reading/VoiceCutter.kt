package com.zoonk.schools.student.reading

import kotlin.math.max
import kotlin.math.sqrt

/** The one rate a child's voice is sent at, in samples a second. */
internal const val VOICE_RATE = 16_000

private const val WINDOW_MS = 50
private const val WINDOW = VOICE_RATE * WINDOW_MS / 1000

/** A pause this long is between words, whoever reads. */
private const val PAUSE = 250 / WINDOW_MS
private const val SHORTEST = 2000 / WINDOW_MS

/** With no pause by now, it's cut where the voice was lowest. */
private const val LONGEST = 9000 / WINDOW_MS

/** Against the loudest moment so far, so a whisper has pauses too. */
private const val QUIET_SHARE = 0.18f

/**
 * Cuts a voice into pieces at its pauses, so no word is split and each is heard a moment after it's said, as the web's
 * `createVoiceCutter` does. A piece leaves here once and isn't kept.
 */
internal class VoiceCutter(
    private val onPiece: (FloatArray) -> Unit,
) {
    private var waiting = FloatArray(0)
    private val windows = mutableListOf<FloatArray>()
    private val levels = mutableListOf<Float>()
    private var loudest = 0f

    /** How loud it is now, from 0 to 1. */
    @Volatile
    var level = 0f
        private set

    fun add(samples: FloatArray) {
        val all = waiting + samples
        val count = all.size / WINDOW
        repeat(count) { addWindow(all.copyOfRange(it * WINDOW, (it + 1) * WINDOW)) }
        waiting = all.copyOfRange(count * WINDOW, all.size)
    }

    /** What's left when they stop. */
    fun end() {
        if (windows.isNotEmpty()) cut(windows.size)
        waiting = FloatArray(0)
    }

    private fun addWindow(samples: FloatArray) {
        level = sqrt(samples.fold(0f) { sum, one -> sum + one * one } / samples.size)
        windows += samples
        levels += level
        loudest = max(loudest, level)
        val isPause = levels.size >= SHORTEST && levels.takeLast(PAUSE).all { it < loudest * QUIET_SHARE }
        when {
            isPause -> cut(windows.size)
            windows.size >= LONGEST -> cut(lowest() + 1)
        }
    }

    private fun lowest(): Int {
        val from = levels.size / 2
        return from + levels.drop(from).let { late -> late.indexOf(late.min()) }
    }

    private fun cut(count: Int) {
        val piece = FloatArray(count * WINDOW)
        windows.take(count).forEachIndexed { index, one -> one.copyInto(piece, index * WINDOW) }
        windows.subList(0, count).clear()
        levels.subList(0, count).clear()
        onPiece(piece)
    }
}
