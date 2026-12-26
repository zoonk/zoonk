package com.zoonk.android.feature.reminders

import android.content.SharedPreferences
import androidx.core.content.edit
import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.perform
import com.zoonk.api.models.MessageLanguage as MessageLanguageBody

/**
 * Android can switch the language while the app is closed, so it's compared with the last one this learner used here. A
 * device that was always in another language is no switch, and changes nothing.
 */
class MessageLanguage(
    private val api: ApiClients,
    private val cache: AppCache,
    private val preferences: SharedPreferences,
) {
    /** A switch that didn't save is tried again the next time the app opens or comes back. */
    suspend fun follow(
        learner: AuthenticatedSession,
        language: String,
    ) {
        val last = preferences.getString(learner.accountId, null)
        if (last == language) return
        if (last == null) return keep(learner, language)
        val locale = MessageLanguageBody.Locale.entries.firstOrNull { it.value == language } ?: MessageLanguageBody.Locale.EN
        val saved =
            cache.mutate(shows = null) {
                perform { api.clients(learner).account.setCurrentUserMessageLanguage(MessageLanguageBody(locale)) }
            }
        if (saved is MutationResult.Done) keep(learner, language)
    }

    private fun keep(
        learner: AuthenticatedSession,
        language: String,
    ) = preferences.edit { putString(learner.accountId, language) }

    companion object {
        const val FILE = "message-language"
    }
}
