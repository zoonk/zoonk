package com.zoonk.schools.student.reading

import androidx.compose.ui.unit.coerceIn
import java.nio.ByteBuffer
import java.nio.ByteOrder

private const val HEADER_BYTES = 44
private const val SAMPLE_BYTES = 2

/** Samples from -1 to 1 as the one file the schools' side hears: WAV, one channel, 16 bits (the web's `writePiece`). */
internal fun writePiece(samples: FloatArray): ByteArray {
    val bytes = samples.size * SAMPLE_BYTES
    val file = ByteBuffer.allocate(HEADER_BYTES + bytes).order(ByteOrder.LITTLE_ENDIAN)
    file.put("RIFF".toByteArray()).putInt(HEADER_BYTES - 8 + bytes).put("WAVE".toByteArray())
    file
        .put("fmt ".toByteArray())
        .putInt(16)
        .putShort(1)
        .putShort(1)
    file
        .putInt(VOICE_RATE)
        .putInt(VOICE_RATE * SAMPLE_BYTES)
        .putShort(SAMPLE_BYTES.toShort())
        .putShort(16)
    file.put("data".toByteArray()).putInt(bytes)
    samples.forEach { file.putShort((it.coerceIn(-1f, 1f) * Short.MAX_VALUE).toInt().toShort()) }
    return file.array()
}
