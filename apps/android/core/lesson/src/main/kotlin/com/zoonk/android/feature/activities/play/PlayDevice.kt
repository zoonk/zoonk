package com.zoonk.android.feature.activities.play

import android.content.Context
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.core.content.edit
import com.zoonk.api.models.InstrumentId
import java.util.concurrent.TimeUnit

/** What playing an instrument keeps on this device, as main keeps it in the browser. */
internal class PlayDevice(
    context: Context,
) {
    private val preferences = context.applicationContext.getSharedPreferences(FILE, Context.MODE_PRIVATE)

    /** The neck is drawn for a learner who holds it in the right hand. */
    var isLeftHanded by mutableStateOf(preferences.getBoolean(LEFT_HANDED, false))
        private set

    fun keepLeftHanded(next: Boolean) {
        preferences.edit { putBoolean(LEFT_HANDED, next) }
        isLeftHanded = next
    }

    fun needsTuning(instrument: InstrumentId): Boolean =
        System.currentTimeMillis() - preferences.getLong(TUNED + instrument.value, 0) > TUNED_FOR_MS

    fun keepTuned(instrument: InstrumentId) {
        preferences.edit { putLong(TUNED + instrument.value, System.currentTimeMillis()) }
    }

    private companion object {
        const val FILE = "play"
        const val LEFT_HANDED = "left_handed"
        const val TUNED = "tuned_"

        /** Strings hold through a day's practice, and drift by the next. */
        val TUNED_FOR_MS = TimeUnit.HOURS.toMillis(12)
    }
}

@Composable
internal fun rememberPlayDevice(): PlayDevice {
    val context = LocalContext.current
    return remember(context) { PlayDevice(context) }
}
