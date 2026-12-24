package com.zoonk.schools.audio

import android.content.Context
import android.speech.tts.TextToSpeech
import java.util.Locale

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
                language = locale
                // One that needs the network would send the words somewhere.
                if (voice?.isNetworkConnectionRequired == true) {
                    voices.orEmpty().firstOrNull { !it.isNetworkConnectionRequired && it.locale.language == locale.language }?.let {
                        voice =
                            it
                    }
                }
                if (voice?.isNetworkConnectionRequired != true) speak(words, TextToSpeech.QUEUE_FLUSH, null, words)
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
