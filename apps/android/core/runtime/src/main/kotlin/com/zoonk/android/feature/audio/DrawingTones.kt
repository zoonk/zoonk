package com.zoonk.android.feature.audio

import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import com.zoonk.android.feature.player.drawing.DrawingSound
import kotlin.math.PI
import kotlin.math.exp
import kotlin.math.ln
import kotlin.math.sin

/** The short tones a drawing makes as it moves, made here as every app makes them: a note that starts at once and dies away. */
internal class DrawingTones {
    private val tracks = HashMap<DrawingSound, AudioTrack?>()

    fun play(sound: DrawingSound) {
        val track = tracks.getOrPut(sound) { TONES[sound]?.let(::trackOf) } ?: return
        try {
            track.stop()
            track.reloadStaticData()
            track.play()
        } catch (_: IllegalStateException) {
            // The audio server restarted: the next one opens a new track.
            tracks.remove(sound)?.release()
        }
    }

    private fun trackOf(tone: Tone): AudioTrack? {
        val samples = tone.samples()
        return try {
            AudioTrack
                .Builder()
                .setAudioAttributes(
                    AudioAttributes
                        .Builder()
                        .setUsage(AudioAttributes.USAGE_MEDIA)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build(),
                ).setAudioFormat(
                    AudioFormat
                        .Builder()
                        .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                        .setSampleRate(SAMPLE_RATE)
                        .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                        .build(),
                ).setTransferMode(AudioTrack.MODE_STATIC)
                .setBufferSizeInBytes(samples.size * Short.SIZE_BYTES)
                .build()
                .also { it.write(samples, 0, samples.size) }
        } catch (_: UnsupportedOperationException) {
            null
        } catch (_: IllegalArgumentException) {
            null
        }
    }

    private class Tone(
        val hertz: Double,
        val millis: Int,
    ) {
        fun samples(): ShortArray {
            val length = millis / MILLIS
            return ShortArray((SAMPLE_RATE * length).toInt()) { index ->
                val at = index.toDouble() / SAMPLE_RATE
                val level = if (at < RISE) swept(SILENT, LOUD, at / RISE) else swept(LOUD, SILENT, (at - RISE) / (length - RISE))
                (sin(2 * PI * hertz * at) * level * Short.MAX_VALUE).toInt().toShort()
            }
        }

        private fun swept(
            from: Double,
            to: Double,
            share: Double,
        ) = from * exp(ln(to / from) * share)
    }

    private companion object {
        const val SAMPLE_RATE = 44_100
        const val MILLIS = 1000.0
        const val RISE = 0.006
        const val SILENT = 0.0001
        const val LOUD = 0.14

        val TONES =
            mapOf(
                DrawingSound.CLICK to Tone(1900.0, 30),
                DrawingSound.DING to Tone(1318.0, 420),
                DrawingSound.DONG to Tone(784.0, 480),
                DrawingSound.POP to Tone(620.0, 70),
                DrawingSound.THUD to Tone(130.0, 140),
            )
    }
}
