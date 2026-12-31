package com.zoonk.android.feature.speaking

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.appendNext
import com.zoonk.android.data.perform
import com.zoonk.api.models.CallHistory
import com.zoonk.api.models.SpeakingPaper
import com.zoonk.api.models.UnitCalls
import java.util.UUID

interface SpeakingApi {
    suspend fun units(
        session: AuthenticatedSession?,
        goalId: UUID,
    ): UnitCalls

    suspend fun history(
        session: AuthenticatedSession?,
        goalId: UUID,
        cursor: UUID?,
    ): CallHistory

    /** Null for a goal with no speaking paper. */
    suspend fun paper(
        session: AuthenticatedSession?,
        goalId: UUID,
    ): SpeakingPaper?
}

class LiveSpeakingApi(
    private val api: ApiClients,
) : SpeakingApi {
    override suspend fun units(
        session: AuthenticatedSession?,
        goalId: UUID,
    ) = perform { api.clients(session).language.listUnitCalls(goalId) }

    override suspend fun history(
        session: AuthenticatedSession?,
        goalId: UUID,
        cursor: UUID?,
    ) = perform { api.clients(session).language.listCalls(goalId, cursor) }

    override suspend fun paper(
        session: AuthenticatedSession?,
        goalId: UUID,
    ): SpeakingPaper? =
        try {
            perform { api.clients(session).language.getSpeakingPaper(goalId) }
        } catch (e: ApiException) {
            if (e.error == ApiError.NotFound) null else throw e
        }
}

/** Each task's last try changes with every call saved, so the paper reads progress. */
class SpeakingStore(
    private val api: SpeakingApi,
    cache: AppCache,
) {
    val papers =
        cache.keyed<UUID, SpeakingPaper>(
            Audience.SignedIn,
            setOf(DataDomain.UserProgress, DataDomain.UserSubscription),
        ) { session, goalId ->
            api.paper(session, goalId)
        }

    val units =
        cache.keyed<UUID, UnitCalls>(
            Audience.SignedIn,
            setOf(DataDomain.UserProgress, DataDomain.UserSubscription, DataDomain.Allowance),
            maxAge = kotlin.time.Duration.ZERO,
        ) { session, goalId -> api.units(session, goalId) }

    val history =
        cache.keyed<UUID, CallHistory>(
            Audience.SignedIn,
            setOf(DataDomain.UserProgress),
            isEmpty = { it.items.isEmpty() },
        ) { session, goalId -> api.history(session, goalId, null) }

    /** Appends the earlier calls, as [appendNext] does. */
    suspend fun more(goalId: UUID): Boolean =
        history[goalId].appendNext(
            cursor = { it.nextCursor?.toString() },
            read = { session, cursor -> api.history(session, goalId, UUID.fromString(cursor)) },
            append = { shown, next -> next.copy(items = (shown.items + next.items).distinctBy { it.conversationId }) },
        )
}
