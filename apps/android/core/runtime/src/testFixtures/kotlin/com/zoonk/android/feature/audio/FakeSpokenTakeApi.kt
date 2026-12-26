package com.zoonk.android.feature.audio

import com.zoonk.android.data.AuthenticatedSession
import java.util.UUID

/** Answers "I said it right" and its recording as scripted, and keeps what each was sent. */
class FakeSpokenTakeApi(
    var dispute: suspend (UUID) -> DisputeAnswer = { DisputeAnswer.Disputed(recordingWanted = true) },
    var share: suspend (UUID, VoiceRecording) -> Boolean = { _, _ -> true },
) : SpokenTakeApi {
    val disputes = mutableListOf<UUID>()
    val recordings = mutableListOf<Pair<UUID, ByteArray>>()

    override suspend fun dispute(
        session: AuthenticatedSession,
        takeId: UUID,
    ): DisputeAnswer {
        disputes += takeId
        return dispute(takeId)
    }

    override suspend fun sendRecording(
        session: AuthenticatedSession,
        takeId: UUID,
        recording: VoiceRecording,
    ): Boolean {
        recordings += takeId to recording.audio
        return share(takeId, recording)
    }
}
