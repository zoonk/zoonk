package com.zoonk.android.feature.brands

import android.content.SharedPreferences
import androidx.core.content.edit
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.util.UUID

/** The lessons of companies' pages someone finished here. Only this device knows, whoever is signed in. */
class FinishedLessons(
    private val preferences: SharedPreferences,
) {
    private val kept = MutableStateFlow(read())

    val ids: StateFlow<Set<UUID>> = kept.asStateFlow()

    fun keep(id: UUID) {
        if (id in kept.value) return
        kept.value = (kept.value + id).toList().takeLast(MOST).toSet()
        preferences.edit { putString(IDS, kept.value.joinToString(",")) }
    }

    private fun read(): Set<UUID> =
        preferences
            .getString(IDS, null)
            .orEmpty()
            .split(",")
            .filter(String::isNotEmpty)
            .mapTo(LinkedHashSet(), UUID::fromString)

    companion object {
        const val FILE = "finished-page-lessons"
        private const val IDS = "ids"

        /** Far more than anyone finishes, so what a device keeps never grows without end. */
        private const val MOST = 500
    }
}
