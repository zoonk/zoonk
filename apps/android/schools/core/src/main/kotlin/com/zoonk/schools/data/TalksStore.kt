package com.zoonk.schools.data

import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.KeyedResources
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Resource
import com.zoonk.schools.api.models.ListTalksOutputInner
import com.zoonk.schools.api.models.OpenMessageInput
import com.zoonk.schools.api.models.SeeThreadInput
import com.zoonk.schools.api.models.SeeThreadOutput
import com.zoonk.schools.api.models.WriteInTalkInput
import java.util.UUID
import kotlin.time.Duration.Companion.minutes

/** Talks between a school and its families, which a teacher and a family read alike. Each throws `ApiException`. */
interface TalksApi {
    suspend fun talks(session: AuthenticatedSession): List<ListTalksOutputInner>

    suspend fun talk(
        session: AuthenticatedSession,
        deliveryId: UUID,
    ): SeeThreadOutput

    /** Its person read it. */
    suspend fun opened(
        session: AuthenticatedSession,
        deliveryId: UUID,
    )

    /** [key] is this one message's, so sending it again never writes it twice. */
    suspend fun write(
        session: AuthenticatedSession,
        deliveryId: UUID,
        words: String,
        key: UUID,
    )

    /** What a family said aloud, for whoever they said it to and for themselves. */
    suspend fun voice(
        session: AuthenticatedSession,
        deliveryId: UUID,
    ): ByteArray
}

class LiveTalksApi(
    private val api: SchoolsClients,
) : TalksApi {
    override suspend fun talks(session: AuthenticatedSession): List<ListTalksOutputInner> =
        api.ask(session) { messages.listTalks(NOTHING_SENT) }.data

    override suspend fun talk(
        session: AuthenticatedSession,
        deliveryId: UUID,
    ): SeeThreadOutput = api.ask(session) { messages.seeThread(SeeThreadInput(deliveryId)) }.data

    override suspend fun opened(
        session: AuthenticatedSession,
        deliveryId: UUID,
    ) {
        api.ask(session) { messages.openMessage(OpenMessageInput(deliveryId)) }
    }

    override suspend fun write(
        session: AuthenticatedSession,
        deliveryId: UUID,
        words: String,
        key: UUID,
    ) {
        api.ask(session) { messages.writeInTalk(WriteInTalkInput(deliveryId, words), key) }
    }

    override suspend fun voice(
        session: AuthenticatedSession,
        deliveryId: UUID,
    ): ByteArray = api.ask(session) { account.openMessageFile(deliveryId, "said") }.use { it.bytes() }
}

class TalksStore(
    private val api: TalksApi,
    private val cache: AppCache,
) {
    /** The last one said something in first. */
    val talks: Resource<List<ListTalksOutputInner>> =
        cache.resource(Audience.SignedIn, setOf(SchoolDomain.Messages), maxAge = FRESH, isEmpty = { it.isEmpty() }) { api.talks(it!!) }

    private val threads: KeyedResources<UUID, SeeThreadOutput> =
        cache.keyed(Audience.SignedIn, setOf(SchoolDomain.Messages), maxAge = FRESH) { session, id -> api.talk(session!!, id) }

    /** By any message of it. */
    fun talk(deliveryId: UUID): Resource<SeeThreadOutput> = threads[deliveryId]

    /** Says these were read, and takes the talk's mark off the list. Nobody is told when it fails: the next opening says it again. */
    suspend fun read(thread: SeeThreadOutput) {
        val ids = thread.messages.mapTo(mutableSetOf()) { it.deliveryId }
        thread.messages.filter { !it.isMine && !it.isOpened }.forEach { message ->
            cache.mutate(shows = null) { api.opened(it, UUID.fromString(message.deliveryId)) }
        }
        talks.update { all -> all.map { if (it.isNew && it.id in ids) it.copy(isNew = false) else it } }
    }

    suspend fun write(
        deliveryId: UUID,
        words: String,
        key: UUID,
    ): MutationResult<Unit> = cache.mutate(invalidating = setOf(SchoolDomain.Messages)) { api.write(it, deliveryId, words, key) }

    /** Kept nowhere: a child's family says things in it that nobody else should find on this phone. */
    suspend fun voice(deliveryId: UUID): ByteArray? =
        (cache.request(shows = null) { api.voice(it, deliveryId) } as? MutationResult.Done)?.value

    private companion object {
        /** An answer is often waited for with the phone in hand. */
        val FRESH = 1.minutes
    }
}
