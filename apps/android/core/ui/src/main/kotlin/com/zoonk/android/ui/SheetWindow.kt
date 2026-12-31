package com.zoonk.android.ui

import android.app.Activity
import androidx.activity.compose.LocalActivity
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.filterNotNull
import kotlinx.coroutines.flow.first

/**
 * The window a system's sheet opens on (Google Play's, Credential Manager's), held by the view model that asks for it:
 * a width change, a fold or a rotation replaces the one shown before.
 */
class SheetWindow {
    private val host = MutableStateFlow<Activity?>(null)

    suspend fun shown(): Activity = host.filterNotNull().first()

    internal fun show(activity: Activity) {
        host.value = activity
    }

    internal fun hide(activity: Activity) {
        host.compareAndSet(activity, null)
    }
}

/** Sheets asked for through [window] open on this screen's window for as long as it shows. */
@Composable
fun HostSheets(window: SheetWindow) {
    val activity = LocalActivity.current ?: return
    DisposableEffect(window, activity) {
        window.show(activity)
        onDispose { window.hide(activity) }
    }
}
