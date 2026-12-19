package com.zoonk.android.feature.newsletter

import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.api.models.NewsletterUpdate

/** The newsletter kept in memory: [subscribed] null is an account with no verified address. */
class FakeNewsletterApi(
    var subscribed: Boolean? = false,
) : NewsletterApi {
    override suspend fun subscribed(session: AuthenticatedSession): Boolean? = subscribed

    override suspend fun update(
        session: AuthenticatedSession,
        update: NewsletterUpdate,
    ): Boolean = update.subscribed.also { subscribed = it }
}
