package com.zoonk.android.feature.catalog

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.KeyedResources
import com.zoonk.android.data.Resource
import com.zoonk.android.data.SessionSource
import com.zoonk.android.data.appendNext
import com.zoonk.android.data.perform
import com.zoonk.android.feature.catalog.CatalogStore.Companion.CATALOG_MAX_AGE
import com.zoonk.api.models.ReadyLessons
import java.util.UUID

/** One list of ready lessons: the app's [language], the words searched ([query], blank for none) and the goal whose wait it serves. */
data class ReadyLessonsKey(
    val language: String,
    val query: String = "",
    val goalId: String? = null,
)

fun interface ReadyLessonApi {
    /** A [goalId]'s list needs the learner's [session]; the others are public. */
    suspend fun page(
        session: AuthenticatedSession?,
        key: ReadyLessonsKey,
        cursor: String?,
    ): ReadyLessons
}

class LiveReadyLessonApi(
    private val api: ApiClients,
) : ReadyLessonApi {
    override suspend fun page(
        session: AuthenticatedSession?,
        key: ReadyLessonsKey,
        cursor: String?,
    ) = perform {
        api.clients(session).courses.listReadyLessons(
            language = key.language,
            cursor = cursor,
            goalId = key.goalId?.let(UUID::fromString),
            query = key.query.ifBlank { null },
        )
    }
}

/**
 * Main's `listReadyLessons`: first lessons anyone can play at once, for the app's language, searched by course title. The
 * lists a goal's wait opens leave the goal's own course out, so they're read with the learner's session.
 */
class ReadyLessonStore(
    private val api: ReadyLessonApi,
    cache: AppCache,
    private val sessions: SessionSource,
) {
    private val everyone: KeyedResources<ReadyLessonsKey, ReadyLessons> =
        cache.keyed(Audience.Everyone, maxAge = CATALOG_MAX_AGE) { _, key -> api.page(null, key, cursor = null) }

    private val forGoal: KeyedResources<ReadyLessonsKey, ReadyLessons> =
        cache.keyed(Audience.SignedIn, setOf(DataDomain.Goals)) { session, key ->
            session?.let { api.page(it, key, cursor = null) }
        }

    operator fun get(key: ReadyLessonsKey): Resource<ReadyLessons> = if (key.goalId == null) everyone[key] else forGoal[key]

    /** Appends the next page, as [appendNext] does. */
    suspend fun more(key: ReadyLessonsKey): Boolean =
        get(key).appendNext(
            cursor = { it.nextCursor },
            read = { cursor ->
                if (key.goalId == null) api.page(null, key, cursor) else sessions.current?.let { api.page(it, key, cursor) }
            },
            append = { shown, next ->
                ReadyLessons(lessons = (shown.lessons + next.lessons).distinctBy { it.lesson.id }, nextCursor = next.nextCursor)
            },
        )
}
