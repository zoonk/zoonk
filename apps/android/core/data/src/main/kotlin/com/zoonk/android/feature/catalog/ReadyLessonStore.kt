package com.zoonk.android.feature.catalog

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.KeyedResources
import com.zoonk.android.data.Resource
import com.zoonk.android.data.SessionSource
import com.zoonk.android.data.perform
import com.zoonk.android.data.value
import com.zoonk.android.feature.catalog.CatalogStore.Companion.CATALOG_MAX_AGE
import com.zoonk.api.models.ReadyLessons
import kotlinx.coroutines.flow.first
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

    /**
     * Appends the next page; a list read again meanwhile is asked for its next page from where it ends now. False when it
     * didn't load, so the list offers to try again.
     */
    suspend fun more(key: ReadyLessonsKey): Boolean {
        val list = get(key)
        while (true) {
            val cursor =
                list.state.value.value
                    ?.nextCursor ?: return true
            val session = sessions.current
            if (key.goalId != null && session == null) return true
            val revision = list.revision
            val next =
                try {
                    api.page(session.takeIf { key.goalId != null }, key, cursor)
                } catch (_: ApiException) {
                    return false
                }
            list.isRefreshing.first { !it }
            if (list.revision == revision) {
                list.update { shown ->
                    val seen = shown.lessons.mapTo(HashSet()) { it.lesson.id }
                    ReadyLessons(lessons = shown.lessons + next.lessons.filter { seen.add(it.lesson.id) }, nextCursor = next.nextCursor)
                }
                return true
            }
        }
    }
}
