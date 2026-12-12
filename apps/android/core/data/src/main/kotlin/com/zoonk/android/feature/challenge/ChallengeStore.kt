package com.zoonk.android.feature.challenge

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.ShownFailure
import com.zoonk.android.data.perform
import com.zoonk.api.models.Challenge
import com.zoonk.api.models.ChallengeGeneration
import com.zoonk.api.models.ChallengeStart
import com.zoonk.api.models.StudyBlockStart
import java.util.UUID

interface ChallengeApi {
    suspend fun challenge(
        session: AuthenticatedSession,
        planItemId: UUID,
        timeZone: String,
    ): Challenge

    suspend fun start(
        session: AuthenticatedSession,
        planItemId: UUID,
        input: StudyBlockStart,
    ): ChallengeStart

    suspend fun writeQuestions(
        session: AuthenticatedSession,
        planItemId: UUID,
    ): ChallengeGeneration
}

class LiveChallengeApi(
    private val api: ApiClients,
) : ChallengeApi {
    override suspend fun challenge(
        session: AuthenticatedSession,
        planItemId: UUID,
        timeZone: String,
    ) = perform { api.clients(session).studySessions.getChallenge(planItemId, timeZone) }

    override suspend fun start(
        session: AuthenticatedSession,
        planItemId: UUID,
        input: StudyBlockStart,
    ) = perform { api.streamingClients(session).studySessions.startChallenge(planItemId, input) }

    override suspend fun writeQuestions(
        session: AuthenticatedSession,
        planItemId: UUID,
    ) = perform { api.clients(session).studySessions.createChallengeGeneration(planItemId) }
}

/** A plan's challenges before they're played: the intro and its start. */
class ChallengeStore(
    private val api: ChallengeApi,
    private val cache: AppCache,
    private val timeZone: () -> String,
) {
    val challenges =
        cache.keyed<UUID, Challenge>(Audience.SignedIn, setOf(DataDomain.Goals, DataDomain.UserSession)) { session, planItemId ->
            session?.let { api.challenge(it, planItemId, timeZone()) }
        }

    suspend fun start(
        planItemId: UUID,
        afterWriting: Boolean,
    ): MutationResult<ChallengeStart> =
        cache.request(invalidating = OPENED, explained = { it.isChallengeRefusal(afterWriting) }) { session ->
            api.start(session, planItemId, StudyBlockStart(afterWriting, timeZone()))
        }

    suspend fun writeQuestions(planItemId: UUID): MutationResult<ChallengeGeneration> =
        cache.request(
            invalidating = emptySet(),
            shows = ShownFailure.PreparationNotStarted,
        ) { session -> api.writeQuestions(session, planItemId) }

    private companion object {
        val OPENED = setOf(DataDomain.Goals, DataDomain.UserSession)
    }
}

/** A challenge whose lessons remain. */
const val CHALLENGE_LESSONS_REMAIN = "CONFLICT"

/** A kept intro can say Start after another device already finished this block. */
const val CHALLENGE_FINISHED = "BLOCK_FINISHED"

/** Its questions aren't written yet: a start before writing writes them. */
const val CHALLENGE_QUESTIONS_NEEDED = "QUESTIONS_NEEDED"

/** What a challenge's start answers on purpose, which its screen acts on rather than fail. */
fun MutationResult.Failed.isChallengeRefusal(afterWriting: Boolean): Boolean =
    code == CHALLENGE_LESSONS_REMAIN || code == CHALLENGE_FINISHED || (code == CHALLENGE_QUESTIONS_NEEDED && !afterWriting)
