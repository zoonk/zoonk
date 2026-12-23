package com.zoonk.android.feature.update

import android.content.SharedPreferences
import androidx.compose.runtime.staticCompositionLocalOf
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
 * opening, so it never covers what someone is doing. Updating ends every window, so one with something open keeps it off all
 * of them.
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
    private val windows = mutableSetOf<() -> Boolean>()
    private val shown = MutableStateFlow(false)
    private val offered = MutableStateFlow(false)

    /** Whether the update screen covers the app. */
    val isShown: StateFlow<Boolean> = shown.asStateFlow()

    /** What the store answered the last time it was asked: a newer build for this device. False until it answers, and offline. */
    val isOffered: StateFlow<Boolean> = offered.asStateFlow()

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

    /**
     * A window is up, for the first time or again; [isAtRest] says whether nothing is open or unsaved in it, until it's
     * [closed]. One that [restoresWork] had something open that isn't back yet.
     */
    fun opened(
        restoresWork: Boolean = false,
        isAtRest: () -> Boolean,
    ) {
        windows += isAtRest
        val allAtRest = !restoresWork && windows.all { it() }
        if (!allAtRest) workOpened()
        if (!isOpening) return
        isOpening = false
        if (!required) return
        if (allAtRest && available) shown.value = true
        scope.launch { askStore() }
    }

    fun closed(isAtRest: () -> Boolean) {
        windows -= isAtRest
    }

    /** Something was opened in a window while the update screen covered the app. */
    fun workOpened() {
        shown.value = false
    }

    /** Asked by an opening that needs the update and by each screen that offers it. */
    suspend fun askStore() {
        val answer = store.isAvailable()
        offered.value = answer == true
        available = answer ?: return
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

/** The app's [AppUpdates], for the screens that offer the update; null in a preview, which offers none. */
val LocalAppUpdates = staticCompositionLocalOf<AppUpdates?> { null }
