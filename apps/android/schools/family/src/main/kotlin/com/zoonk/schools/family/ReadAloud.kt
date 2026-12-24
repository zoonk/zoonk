package com.zoonk.schools.family

import android.content.Context
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.speech.tts.Voice
import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.feature.audio.AudioOutput
import com.zoonk.android.feature.audio.PlaybackEnd
import com.zoonk.android.ui.components.OutlinedIconButton
import com.zoonk.schools.R
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import java.util.Locale
import kotlin.coroutines.resume
import com.zoonk.android.R as ZoonkR

internal enum class ReadAloudState { Idle, Loading, Playing, Failed }

/** The whole recording, as the player names a clip with no end. */
private const val TO_THE_END = Long.MIN_VALUE

/**
 * Reads words aloud in the reader's language. The phone's own voice comes first: it's there at once, costs nothing, says the
 * child's name and sends it nowhere. A recording of ours is for a language the phone doesn't speak.
 */
internal class ReadAloud(
    private val context: Context,
    private val output: AudioOutput,
    private val scope: CoroutineScope,
) {
    var state by mutableStateOf(ReadAloudState.Idle)
        private set
    private var speech: TextToSpeech? = null
    private var job: Job? = null

    fun play(
        language: String,
        lines: List<String>,
        fetchRecording: (suspend () -> ByteArray?)?,
    ) {
        stop()
        state = ReadAloudState.Loading
        job =
            scope.launch {
                val said = lines.filter(String::isNotBlank)
                val engine = openSpeech()
                val voice = engine?.offlineVoice(language)
                val ended =
                    if (engine != null && voice != null) {
                        engine.voice = voice
                        state = ReadAloudState.Playing
                        engine.say(said)
                    } else {
                        val recording = fetchRecording?.invoke()
                        if (recording != null) state = ReadAloudState.Playing
                        recording != null && output.playTake(recording, 0, TO_THE_END) != PlaybackEnd.Failed
                    }
                state = if (ended) ReadAloudState.Idle else ReadAloudState.Failed
            }
    }

    fun stop() {
        job?.cancel()
        job = null
        speech?.stop()
        output.stop()
        state = ReadAloudState.Idle
    }

    fun close() {
        stop()
        speech?.shutdown()
        speech = null
    }

    /** Null on a phone that has no voices at all. */
    private suspend fun openSpeech(): TextToSpeech? {
        speech?.let { return it }
        return suspendCancellableCoroutine { waiting ->
            var made: TextToSpeech? = null
            made =
                TextToSpeech(context.applicationContext) { status ->
                    speech = made.takeIf { status == TextToSpeech.SUCCESS }
                    if (waiting.isActive) waiting.resume(speech)
                }
        }
    }

    /** One that isn't on the phone sends the words to somebody's server, and these name a child. */
    private fun TextToSpeech.offlineVoice(language: String): Voice? {
        val wanted = Locale.forLanguageTag(language).language
        val here =
            voices.orEmpty().filter {
                it.locale.language == wanted &&
                    !it.isNetworkConnectionRequired &&
                    TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED !in it.features
            }
        return here.firstOrNull { it == defaultVoice } ?: here.maxByOrNull { it.quality }
    }

    /** False when the phone gave up halfway. */
    private suspend fun TextToSpeech.say(lines: List<String>): Boolean =
        suspendCancellableCoroutine { waiting ->
            val last = lines.lastIndex.toString()

            fun end(isDone: Boolean) {
                if (waiting.isActive) waiting.resume(isDone)
            }
            setOnUtteranceProgressListener(
                object : UtteranceProgressListener() {
                    override fun onStart(utteranceId: String) = Unit

                    override fun onDone(utteranceId: String) {
                        if (utteranceId == last) end(true)
                    }

                    @Deprecated("Android still calls it below API 21's own")
                    override fun onError(utteranceId: String) = end(false)
                },
            )
            if (lines.isEmpty()) end(true)
            lines.forEachIndexed { index, line -> speak(line, TextToSpeech.QUEUE_ADD, null, index.toString()) }
            waiting.invokeOnCancellation { stop() }
        }
}

/** Hears a message or a report, for someone who reads slowly, or whose eyes are on the road. */
@Composable
internal fun ReadAloudButton(
    output: AudioOutput,
    language: String,
    lines: List<String>,
    modifier: Modifier = Modifier,
    fetchRecording: (suspend () -> ByteArray?)? = null,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val voice = remember(context, output) { ReadAloud(context, output, scope) }
    val fetch by rememberUpdatedState(fetchRecording)
    DisposableEffect(voice) { onDispose(voice::close) }

    val isOn = voice.state == ReadAloudState.Playing || voice.state == ReadAloudState.Loading
    val (icon, label) =
        when (voice.state) {
            ReadAloudState.Failed -> R.drawable.ic_volume_off to R.string.school_family_cannot_read
            ReadAloudState.Idle -> ZoonkR.drawable.ic_volume_up to R.string.school_family_listen
            ReadAloudState.Loading, ReadAloudState.Playing -> ZoonkR.drawable.ic_stop_filled to R.string.school_family_stop
        }
    OutlinedIconButton(
        onClick = { if (isOn) voice.stop() else voice.play(language, lines, fetch) },
        modifier = modifier.size(56.dp),
    ) { ReadAloudIcon(icon, stringResource(label)) }
}

@Composable
private fun ReadAloudIcon(
    @DrawableRes icon: Int,
    label: String,
) = Icon(painterResource(icon), contentDescription = label, Modifier.size(24.dp))
