package com.zoonk.schools.audio

import android.content.Context
import android.speech.tts.TextToSpeech
import android.speech.tts.Voice
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext
import java.util.Locale

/** One that isn't on the phone sends the words to somebody's server, and these may name a child. Null where the phone has none. */
fun TextToSpeech.offlineVoice(language: String): Voice? {
    val wanted = Locale.forLanguageTag(language).language
    val here =
        voices.orEmpty().filter {
            it.locale.language == wanted &&
                !it.isNetworkConnectionRequired &&
                TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED !in it.features
        }
    return here.firstOrNull { it == defaultVoice } ?: here.maxByOrNull { it.quality }
}

/** Says a few words with a voice that lives on the device, so nothing about a child leaves it. */
class DeviceVoice(
    private val context: Context,
) {
    private var speech: TextToSpeech? = null
    private var first: (() -> Unit)? = null

    fun say(
        words: String,
        locale: Locale,
    ) {
        val say = {
            speech?.apply {
                offlineVoice(locale.language)?.let {
                    voice = it
                    speak(words, TextToSpeech.QUEUE_FLUSH, null, words)
                }
            }
            Unit
        }
        if (speech != null) {
            if (first == null) say() else first = say
            return
        }
        first = say
        // Started by the first tap that needs it.
        speech =
            TextToSpeech(context) { status ->
                if (status == TextToSpeech.SUCCESS) first?.invoke()
                first = null
            }
    }

    fun close() {
        speech?.shutdown()
        speech = null
        first = null
    }
}

@Composable
fun rememberDeviceVoice(): DeviceVoice {
    val context = LocalContext.current
    val voice = remember { DeviceVoice(context.applicationContext) }
    DisposableEffect(voice) { onDispose { voice.close() } }
    return voice
}
