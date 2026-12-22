package com.zoonk.android.feature.activities.play

import android.content.Context
import androidx.core.content.edit
import com.zoonk.api.models.InstrumentId
import java.util.concurrent.TimeUnit

/** When this device last tuned each instrument, as main keeps it in the browser. */
internal class TunedOnDevice(
    context: Context,
) {
    private val preferences = context.applicationContext.getSharedPreferences(FILE, Context.MODE_PRIVATE)

    fun needsTuning(instrument: InstrumentId): Boolean =
        System.currentTimeMillis() - preferences.getLong(instrument.value, 0) > TUNED_FOR_MS

    fun keepTuned(instrument: InstrumentId) {
        preferences.edit { putLong(instrument.value, System.currentTimeMillis()) }
    }

    private companion object {
        const val FILE = "tuned"

        /** Strings hold through a day's practice, and drift by the next. */
        val TUNED_FOR_MS = TimeUnit.HOURS.toMillis(12)
    }
}
