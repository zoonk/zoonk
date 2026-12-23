package com.zoonk.android.feature.activities.play

import android.content.Context
import androidx.core.content.edit

/** Whether a set has listened here yet: until one has, its bridge says what the microphone is for. */
internal class ListenedOnDevice(
    context: Context,
) {
    private val preferences = context.applicationContext.getSharedPreferences(FILE, Context.MODE_PRIVATE)

    val hasListened: Boolean get() = preferences.getBoolean(LISTENED, false)

    fun keepListened() {
        preferences.edit { putBoolean(LISTENED, true) }
    }

    private companion object {
        const val FILE = "listened"
        const val LISTENED = "listened"
    }
}
