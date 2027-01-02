package com.zoonk.android.feature.audio

import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.SessionSource
import com.zoonk.android.ui.components.Limit
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import java.io.File
import kotlin.coroutines.cancellation.CancellationException

/**
 * A native [recording] plays first; `personal` text is the learner's own words, voiced in a clip of
 * theirs. Without [text] only the recording plays, so it can start without the learner's tap.
 * [romanization] is how the text reads when the screen shows it: one spelling can be said more than one way.
 */
data class SpokenText(
    val text: String?,
    val recording: String? = null,
    val personal: Boolean = false,
    val romanization: String? = null,
)

sealed interface SpeechState {
    data object Idle : SpeechState

    data object Loading : SpeechState

    data object Playing : SpeechState

    data class Failed(
        val limit: Limit?,
    ) : SpeechState
}

/** [segment] is the one playing or about to. */
data class SpeechPlayback(
    val owner: Any,
    val state: SpeechState,
    val segment: Int,
)

/** A clip still [checking] may be replaced by a new voicing. */
data class SpeechClip(
    val url: String,
    val checking: Boolean,
)

fun interface SpeechClips {
    /** Throws [ApiException]. */
    suspend fun clip(
        session: AuthenticatedSession,
        language: String,
        text: SpokenText,
    ): SpeechClip
}

interface AudioOutput {
    /** How far the sound playing has got. */
    val positionMs: Long get() = 0

    suspend fun play(
        file: File,
        rate: Float,
        fromMs: Long,
        onStart: () -> Unit,
    ): PlaybackEnd

    suspend fun playTake(
        bytes: ByteArray,
        startMs: Long,
        endMs: Long,
    ): PlaybackEnd = PlaybackEnd.Failed

    fun seekTo(ms: Long) = Unit

    fun stop()
}

enum class PlaybackEnd { Ended, Failed, Stopped }

/**
 * One sound at a time for the whole app: speaking for one owner stops whatever played before.
 * Text is voiced only from the learner's tap, once per session however often it plays. Call it on
 * the main thread.
 */
