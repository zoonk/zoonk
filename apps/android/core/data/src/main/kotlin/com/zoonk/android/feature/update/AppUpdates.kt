package com.zoonk.android.feature.update

import android.content.SharedPreferences
import androidx.core.content.edit
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

/** Whether the store has a newer build this device can install; null when it can't say, as offline. */
fun interface StoreUpdates {
    suspend fun isAvailable(): Boolean?
}

/**
 * Whether this build is one the API no longer supports, by its latest answer, and whether the store has a newer one for
 * this device. Both are kept with this build's [version], so they end with an update, and the update screen shows only when
 * both hold.
 *
 * An opening decides once, from what's kept: an answer that lands while the app is open shows nothing before the next
 * opening, so it never covers what someone is doing.
 */
class AppUpdates(
    private val preferences: SharedPreferences,
    private val version: String,
    private val store: StoreUpdates,
    private val scope: CoroutineScope,
) {
    @Volatile
    private var required = isKept(REQUIRED_FOR)

    @Volatile
    private var available = isKept(AVAILABLE_FOR)

    private var isOpening = true
    private val shown = MutableStateFlow(false)

    /** Whether the update screen covers the app. */
    val isShown: StateFlow<Boolean> = shown.asStateFlow()

    /** Each answer of the API says it again; one that doesn't ends it. OkHttp calls this on its own threads. */
    fun answered(isRequired: Boolean) {
        if (isRequired == required) return
        required = isRequired
        scope.launch {
            keep(REQUIRED_FOR, required)
            if (required) askStore() else shown.value = false
        }
    }

    /** The app left the screen, so the next [opened] is an opening again; a rotation or a fold isn't one. */
    fun left() {
        isOpening = true
    }

    /** The window is up, for the first time or again: [isAtRest] when nothing is open or unsaved in it. */
    fun opened(isAtRest: Boolean) {
        if (!isOpening) return
        isOpening = false
        if (!required) return
        if (isAtRest && available) shown.value = true
        scope.launch { askStore() }
    }

    private suspend fun askStore() {
        available = store.isAvailable() ?: return
        keep(AVAILABLE_FOR, available)
        if (!available) shown.value = false
    }

    private fun isKept(key: String) = preferences.getString(key, null) == version

    private fun keep(
        key: String,
        holds: Boolean,
    ) = preferences.edit { if (holds) putString(key, version) else remove(key) }

    companion object {
        const val FILE = "update"
        const val REQUIRED_FOR = "requiredFor"
        const val AVAILABLE_FOR = "availableFor"
    }
}
