package com.zoonk.android.feature.newsletter

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.QueuedSaves
import com.zoonk.android.data.Resource
import com.zoonk.android.data.perform
import com.zoonk.api.models.NewsletterUpdate

interface NewsletterApi {
    /** Null for a guest or an account whose email isn't verified: they have no address it could go to. */
    suspend fun subscribed(session: AuthenticatedSession): Boolean?

    suspend fun update(
        session: AuthenticatedSession,
        update: NewsletterUpdate,
    ): Boolean
}

class LiveNewsletterApi(
    private val api: ApiClients,
) : NewsletterApi {
    override suspend fun subscribed(session: AuthenticatedSession): Boolean? =
        try {
            perform { api.clients(session).account.getCurrentUserNewsletter() }.subscribed
        } catch (e: ApiException) {
            if (e.code == ACCOUNT_REQUIRED) null else throw e
        }

    override suspend fun update(
        session: AuthenticatedSession,
        update: NewsletterUpdate,
    ): Boolean = perform { api.clients(session).account.updateCurrentUserNewsletter(update) }.subscribed

    private companion object {
        const val ACCOUNT_REQUIRED = "ACCOUNT_REQUIRED"
    }
}

/** Zoonk's newsletter at the account's verified email address, written in the app's [language]. */
class NewsletterStore(
    private val api: NewsletterApi,
    cache: AppCache,
    private val language: () -> String,
) {
    private val saves = QueuedSaves(cache, DataDomain.Newsletter, fetch = api::subscribed)

    /** Empty when the account has no verified address. */
    val subscribed: Resource<Boolean> = saves.resource

    suspend fun set(subscribed: Boolean): Boolean =
        saves.save({ subscribed }, confirmed = { _, saved -> saved }) { session ->
            val locale = NewsletterUpdate.Locale.entries.firstOrNull { it.value == language() } ?: NewsletterUpdate.Locale.EN
            api.update(session, NewsletterUpdate(locale, subscribed))
        } is MutationResult.Done
}
