package com.zoonk.schools.data

import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.KeyedResources
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Resource
import com.zoonk.schools.api.models.AnswerMessageInput
import com.zoonk.schools.api.models.AnswerMessageOutput
import com.zoonk.schools.api.models.BookMeetingInput
import com.zoonk.schools.api.models.BookTogetherInput
import com.zoonk.schools.api.models.HearMyAnswerInput
import com.zoonk.schools.api.models.HearMyAnswerOutput
import com.zoonk.schools.api.models.OpenMessageInput
import com.zoonk.schools.api.models.SeeMeetingTimesInput
import com.zoonk.schools.api.models.SeeMeetingTimesOutput
import com.zoonk.schools.api.models.SeeMessageInput
import com.zoonk.schools.api.models.SeeMessageOutput
import com.zoonk.schools.api.models.SendAnswerFileInput
import com.zoonk.schools.api.models.SendAnswerFileOutput
import com.zoonk.schools.api.models.StopMessagesInput
import com.zoonk.schools.api.models.VoiceMessageRequest
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.MultipartBody
import okhttp3.RequestBody.Companion.toRequestBody
import java.util.UUID
import kotlin.time.Duration.Companion.minutes

/** A photo, a paper or their own voice, already small enough to send. */
class FamilyFile(
    val name: String,
    val mimeType: String?,
    val bytes: ByteArray,
) {
    internal fun part(): MultipartBody.Part =
        MultipartBody.Part.createFormData("file", name, bytes.toRequestBody(mimeType?.toMediaTypeOrNull()))
}

/** What a school asks a family, and how they answer it. Each throws `ApiException`. */
interface FamilyMessagesApi {
    suspend fun message(
        session: AuthenticatedSession,
        deliveryId: UUID,
    ): SeeMessageOutput

    suspend fun answer(
        session: AuthenticatedSession,
        answer: AnswerMessageInput,
        key: UUID,
    ): AnswerMessageOutput.Next

    suspend fun times(
        session: AuthenticatedSession,
        deliveryId: UUID,
    ): SeeMeetingTimesOutput

    suspend fun book(
        session: AuthenticatedSession,
        meeting: BookMeetingInput,
        key: UUID,
    )

    suspend fun bookTogether(
        session: AuthenticatedSession,
        meetings: BookTogetherInput,
        key: UUID,
    )

    /** Keeps it with the message. Their answer then names what comes back. */
    suspend fun sendFile(
        session: AuthenticatedSession,
        deliveryId: UUID,
        file: FamilyFile,
    ): SendAnswerFileOutput

    /** What they said, as words and as the answer it sounded like. */
    suspend fun hear(
        session: AuthenticatedSession,
        deliveryId: UUID,
        voice: FamilyFile,
    ): HearMyAnswerOutput

    /** Somebody has it in front of them, which the school sees. */
    suspend fun opened(
        session: AuthenticatedSession,
        deliveryId: UUID,
    )

    /** No more of the school's messages where this one came, or again after all. */
    suspend fun stop(
        session: AuthenticatedSession,
        deliveryId: UUID,
        stops: Boolean,
        key: UUID,
    )

    /** The message read aloud, for a phone with no voice in its language. */
    suspend fun voice(
        session: AuthenticatedSession,
        deliveryId: UUID,
    ): ByteArray
}

