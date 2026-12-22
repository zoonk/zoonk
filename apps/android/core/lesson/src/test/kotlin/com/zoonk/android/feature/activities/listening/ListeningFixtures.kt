package com.zoonk.android.feature.activities.listening

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder

/** The sounds and answers in packages/player/src/listening/fixtures, which the web listener is tested on too. */
internal object ListeningFixtures {
    private val folder = File(requireNotNull(System.getProperty("zoonk.listeningFixtures")))

    val expected: Expected = Json.decodeFromString(File(folder, "expected.json").readText())

    fun sound(name: String): Sound {
        val file = ByteBuffer.wrap(File(folder, "$name.wav").readBytes()).order(ByteOrder.LITTLE_ENDIAN)
        val sampleRate = file.getInt(RATE_OFFSET)
        file.position(DATA_OFFSET)
        val samples = file.asShortBuffer()
        return Sound(sampleRate, FloatArray(samples.remaining()) { samples[it] / FULL_SCALE })
    }

    class Sound(
        val sampleRate: Int,
        val samples: FloatArray,
    ) {
        val firstHalf get() = samples.copyOfRange(0, samples.size / 2)
        val secondHalf get() = samples.copyOfRange(samples.size / 2, samples.size)
    }

    @Serializable
    class Expected(
        val chords: List<ChordCase>,
        val notes: List<NoteCase>,
        val strumSeconds: List<Double>,
        val withinCents: Int,
        val withinSeconds: Double,
    )

    @Serializable
    class ChordCase(
        val asked: List<Int>,
        val sound: String,
        val verdicts: List<ChordVerdict>,
    )

    @Serializable
    data class ChordVerdict(
        val foreign: List<Int>,
        val isRight: Boolean,
        val missing: List<Int>,
    )

    @Serializable
    class NoteCase(
        val asked: Int,
        val cents: Int,
        val sound: String,
        val verdicts: List<NoteVerdict>,
    )

    @Serializable
    data class NoteVerdict(
        val match: String,
        val midi: Int,
    )

    private const val DATA_OFFSET = 44
    private const val RATE_OFFSET = 24
    private const val FULL_SCALE = 32_768f
}
