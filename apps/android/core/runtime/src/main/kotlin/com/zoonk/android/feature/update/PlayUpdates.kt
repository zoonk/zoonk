package com.zoonk.android.feature.update

import android.content.Context
import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.install.model.UpdateAvailability
import kotlinx.coroutines.tasks.await
import kotlin.coroutines.cancellation.CancellationException

/**
 * Google Play's answer for this device and account, which already counts its Android version, its country and a rollout it
 * isn't in yet. A build Play didn't install, or a phone without Play, gets no answer.
 */
class PlayUpdates(
    context: Context,
) : StoreUpdates {
    private val manager by lazy { AppUpdateManagerFactory.create(context) }

    override suspend fun isAvailable(): Boolean? =
        try {
            manager.appUpdateInfo.await().updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            null
        }
}
