package com.zoonk.schools.enter

import android.content.Context
import android.speech.tts.TextToSpeech
import java.util.Locale

/** Says a picture's name with the device's own voice, so nothing about a child leaves it. */
internal class PictureVoice(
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
                speak(words, TextToSpeech.QUEUE_FLUSH, null, words)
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
