package com.zoonk.android.feature.speaking

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.perform
import com.zoonk.android.data.value
import com.zoonk.api.models.CallHistory
import com.zoonk.api.models.SpeakingPaper
import com.zoonk.api.models.UnitCalls
import java.util.UUID

/** A goal's speaking paper, or none: a goal that isn't a language's practices on its exam page. */
sealed interface SpeakingRead {
    data class Paper(
        val paper: SpeakingPaper,
    ) : SpeakingRead

    data object NotLanguage : SpeakingRead
}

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

    suspend fun paper(
        session: AuthenticatedSession?,
        goalId: UUID,
    ): SpeakingRead?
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
    ): SpeakingRead? =
        try {
            SpeakingRead.Paper(perform { api.clients(session).language.getSpeakingPaper(goalId) })
        } catch (e: ApiException) {
            if (e.status == UNPROCESSABLE) SpeakingRead.NotLanguage else throw e
        }

    private companion object {
        const val UNPROCESSABLE = 422
    }
}

/** Each task's last try changes with every call saved, so the paper reads progress. */
class SpeakingStore(
    private val api: SpeakingApi,
    private val cache: AppCache,
) {
    private val papers =
        cache.keyed<UUID, SpeakingRead>(Audience.SignedIn, setOf(DataDomain.UserProgress, DataDomain.UserSubscription)) { session, goalId ->
            api.paper(session, goalId)
        }

    fun paper(goalId: UUID) = papers[goalId]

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
        ) { session, goalId -> api.history(session, goalId, null) }

    suspend fun more(goalId: UUID): Boolean {
        val resource = history[goalId]
        val revision = resource.revision
        val cursor =
            resource.state.value.value
                ?.nextCursor ?: return true
        val response = cache.request(shows = null) { api.history(it, goalId, cursor) }
        if (resource.revision != revision) return true
        if (response is MutationResult.Done) {
            resource.update { current ->
                response.value.copy(items = (current.items + response.value.items).distinctBy { it.conversationId })
            }
        }
        return response !is MutationResult.Failed
    }
}
