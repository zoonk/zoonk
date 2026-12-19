package com.zoonk.android.feature.newsletter

import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.api.models.NewsletterUpdate

class FakeNewsletterApi(
    var subscribed: Boolean? = false,
) : NewsletterApi {
    override suspend fun subscribed(session: AuthenticatedSession): Boolean? = subscribed

    override suspend fun update(
        session: AuthenticatedSession,
        update: NewsletterUpdate,
    ): Boolean = update.subscribed.also { subscribed = it }
}
