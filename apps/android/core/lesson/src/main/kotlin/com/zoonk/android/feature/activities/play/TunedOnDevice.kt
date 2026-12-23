package com.zoonk.android.feature.activities.play

import android.content.Context
import androidx.core.content.edit
import java.util.concurrent.TimeUnit

/** When this device last tuned each instrument, as main keeps it in the browser. */
internal class TunedOnDevice(
    context: Context,
) {
    private val preferences = context.applicationContext.getSharedPreferences(FILE, Context.MODE_PRIVATE)

    fun needsTuning(instrument: String): Boolean = System.currentTimeMillis() - preferences.getLong(instrument, 0) > TUNED_FOR_MS

    fun keepTuned(instrument: String) {
        preferences.edit { putLong(instrument, System.currentTimeMillis()) }
    }

    private companion object {
        const val FILE = "tuned"

        /** Strings hold through a day's practice, and drift by the next. */
        val TUNED_FOR_MS = TimeUnit.HOURS.toMillis(12)
    }
}
