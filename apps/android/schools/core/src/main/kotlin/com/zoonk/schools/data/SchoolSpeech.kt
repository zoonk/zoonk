package com.zoonk.schools.data

import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.recode
import com.zoonk.android.feature.audio.DisputeAnswer
import com.zoonk.android.feature.audio.SpokenTakeApi
import com.zoonk.android.feature.audio.TakeRefusal
import com.zoonk.android.feature.audio.VoiceRecording
import com.zoonk.api.models.SpokenAnswerGrade
import com.zoonk.schools.api.models.DismissSpokenLineInput
import com.zoonk.schools.api.models.SendSpokenLineInput
import com.zoonk.schools.files.FileToSend
import java.util.UUID
import com.zoonk.schools.api.models.SpokenAnswerGrade as SchoolGrade

class SchoolSpeech(
    private val api: SchoolsClients,
) : SpokenTakeApi {
    var workId: UUID? = null

    suspend fun hear(
        session: AuthenticatedSession,
        stepId: String,
        recording: VoiceRecording,
        usedHelp: Boolean?,
    ): SpokenAnswerGrade {
        val file = FileToSend("answer.m4a", "audio/mp4", recording.audio).part()
        val sent =
            SendSpokenLineInput(
                attemptId = recording.attemptId,
                durationMs = recording.durationMs,
                stepId = UUID.fromString(stepId),
                usedHelp = usedHelp,
                workId = workId ?: notThere(),
            )
        try {
            return api.askSlowly(session) { tasks.sendSpokenLine(file, sent) }.data.recode<SchoolGrade, SpokenAnswerGrade>()
        } catch (e: ApiException) {
            throw when (e.reason) {
                "unheard" -> ApiException(e.error, TakeRefusal.UNHEARD, e.status)
                "unreadable" -> ApiException(e.error, TakeRefusal.NO_SPEECH, e.status)
                else -> e
            }
        }
    }

    override suspend fun dispute(
        session: AuthenticatedSession,
        takeId: UUID,
    ): DisputeAnswer {
        val sent = DismissSpokenLineInput(attemptId = takeId, workId = workId ?: notThere())
        val answer = api.ask(session) { learning.dismissSpokenLine(sent, UUID.randomUUID()) }.data
        return if (answer.dismissed) DisputeAnswer.Disputed(recordingWanted = false) else DisputeAnswer.Counted
    }

    override suspend fun sendRecording(
        session: AuthenticatedSession,
        takeId: UUID,
        recording: VoiceRecording,
    ) = false
}
