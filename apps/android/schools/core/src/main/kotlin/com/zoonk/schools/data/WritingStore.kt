package com.zoonk.schools.data

import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Resource
import com.zoonk.schools.api.models.CancelMeetingInput
import com.zoonk.schools.api.models.ListMyMeetingsOutputInner
import com.zoonk.schools.api.models.MessageAsks
import com.zoonk.schools.api.models.OfferMeetingsInput
import com.zoonk.schools.api.models.SeeRecipientsInput
import com.zoonk.schools.api.models.SeeRecipientsOutput
import com.zoonk.schools.api.models.SeeSentMessageInput
import com.zoonk.schools.api.models.SeeSentMessageOutput
import com.zoonk.schools.api.models.SendMessageInput
import com.zoonk.schools.api.models.SendToSchoolInput
import com.zoonk.schools.api.models.TakeBackMessageInput
import java.util.UUID
import kotlin.time.Duration.Companion.minutes

/** Whom a message is for. */
sealed interface WrittenTo {
    data class School(
        val schoolId: String,
    ) : WrittenTo

    /** [personIds] are students whose families get it, or null for every family of the class. */
    data class Class(
        val classId: String,
        val personIds: List<String>?,
    ) : WrittenTo
}

data class NewMessage(
    val to: WrittenTo,
    val words: String,
    val asks: MessageAsks?,
)

/** What the staff write to families: a message to many, who read it, and the times a teacher can meet. */
class WritingStore(
    private val api: SchoolsClients,
    private val cache: AppCache,
) {
    private val recipients =
        cache.keyed<String, SeeRecipientsOutput>(
            Audience.SignedIn,
            setOf(SchoolDomain.Classes, SchoolDomain.Messages),
        ) { session, classId ->
            api.ask(session) { messages.seeRecipients(SeeRecipientsInput(classId.id())) }.data
        }
    private val sent =
        cache.keyed<String, SeeSentMessageOutput>(Audience.SignedIn, setOf(SchoolDomain.Messages), FRESH) { session, deliveryId ->
            api.ask(session) { messages.seeSentMessage(SeeSentMessageInput(deliveryId.id())) }.data
        }

    /** Every time this person offered, at each school they work at. */
    val meetings: Resource<List<ListMyMeetingsOutputInner>> =
        cache.resource(Audience.SignedIn, setOf(SchoolDomain.Messages), FRESH) { session ->
            api.ask(session) { messages.listMyMeetings(NOTHING_SENT) }.data
        }

    fun recipients(classId: String): Resource<SeeRecipientsOutput> = recipients[classId]

    fun sent(deliveryId: String): Resource<SeeSentMessageOutput> = sent[deliveryId]

    /** Its first delivery, which opens it. The same [key] is the same message, however often it's sent. */
    suspend fun send(
        message: NewMessage,
        key: UUID,
    ): MutationResult<String> =
        cache.mutate(setOf(SchoolDomain.Messages)) { session ->
            val words = message.words
            when (val to = message.to) {
                is WrittenTo.School -> {
                    val input = SendToSchoolInput(words, to.schoolId.id(), message.asks)
                    api.ask(session) { messages.sendToSchool(input, key) }.data.deliveryId
                }

                is WrittenTo.Class -> {
                    val input = SendMessageInput(words, to.classId.id(), to.personIds?.map { it.id() }, message.asks)
                    api.ask(session) { messages.sendMessage(input, key) }.data.deliveryId
                }
            }
        }

    /** Before it leaves, which it does in a moment. */
    suspend fun takeBack(deliveryId: String): MutationResult<*> =
        cache.mutate(setOf(SchoolDomain.Messages)) { session ->
            api.ask(session) { messages.takeBackMessage(TakeBackMessageInput(deliveryId.id())) }
        }

    suspend fun offer(
        times: OfferMeetingsInput,
        key: UUID,
    ): MutationResult<*> = cache.mutate(setOf(SchoolDomain.Messages)) { session -> api.ask(session) { messages.offerMeetings(times, key) } }

    suspend fun cancel(slotId: String): MutationResult<*> =
        cache.mutate(setOf(SchoolDomain.Messages)) { session ->
            api.ask(session) { messages.cancelMeeting(CancelMeetingInput(slotId.id())) }
            meetings.update { all -> all.filter { it.id != slotId } }
        }

    private fun String.id(): UUID = UUID.fromString(this)

    private companion object {
        /** Families read a message and take a time while the page is open. */
        val FRESH = 1.minutes
    }
}
