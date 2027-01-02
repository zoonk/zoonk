package com.zoonk.android.feature.audio

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.perform
import com.zoonk.api.models.SpokenTakeDispute
import com.zoonk.api.models.SpokenTakeRecording
import java.util.UUID

/** The server's word on "I said it right". */
sealed interface DisputeAnswer {
    /** The take doesn't count; [recordingWanted] says whether its recording can be sent to the team. */
    data class Disputed(
        val recordingWanted: Boolean,
    ) : DisputeAnswer

    /** The take counted already (another device, or a later answer got there first), so its verdict stands. */
    data object Counted : DisputeAnswer
}

/** A wrong spoken take the learner says they said right, and its recording, sent only with their consent. */
interface SpokenTakeApi {
    suspend fun dispute(
        session: AuthenticatedSession,
        takeId: UUID,
    ): DisputeAnswer

    /** False when the server won't keep it: the learner keeps the most recordings there's room for, or this isn't the graded take. */
    suspend fun sendRecording(
        session: AuthenticatedSession,
        takeId: UUID,
        recording: VoiceRecording,
    ): Boolean
}

class LiveSpokenTakeApi(
    private val api: ApiClients,
) : SpokenTakeApi {
    /** A take the server doesn't know as a wrong one of this learner's (it was settled, or never was) counts as it was graded. */
    override suspend fun dispute(
        session: AuthenticatedSession,
        takeId: UUID,
    ): DisputeAnswer {
        val answer =
            try {
                perform { api.clients(session).language.disputeSpokenTake(takeId) }
            } catch (e: ApiException) {
                if (e.error == ApiError.NotFound) return DisputeAnswer.Counted else throw e
            }
        return when (answer.status) {
            SpokenTakeDispute.Status.DISPUTED -> {
                DisputeAnswer.Disputed(
                    recordingWanted =
                        answer.recording == SpokenTakeDispute.Recording.WANTED,
                )
            }

            else -> {
                DisputeAnswer.Counted
            }
        }
    }

    override suspend fun sendRecording(
        session: AuthenticatedSession,
        takeId: UUID,
        recording: VoiceRecording,
    ): Boolean =
        try {
            perform { api.streamingClients(session).language.shareSpokenTakeRecording(takeId, recording.part()) }.status ==
                SpokenTakeRecording.Status.STORED
        } catch (e: ApiException) {
            // Audio the server can't take, or a take that isn't disputed, won't be kept on a second try either.
            if (e.status in KEPT_NEVER) false else throw e
        }

    private companion object {
        val KEPT_NEVER = setOf(400, 404)
    }
}

/**
 * Disputes for the three places a take is graded (a lesson, a notebook replay, "Say it again"). A disputed take was never
 * recorded, so nothing the app reads changes, except a day block's replay, whose mistake goes back to the block's session.
 */
class SpokenTakes(
    private val api: SpokenTakeApi,
    private val cache: AppCache,
) {
    suspend fun dispute(takeId: UUID): MutationResult<DisputeAnswer> =
        cache.mutate(invalidating = setOf(DataDomain.UserSession)) { session -> api.dispute(session, takeId) }

    suspend fun sendRecording(
        takeId: UUID,
        recording: VoiceRecording,
    ): MutationResult<Boolean> = cache.mutate { session -> api.sendRecording(session, takeId, recording) }
}
