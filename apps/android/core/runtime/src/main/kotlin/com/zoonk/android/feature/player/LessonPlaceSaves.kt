package com.zoonk.android.feature.player

import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.DraftStore
import com.zoonk.android.data.MutationResult
import com.zoonk.api.ApiJson
import com.zoonk.api.models.LessonPlace
import com.zoonk.api.models.LessonPlaceInput
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.encodeToJsonElement
import java.util.UUID
import kotlin.time.Duration.Companion.seconds
import kotlin.time.TimeMark
import kotlin.time.TimeSource

/** What work done before the lesson's start answered is kept under, until the start gives it a run. It's never sent. */
val NO_RUN = UUID(0, 0)

/** A lesson's latest place per run, kept across navigation until the server takes it or retires the run. */
class LessonPlaceSaves(
    private val place: suspend (AuthenticatedSession, lessonId: String, LessonPlaceInput) -> Unit,
    private val cache: AppCache,
    /** A place kept without a signal reached the server, so a copy of its lesson read before that is behind. */
    private val onLate: (lessonId: String) -> Unit = {},
) {
    private val lock = Mutex()

    /** When the latest place went out, and what sends the one waiting its turn. */
    private var sentAt: TimeMark? = null
    private var later: Job? = null
    private var isWaiting = false

    fun reconnect(
        drafts: DraftStore,
        available: Flow<Unit>,
    ) {
        cache.scope.launch {
            available.collect {
                cache.session.current?.let { resend(drafts, it) }
            }
        }
    }

    /** [waits]: more places follow in a row, so the server gets only the latest every few seconds. */
    fun save(
        drafts: DraftStore,
        session: AuthenticatedSession,
        lessonId: String,
        input: LessonPlaceInput,
        waits: Boolean = false,
    ) {
        isWaiting = waits
        cache.scope.launch(start = CoroutineStart.UNDISPATCHED) {
            val key = "$lessonId/${input.runId}"
            val entry = ApiJson.encodeToJsonElement(input)
            lock.withLock {
                val pending = drafts.places(session)
                val others =
                    pending.value
                        .first()
                        .orEmpty()
                        .filterKeys { !it.startsWith("$lessonId/$NO_RUN") }
                pending.save(JsonObject(others + (key to entry)))
            }
            if (input.runId == NO_RUN) return@launch
            val rest = sentAt?.takeIf { waits }?.let { WAIT - it.elapsedNow() }
            if (rest == null || !rest.isPositive()) {
                send(drafts, session, lessonId, input)
            } else if (later?.isActive != true) {
                later =
                    cache.scope.launch {
                        delay(rest)
                        later = null
                        isWaiting = false
                        resend(drafts, session, lessonId)
                    }
            }
        }
    }

    /** Sends the place that waits its turn now, if one does. */
    fun sendNow(
        drafts: DraftStore,
        session: AuthenticatedSession,
        lessonId: String,
    ) {
        if (!isWaiting) return
        isWaiting = false
        cache.scope.launch { resend(drafts, session, lessonId) }
    }

    /** A lesson's latest place that only this device has. */
    suspend fun latest(
        drafts: DraftStore,
        session: AuthenticatedSession,
        lessonId: String,
    ): LessonPlace? {
        val pending = lock.withLock { drafts.places(session).value.first() }
        return pending
            .orEmpty()
            .filterKeys { it.substringBefore('/') == lessonId }
            .map { (_, entry) -> ApiJson.decodeFromJsonElement<LessonPlaceInput>(entry).place }
            .maxByOrNull { it.draft?.revision ?: 0 }
    }

    /** The places this device kept for a lesson whose start hasn't answered, those left by a guest who became this account included. */
    suspend fun unstarted(
        drafts: DraftStore,
        session: AuthenticatedSession,
        lessonId: String,
        guestIds: List<String> = emptyList(),
    ): List<LessonPlace> =
        lock.withLock {
            val key = "$lessonId/$NO_RUN"
            val own = drafts.places(session)
            guestIds.forEach { guestId ->
                val guest = drafts.places(session, guestId)
                val left = guest.value.first().orEmpty()
                val entry = left[key] ?: return@forEach
                own.save(JsonObject(own.value.first().orEmpty() + ("$key/$guestId" to entry)))
                guest.save(JsonObject(left - key))
            }
            own.value
                .first()
                .orEmpty()
                .filterKeys { it.startsWith(key) }
                .map { (_, entry) -> ApiJson.decodeFromJsonElement<LessonPlaceInput>(entry).place }
        }

    suspend fun resend(
        drafts: DraftStore,
        session: AuthenticatedSession,
        lessonId: String? = null,
    ): Map<UUID, LessonPlace> {
        val unsent = mutableMapOf<UUID, LessonPlace>()
        val pending = lock.withLock { drafts.places(session).value.first() }
        pending.orEmpty().forEach { (key, entry) ->
            val lesson = key.substringBefore('/')
            if (lessonId == null || lessonId == lesson) {
                val input = ApiJson.decodeFromJsonElement<LessonPlaceInput>(entry)
                if (input.runId == NO_RUN) return@forEach
                if (!send(drafts, session, lesson, input)) {
                    unsent[input.runId] = input.place
                } else if (lessonId == null) {
                    onLate(lesson)
                }
            }
        }
        return unsent
    }

    private suspend fun send(
        drafts: DraftStore,
        session: AuthenticatedSession,
        lessonId: String,
        input: LessonPlaceInput,
    ): Boolean {
        if (cache.session.current != session) return false
        later?.cancel()
        later = null
        sentAt = TimeSource.Monotonic.markNow()
        val sent = cache.mutate(invalidating = setOf(DataDomain.UserProgress), shows = null) { place(session, lessonId, input) }
        if (sent !is MutationResult.Done && !(sent is MutationResult.Failed && sent.status in setOf(400, 404))) return false
        lock.withLock {
            val pending = drafts.places(session)
            val key = "$lessonId/${input.runId}"
            val current = pending.value.first().orEmpty()
            if (current[key] == ApiJson.encodeToJsonElement(input)) {
                if (current.size == 1) pending.remove() else pending.save(JsonObject(current - key))
            }
        }
        return true
    }

    private fun DraftStore.places(
        session: AuthenticatedSession,
        learnerId: String = session.accountId,
    ) = open(session, "player.places.$learnerId", JsonObject.serializer())

    private companion object {
        /** How long a place that can wait stays only on this device. */
        val WAIT = 10.seconds
    }
}
