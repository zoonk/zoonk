package com.zoonk.schools.student.reading

import android.annotation.SuppressLint
import android.content.Context
import android.media.AudioFocusRequest
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.MediaRecorder
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.isActive
import kotlinx.coroutines.withContext
import java.io.IOException
import kotlin.math.log10

private const val PCM_FULL = 32_768f
private const val QUIET_DB = -45f

/** The microphone for somebody reading aloud. What it hears is only ever in memory, and each piece leaves once. */
internal interface Microphone {
    /** How loud it is now, from 0 to 1. */
    val level: Float

    /** Hears until it's cancelled or [stop] is called, then gives the last piece. Throws [IOException] when it can't be had. */
    suspend fun listen(onPiece: (FloatArray) -> Unit)

    fun stop()
}

internal class PhoneMicrophone(
    context: Context,
) : Microphone {
    private val audio = context.getSystemService(AudioManager::class.java)

    @Volatile
    private var isStopped = false

    @Volatile
    override var level = 0f
        private set

    override fun stop() {
        isStopped = true
    }

    @SuppressLint("MissingPermission") // The screen asks for it first, and a phone that refuses throws below.
    override suspend fun listen(onPiece: (FloatArray) -> Unit) =
        withContext(Dispatchers.IO) {
            isStopped = false
            val focus = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_EXCLUSIVE).build()
            audio.requestAudioFocus(focus)
            val window = VOICE_RATE / 20
            val room =
                maxOf(
                    AudioRecord.getMinBufferSize(VOICE_RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT),
                    window * 8,
                )
            val record =
                try {
                    AudioRecord(
                        MediaRecorder.AudioSource.VOICE_RECOGNITION,
                        VOICE_RATE,
                        AudioFormat.CHANNEL_IN_MONO,
                        AudioFormat.ENCODING_PCM_16BIT,
                        room,
                    )
                } catch (e: SecurityException) {
                    throw IOException(e)
                }
            try {
                if (record.state != AudioRecord.STATE_INITIALIZED) throw IOException("No microphone")
                record.startRecording()
                val cutter = VoiceCutter(onPiece)
                val samples = ShortArray(window)
                while (isActive && !isStopped) {
                    val count = record.read(samples, 0, window)
                    if (count < 0) throw IOException("The microphone stopped: $count")
                    cutter.add(FloatArray(count) { samples[it] / PCM_FULL })
                    level = loudness(cutter.level)
                }
                if (isStopped) cutter.end()
            } finally {
                level = 0f
                record.release()
                audio.abandonAudioFocusRequest(focus)
            }
        }
}

private fun loudness(level: Float): Float = if (level <= 0f) 0f else ((20 * log10(level) - QUIET_DB) / -QUIET_DB).coerceIn(0f, 1f)