class LiveFamilyMessagesApi(
    private val api: SchoolsClients,
) : FamilyMessagesApi {
    override suspend fun message(
        session: AuthenticatedSession,
        deliveryId: UUID,
    ): SeeMessageOutput = api.ask(session) { messages.seeMessage(SeeMessageInput(deliveryId)) }.data

    override suspend fun answer(
        session: AuthenticatedSession,
        answer: AnswerMessageInput,
        key: UUID,
    ): AnswerMessageOutput.Next = api.ask(session) { messages.answerMessage(answer, key) }.data.next

    override suspend fun times(
        session: AuthenticatedSession,
        deliveryId: UUID,
    ): SeeMeetingTimesOutput = api.ask(session) { messages.seeMeetingTimes(SeeMeetingTimesInput(deliveryId)) }.data

    override suspend fun book(
        session: AuthenticatedSession,
        meeting: BookMeetingInput,
        key: UUID,
    ) {
        api.ask(session) { messages.bookMeeting(meeting, key) }
    }

    override suspend fun bookTogether(
        session: AuthenticatedSession,
        meetings: BookTogetherInput,
        key: UUID,
    ) {
        api.ask(session) { messages.bookTogether(meetings, key) }
    }

    override suspend fun sendFile(
        session: AuthenticatedSession,
        deliveryId: UUID,
        file: FamilyFile,
    ): SendAnswerFileOutput = api.ask(session) { tasks.sendAnswerFile(file.part(), SendAnswerFileInput(deliveryId)) }.data

    override suspend fun hear(
        session: AuthenticatedSession,
        deliveryId: UUID,
        voice: FamilyFile,
    ): HearMyAnswerOutput = api.ask(session) { tasks.hearMyAnswer(voice.part(), HearMyAnswerInput(deliveryId)) }.data

    override suspend fun opened(
        session: AuthenticatedSession,
        deliveryId: UUID,
    ) {
        api.ask(session) { messages.openMessage(OpenMessageInput(deliveryId)) }
    }

    override suspend fun stop(
        session: AuthenticatedSession,
        deliveryId: UUID,
        stops: Boolean,
        key: UUID,
    ) {
        api.ask(session) { messages.stopMessages(StopMessagesInput(deliveryId, stops), key) }
    }

    override suspend fun voice(
        session: AuthenticatedSession,
        deliveryId: UUID,
    ): ByteArray = api.ask(session) { account.voiceMessage(VoiceMessageRequest(deliveryId)) }.use { it.bytes() }
}

class FamilyMessages(
    private val api: FamilyMessagesApi,
    private val cache: AppCache,
) {
    private val seen: KeyedResources<UUID, SeeMessageOutput> =
        cache.keyed(Audience.SignedIn, setOf(SchoolDomain.Messages), maxAge = FRESH) { session, id -> api.message(session!!, id) }

    private val offered: KeyedResources<UUID, SeeMeetingTimesOutput> =
        cache.keyed(Audience.SignedIn, setOf(SchoolDomain.Messages), maxAge = FRESH) { session, id -> api.times(session!!, id) }

    fun message(deliveryId: UUID): Resource<SeeMessageOutput> = seen[deliveryId]

    fun times(deliveryId: UUID): Resource<SeeMeetingTimesOutput> = offered[deliveryId]

    /** An answer about an absence changes the child's day too. */
    suspend fun answer(
        answer: AnswerMessageInput,
        key: UUID,
    ): MutationResult<AnswerMessageOutput.Next> = change { api.answer(it, answer, key) }

    /** Null gives the time they had back. */
    suspend fun book(
        deliveryId: UUID,
        slotId: UUID?,
        key: UUID,
    ): MutationResult<Unit> = change { api.book(it, BookMeetingInput(deliveryId = deliveryId, slotId = slotId), key) }

    suspend fun bookTogether(
        meetings: BookTogetherInput,
        key: UUID,
    ): MutationResult<Unit> = change { api.bookTogether(it, meetings, key) }

    suspend fun sendFile(
        deliveryId: UUID,
        file: FamilyFile,
    ): MutationResult<SendAnswerFileOutput> = cache.request { api.sendFile(it, deliveryId, file) }

    suspend fun hear(
        deliveryId: UUID,
        voice: FamilyFile,
    ): MutationResult<HearMyAnswerOutput> = cache.request { api.hear(it, deliveryId, voice) }

    suspend fun voice(deliveryId: UUID): MutationResult<ByteArray> = cache.request(shows = null) { api.voice(it, deliveryId) }

    private suspend fun <T> change(write: suspend (AuthenticatedSession) -> T): MutationResult<T> =
        cache.mutate(invalidating = setOf(SchoolDomain.Family, SchoolDomain.Messages), write = write)

    private companion object {
        val FRESH = 1.minutes
    }
}