class SpeechPlayer(
    private val clips: SpeechClips,
    private val files: VoiceFiles,
    private val output: AudioOutput,
    private val sessions: SessionSource,
    private val scope: CoroutineScope,
) {
    private val current = MutableStateFlow<SpeechPlayback?>(null)
    val playback: StateFlow<SpeechPlayback?> = current.asStateFlow()

    private var job: Job? = null
    private val clipUrls = mutableMapOf<ClipKey, Deferred<SpeechClip>>()
    private var clipsSession: AuthenticatedSession? = null

    /** Another owner's sound reads as idle. */
    fun state(owner: Any): SpeechState = current.value?.takeIf { it.owner == owner }?.state ?: SpeechState.Idle

    /** Null while [owner]'s sound isn't playing. */
    fun positionMs(owner: Any): Long? = output.positionMs.takeIf { state(owner) == SpeechState.Playing }

    /** Another owner's sound stays where it is. */
    fun seekTo(
        owner: Any,
        ms: Long,
    ) {
        if (state(owner) == SpeechState.Playing) output.seekTo(ms)
    }

    /** The first of [segments] starts [fromMs] in. */
    fun speak(
        owner: Any,
        language: String,
        segments: List<SpokenText>,
        rate: Float = 1f,
        fromMs: Long = 0,
        onDone: () -> Unit = {},
    ) {
        stopCurrent()
        if (segments.isEmpty()) return
        val session = sessions.current
        current.value = SpeechPlayback(owner, SpeechState.Loading, 0)
        job =
            scope.launch {
                val end = read(Reading(owner, language, rate, fromMs, session), segments)
                current.value = end?.let { SpeechPlayback(owner, it, current.value?.segment ?: 0) }
                if (end == null) onDone()
            }
    }

    /** [after] is the same line said well, which plays first as segment 0; one that won't play is passed over. */
    fun playTake(
        owner: Any,
        recording: VoiceRecording,
        startMs: Long,
        endMs: Long,
        after: String? = null,
        onDone: (Boolean) -> Unit,
    ) {
        stopCurrent()
        val session = sessions.current
        current.value = SpeechPlayback(owner, if (after == null) SpeechState.Playing else SpeechState.Loading, 0)
        job =
            scope.launch {
                if (after != null) {
                    val line = Reading(owner, language = "", rate = 1f, fromMs = 0, session)
                    if (read(line, listOf(SpokenText(null, recording = after))) == SpeechState.Idle) {
                        current.value = null
                        return@launch
                    }
                    current.value = SpeechPlayback(owner, SpeechState.Playing, 1)
                }
                val end = output.playTake(recording.audio, startMs, endMs)
                current.value = null
                if (end != PlaybackEnd.Stopped) onDone(end == PlaybackEnd.Ended)
            }
    }

    /** Brings recordings here before they're heard, so losing the signal never makes them silent. One that won't come is asked for again when it's played. */
    fun keep(recordings: List<String>) {
        scope.launch {
            recordings.distinct().forEach { recording ->
                try {
                    files.file(recording, session = null)
                } catch (e: CancellationException) {
                    throw e
                } catch (_: Exception) {
                    // Played, it's asked for again.
                }
            }
        }
    }

    /** Another owner's sound keeps playing. */
    fun stop(owner: Any) {
        if (current.value?.owner != owner) return
        stopCurrent()
        current.value = null
    }

    /** Everything one tap's sound is read with, including the session it was asked from. */
    private class Reading(
        val owner: Any,
        val language: String,
        val rate: Float,
        val fromMs: Long,
        val session: AuthenticatedSession?,
    )

    /** Null when every segment played; otherwise how it ended. */
    private suspend fun read(
        reading: Reading,
        segments: List<SpokenText>,
    ): SpeechState? {
        var index = 0
        var segment = segments.first()
        var loading = load(reading, segment)
        while (true) {
            current.value = SpeechPlayback(reading.owner, SpeechState.Loading, index)
            val file =
                try {
                    loading.await()
                } catch (e: CancellationException) {
                    throw e
                } catch (e: Exception) {
                    return SpeechState.Failed((e as? ApiException)?.let { Limit.of(it) })
                }
            // Another learner signed in while it loaded.
            if (sessions.current != reading.session) return SpeechState.Idle
            val following = segments.getOrNull(index + 1)
            val next = following?.let { load(reading, it) }
            val fromMs = if (index == 0) reading.fromMs else 0
            val end = output.play(file, reading.rate, fromMs) { current.value = SpeechPlayback(reading.owner, SpeechState.Playing, index) }
            when (end) {
                PlaybackEnd.Stopped -> {
                    return SpeechState.Idle
                }

                PlaybackEnd.Failed -> {
                    if (segment.recording == null || segment.text == null) return SpeechState.Failed(null)
                    segment = segment.copy(recording = null)
                    loading = load(reading, segment)
                }

                PlaybackEnd.Ended -> {
                    if (following == null || next == null) return null
                    index += 1
                    segment = following
                    loading = next
                }
            }
        }
    }

    /** A recording that won't download falls back to the text read aloud. */
    private fun load(
        reading: Reading,
        segment: SpokenText,
    ): Deferred<File> =
        scope.async {
            segment.recording?.let { recording ->
                try {
                    return@async files.file(recording, session = null)
                } catch (e: CancellationException) {
                    throw e
                } catch (_: Exception) {
                    // Read the text instead.
                }
            }
            if (segment.text == null) throw ApiException(ApiError.Unavailable)
            val session = reading.session ?: throw ApiException(ApiError.Unauthorized)
            val url = clipUrl(session, ClipKey(reading.language, segment.copy(recording = null))).await().url
            try {
                files.file(url, session)
            } catch (e: ApiException) {
                if (e.error == ApiError.Unauthorized) sessions.expire(session)
                throw e
            }
        }

    /**
     * A failure isn't kept, so trying again asks again, and neither is a clip still being checked, so a
     * replay gets the one that replaced it. Another session never reuses this one's clips.
     */
    private fun clipUrl(
        session: AuthenticatedSession,
        key: ClipKey,
    ): Deferred<SpeechClip> {
        if (clipsSession != session) {
            clipUrls.clear()
            clipsSession = session
        }
        clipUrls[key]?.let { return it }
        // Started once it's cached, so a clip that comes back at once can't be dropped before that.
        val request =
            scope.async(start = CoroutineStart.LAZY) {
                try {
                    clips.clip(session, key.language, key.text).also { clip ->
                        if (clip.checking && clipsSession == session) clipUrls.remove(key)
                    }
                } catch (e: Exception) {
                    if (clipsSession == session) clipUrls.remove(key)
                    if ((e as? ApiException)?.error == ApiError.Unauthorized) sessions.expire(session)
                    throw e
                }
            }
        clipUrls[key] = request
        request.start()
        return request
    }

    private fun stopCurrent() {
        job?.cancel()
        job = null
        output.stop()
    }

    private data class ClipKey(
        val language: String,
        val text: SpokenText,
    )

    companion object {
        /** Slow enough to hear each sound, close enough to real speech to still sound like the word. */
        const val SLOW_RATE = 0.7f
    }
}
