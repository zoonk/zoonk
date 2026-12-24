package com.zoonk.schools.data

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Resource
import com.zoonk.android.data.SessionKind
import com.zoonk.android.data.SessionSource
import com.zoonk.schools.api.models.AnswerMessageInput
import com.zoonk.schools.api.models.AnswerMessageOutput
import com.zoonk.schools.api.models.SeeMessageOutput
import kotlinx.coroutines.CoroutineScope
import java.util.UUID

/**
 * One message, for whoever holds the link it came with and nobody signed in. What's read by it is in a cache of its own, so
 * nothing of it reaches the screens of whoever has the app, and all of it goes when the message closes.
 */
class LinkedMessage(
    link: String,
    private val api: FamilyMessagesApi,
    scope: CoroutineScope,
) : SessionSource {
    override val current: AuthenticatedSession =
        AuthenticatedSession(
            accountId = "",
            bearerToken = link.takeIf(OURS::matches).orEmpty(),
            localId = "message-link",
            kind = SessionKind.MessageLink,
        )
    private val cache = AppCache(this, scope)

    /** The link is too old, or its messages were stopped: a code opens what it did and the rest. */
    var hasEnded by mutableStateOf(false)
        private set

    val messages = FamilyMessages(UntilItEnds(), cache)
    val message: Resource<SeeMessageOutput> get() = messages.message(THE_LINKS_OWN)

    /** A link never signs anybody out. */
    override suspend fun expire(session: AuthenticatedSession) = Unit

    suspend fun opened() {
        cache.request(shows = null) { api.opened(it, THE_LINKS_OWN) }
    }

    /** False when it didn't get through. The message stays as it was: only what comes next stops. */
    suspend fun stop(
        stops: Boolean,
        key: UUID,
    ): Boolean = cache.mutate { api.stop(it, THE_LINKS_OWN, stops, key) } is MutationResult.Done

    private inner class UntilItEnds : FamilyMessagesApi by api {
        override suspend fun message(
            session: AuthenticatedSession,
            deliveryId: UUID,
        ): SeeMessageOutput = noticing { api.message(session, deliveryId) }

        override suspend fun answer(
            session: AuthenticatedSession,
            answer: AnswerMessageInput,
            key: UUID,
        ): AnswerMessageOutput.Next = noticing { api.answer(session, answer, key) }

        private suspend fun <T> noticing(ask: suspend () -> T): T =
            try {
                ask()
            } catch (e: ApiException) {
                if (e.reason == "linkEnded") hasEnded = true
                throw e
            }
    }

    private companion object {
        /**
         * Any page can open the app with any words after the `#`, and a header with a letter it can't hold ends the app. The server
         * answers an empty link as one nobody signed.
         */
        val OURS = Regex("[A-Za-z0-9_-]{1,120}")

        /** The server takes which message it is from the link, whatever is named. */
        val THE_LINKS_OWN = UUID(0, 0)
    }
}
