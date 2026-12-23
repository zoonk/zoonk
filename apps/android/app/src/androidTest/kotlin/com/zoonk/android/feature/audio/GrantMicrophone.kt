package com.zoonk.android.feature.audio

import android.Manifest
import android.os.ParcelFileDescriptor
import androidx.test.platform.app.InstrumentationRegistry

/** Through the shell, since `UiAutomation.grantRuntimePermission` needs Android 9. */
internal fun grantMicrophone() {
    val instrumentation = InstrumentationRegistry.getInstrumentation()
    val command = "pm grant ${instrumentation.targetContext.packageName} ${Manifest.permission.RECORD_AUDIO}"
    ParcelFileDescriptor.AutoCloseInputStream(instrumentation.uiAutomation.executeShellCommand(command)).bufferedReader().forEachLine {}
}
