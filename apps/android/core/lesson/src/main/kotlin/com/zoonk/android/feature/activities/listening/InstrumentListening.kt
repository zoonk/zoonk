package com.zoonk.android.feature.activities.listening

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.media.AudioDeviceInfo
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.AudioRecordingConfiguration
import android.media.AudioTimestamp
import android.media.MediaRecorder
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.Process
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.zoonk.android.feature.activities.music.MusicAudio
import com.zoonk.android.feature.activities.music.MusicClock

/** What the microphone heard in the newest 21 ms or so. */
class Heard(
    /** Only answers to the target set now: one judged for an earlier target never arrives. */
    val events: List<ListenerEvent>,
    val reading: ListenerReading,
    /** When the microphone's second 0 sounded, on [MusicClock], to place an event beside the app's own sounds. */
    val openedAt: Double,
)

/**
 * The microphone, raw, with a [Listener] judging it on a thread of its own. Nothing it hears is kept or leaves the device.
 *
 * Android gives audio focus to one request at a time, so it shares the screen's [music] focus rather than taking it from
 * the app's own sounds. Losing that focus or the microphone (a call, another app recording) ends it with [onEnded].
 * Call [pause] before [music] makes a sound and [resume] once it has been heard. Call it on the main thread.
 */
class InstrumentListening(
    context: Context,
    private val music: MusicAudio,
) {
    enum class Status { Closed, Opening, Listening, Unavailable }

    var status by mutableStateOf(Status.Closed)
        private set

    var onHeard: ((Heard) -> Unit)? = null

    var onEnded: (() -> Unit)? = null

    private val context = context.applicationContext
    private val audioManager = this.context.getSystemService(AudioManager::class.java)
    private val mainHandler = Handler(Looper.getMainLooper())
    private var capture: Capture? = null
    private var musicInterruption: (() -> Unit)? = null

    @Volatile private var asked = Asked(target = null, isPaused = false)

    val hasPermission: Boolean
        get() = ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED

    fun open() {
        if (capture != null) return

        if (!hasPermission || music.soonestHeardTime() == null) {
            status = Status.Unavailable
            return
        }

        status = Status.Opening
        musicInterruption = music.onInterruption
        music.onInterruption = ::musicInterrupted
        capture = Capture().also { it.start() }
    }

    fun close() {
        status = Status.Closed
        val open = capture ?: return
        open.isClosed = true
        capture = null
        music.onInterruption = musicInterruption
        musicInterruption = null
    }

    fun setTarget(target: ListenTarget?) {
        asked = Asked(target, asked.isPaused)
    }

    fun pause() {
        asked = Asked(asked.target, isPaused = true)
    }

    fun resume() {
        asked = Asked(asked.target, isPaused = false)
    }

    internal fun end() {
        if (capture == null) return
        val opened = status == Status.Listening
        close()
        if (opened) onEnded?.invoke() else status = Status.Unavailable
    }

    private fun musicInterrupted() {
        musicInterruption?.invoke()
        end()
    }

    private class Asked(
        val target: ListenTarget?,
        val isPaused: Boolean,
    )

    /** The thread that owns the microphone: it opens it, judges what it reads and lets it go. */
    private inner class Capture : Thread("InstrumentListening") {
        @Volatile var isClosed = false

        override fun run() {
            Process.setThreadPriority(Process.THREAD_PRIORITY_AUDIO)

            val record = SAMPLE_RATES.firstNotNullOfOrNull(::openRecord)

            try {
                if (record != null) listen(record)
            } catch (_: IllegalStateException) {
                // The microphone stopped working (the audio server restarted).
            } finally {
                record?.release()
                toMain { end() }
            }
        }

        private fun listen(record: AudioRecord) {
            val listener = Listener(record.sampleRate)
            val samples = FloatArray(CHUNK)
            var applied: Asked? = null
            var openedAt: Double? = null
            record.startRecording()

            while (!isClosed) {
                val read = record.read(samples, 0, CHUNK, AudioRecord.READ_BLOCKING)
                if (read <= 0) return

                val current = asked

                if (current !== applied) {
                    listener.setTarget(current.target)
                    if (current.isPaused) listener.pause() else listener.resume()
                    applied = current
                }

                val opened = openedAt ?: record.openedAt(read).also { openedAt = it }
                val events = listener.push(if (read == CHUNK) samples else samples.copyOf(read))
                val reading = listener.reading

                toMain {
                    status = Status.Listening
                    onHeard?.invoke(Heard(if (current === asked) events else emptyList(), reading, opened))
                }
            }
        }

        private fun toMain(action: () -> Unit) {
            mainHandler.post { if (!isClosed) action() }
        }

        // `open` checks the permission first.
        @SuppressLint("MissingPermission")
        private fun openRecord(sampleRate: Int): AudioRecord? {
            val smallest = AudioRecord.getMinBufferSize(sampleRate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_FLOAT)

            val record =
                try {
                    AudioRecord
                        .Builder()
                        .setAudioSource(rawSource())
                        .setAudioFormat(
                            AudioFormat
                                .Builder()
                                .setEncoding(AudioFormat.ENCODING_PCM_FLOAT)
                                .setSampleRate(sampleRate)
                                .setChannelMask(AudioFormat.CHANNEL_IN_MONO)
                                .build(),
                        ).setBufferSizeInBytes(maxOf(smallest, BUFFER_SECONDS * sampleRate * Float.SIZE_BYTES))
                        .build()
                } catch (_: UnsupportedOperationException) {
                    return null
                } catch (_: IllegalArgumentException) {
                    return null
                }

            if (record.state != AudioRecord.STATE_INITIALIZED) {
                record.release()
                return null
            }

            // A headset's microphone is far from the instrument and, over Bluetooth, cut to a phone call's quality.
            audioManager
                .getDevices(AudioManager.GET_DEVICES_INPUTS)
                .firstOrNull { it.type == AudioDeviceInfo.TYPE_BUILTIN_MIC }
                ?.let(record::setPreferredDevice)

            // Without audio focus changing hands, Android can still hand a silenced microphone to a call or another app.
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                record.registerAudioRecordingCallback(
                    { it.run() },
                    object : AudioManager.AudioRecordingCallback() {
                        override fun onRecordingConfigChanged(configs: List<AudioRecordingConfiguration>) {
                            if (configs.any { it.isClientSilenced }) toMain { end() }
                        }
                    },
                )
            }

            return record
        }

        /** Voice processing removes held notes as if they were noise. */
        private fun rawSource(): Int =
            if (audioManager.getProperty(AudioManager.PROPERTY_SUPPORT_AUDIO_SOURCE_UNPROCESSED).toBoolean()) {
                MediaRecorder.AudioSource.UNPROCESSED
            } else {
                MediaRecorder.AudioSource.VOICE_RECOGNITION
            }
    }

    private companion object {
        const val CHUNK = 1024

        /** Holds what a slow phone hasn't judged yet, so nothing played is dropped. */
        const val BUFFER_SECONDS = 2
        const val NANOS = 1e9

        val SAMPLE_RATES = listOf(48_000, 44_100)

        fun AudioRecord.openedAt(framesRead: Int): Double {
            val stamp = AudioTimestamp()

            return if (getTimestamp(stamp, AudioTimestamp.TIMEBASE_MONOTONIC) == AudioRecord.SUCCESS) {
                stamp.nanoTime / NANOS - stamp.framePosition.toDouble() / sampleRate
            } else {
                MusicClock.now() - framesRead.toDouble() / sampleRate
            }
        }
    }
}

/** The screen's microphone, closed until [InstrumentListening.open]. It ends when the app is hidden and closes with the screen. */
@Composable
fun rememberInstrumentListening(music: MusicAudio): InstrumentListening {
    val context = LocalContext.current
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    val listening = remember(context, music) { InstrumentListening(context, music) }

    DisposableEffect(listening, lifecycle) {
        val observer = LifecycleEventObserver { _, event -> if (event == Lifecycle.Event.ON_STOP) listening.end() }
        lifecycle.addObserver(observer)

        onDispose {
            lifecycle.removeObserver(observer)
            listening.onHeard = null
            listening.onEnded = null
            listening.close()
        }
    }

    return listening
}
