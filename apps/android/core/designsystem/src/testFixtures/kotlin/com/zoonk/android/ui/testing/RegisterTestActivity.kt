package com.zoonk.android.ui.testing

import android.app.Activity
import android.content.pm.ActivityInfo
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf

/** Lets Robolectric start [T], which no manifest declares. */
inline fun <reified T : Activity> registerTestActivity(configure: ActivityInfo.() -> Unit = {}) {
    val application = RuntimeEnvironment.getApplication()
    val info =
        ActivityInfo().apply {
            name = T::class.java.name
            packageName = application.packageName
            configure()
        }
    shadowOf(application.packageManager).addOrUpdateActivity(info)
}
