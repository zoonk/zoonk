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
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.encodeToJsonElement
import java.util.UUID

/** A lesson's latest place per run, kept across navigation until the server takes it or retires the run. */
class LessonPlaceSaves(
    private val api: LessonPlayerApi,
    private val cache: AppCache,
) {
    private val lock = Mutex()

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

    fun save(
        drafts: DraftStore,
        session: AuthenticatedSession,
        lessonId: String,
        input: LessonPlaceInput,
    ) {
        cache.scope.launch(start = CoroutineStart.UNDISPATCHED) {
            val key = "$lessonId/${input.runId}"
            val entry = ApiJson.encodeToJsonElement(input)
            lock.withLock {
                val pending = drafts.places(session)
                pending.save(JsonObject(pending.value.first().orEmpty() + (key to entry)))
            }
            send(drafts, session, lessonId, input)
        }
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
                if (!send(drafts, session, lesson, input)) unsent[input.runId] = input.place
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
        val sent = cache.mutate(invalidating = setOf(DataDomain.UserProgress), shows = null) { api.place(session, lessonId, input) }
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

    private fun DraftStore.places(session: AuthenticatedSession) =
        open(session, "player.places.${session.accountId}", JsonObject.serializer())
}
