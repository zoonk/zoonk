package com.zoonk.schools.data

import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Resource
import com.zoonk.schools.api.models.FinishReadingInput
import com.zoonk.schools.api.models.FinishReadingOutput
import com.zoonk.schools.api.models.SeeReadAloudInput
import com.zoonk.schools.api.models.SeeReadAloudOutput
import com.zoonk.schools.api.models.SendPieceOfVoiceInput
import com.zoonk.schools.api.models.StartReadingInput
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.RequestBody.Companion.toRequestBody
import java.util.UUID

/** One beginning of a reading, which everything sent for it names. */
data class ReadingTry(
    val attemptId: UUID,
    val workId: UUID,
)

interface ReadingApi {
    /** Null for one that isn't there, or isn't theirs. */
    suspend fun text(
        session: AuthenticatedSession,
        assignmentId: String,
    ): SeeReadAloudOutput?

    suspend fun start(
        session: AuthenticatedSession,
        assignmentId: String,
    ): ReadingTry

    /** A few seconds of a voice, as a WAV file. Answers with how many words of the text were read so far. */
    suspend fun hear(
        session: AuthenticatedSession,
        reading: ReadingTry,
        number: Int,
        voice: ByteArray,
    ): Int

    suspend fun finish(
        session: AuthenticatedSession,
        reading: ReadingTry,
    ): FinishReadingOutput
}

class LiveReadingApi(
    private val api: SchoolsClients,
) : ReadingApi {
    override suspend fun text(
        session: AuthenticatedSession,
        assignmentId: String,
    ) = api.ask(session) { learning.seeReadAloud(SeeReadAloudInput(UUID.fromString(assignmentId))) }.data

    override suspend fun start(
        session: AuthenticatedSession,
        assignmentId: String,
    ): ReadingTry {
        val started = api.ask(session) { learning.startReading(StartReadingInput(UUID.fromString(assignmentId)), UUID.randomUUID()) }.data
        return ReadingTry(started.attemptId, started.workId)
    }

    override suspend fun hear(
        session: AuthenticatedSession,
        reading: ReadingTry,
        number: Int,
        voice: ByteArray,
    ): Int {
        val part = MultipartBody.Part.createFormData("file", "piece.wav", voice.toRequestBody("audio/wav".toMediaType()))
        val sent = SendPieceOfVoiceInput(attemptId = reading.attemptId, number = number.toLong(), workId = reading.workId)
        return api
            .askSlowly(session) { tasks.sendPieceOfVoice(part, sent) }
            .data.at
            .toInt()
    }

    override suspend fun finish(
        session: AuthenticatedSession,
        reading: ReadingTry,
    ) = api
        .ask(
            session,
        ) { learning.finishReading(FinishReadingInput(attemptId = reading.attemptId, workId = reading.workId), UUID.randomUUID()) }
        .data
}

/** Texts to read aloud. A voice is only ever in memory: each piece is forgotten once it's sent. */
class ReadingStore(
    private val api: ReadingApi,
    private val cache: AppCache,
) {
    private val texts =
        cache.keyed<String, SeeReadAloudOutput>(Audience.SignedIn, setOf(SchoolDomain.OwnWork)) { session, assignmentId ->
            api.text(session!!, assignmentId) ?: notThere()
        }

    fun text(assignmentId: String): Resource<SeeReadAloudOutput> = texts[assignmentId]

    suspend fun start(assignmentId: String): MutationResult<ReadingTry> =
        cache.request(explained = { true }) { api.start(it, assignmentId) }

    /** The same piece again after a lost answer counts once, so sending it again is always safe. */
    suspend fun hear(
        reading: ReadingTry,
        number: Int,
        voice: ByteArray,
    ): MutationResult<Int> = cache.request(explained = { true }) { api.hear(it, reading, number, voice) }

    suspend fun finish(reading: ReadingTry): MutationResult<FinishReadingOutput> =
        cache.mutate(setOf(SchoolDomain.OwnWork), explained = { true }) { api.finish(it, reading) }
}
