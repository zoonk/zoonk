package com.zoonk.android.feature.catalog

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.KeyedResources
import com.zoonk.android.data.perform
import com.zoonk.android.feature.catalog.CatalogStore.Companion.CATALOG_MAX_AGE
import java.util.UUID
import com.zoonk.api.models.ReadyLesson as SampleLesson

interface SampleLessonApi {
    suspend fun lessons(language: String): List<SampleLesson>

    suspend fun goalLessons(
        session: AuthenticatedSession,
        key: GoalSampleLessonsKey,
    ): List<SampleLesson>
}

class LiveSampleLessonApi(
    private val api: ApiClients,
) : SampleLessonApi {
    override suspend fun lessons(language: String) =
        perform { api.clients(null).courses.listReadyLessons(language = language) }.lessons.take(SHOWN)

    override suspend fun goalLessons(
        session: AuthenticatedSession,
        key: GoalSampleLessonsKey,
    ) = perform { api.clients(session).courses.listReadyLessons(goalId = UUID.fromString(key.goalId), language = key.language) }
        .lessons
        .take(SHOWN)
}

/** The screens still show a short list; the ready-lessons sheet with search replaces it. */
private const val SHOWN = 3

data class GoalSampleLessonsKey(
    val goalId: String,
    val language: String,
)

/** Main's `sampleLessons`: up to three written lessons anyone can play now, the same for everyone in an app language. */
class SampleLessonStore(
    api: SampleLessonApi,
    cache: AppCache,
) {
    val lessons: KeyedResources<String, List<SampleLesson>> =
        cache.keyed(Audience.Everyone, maxAge = CATALOG_MAX_AGE, isEmpty = { it.isEmpty() }) { _, language -> api.lessons(language) }

    /** Main's `listGoalSampleLessons`: the lessons to try while one of the learner's goals waits, its own course left out by the server. */
    val goalLessons: KeyedResources<GoalSampleLessonsKey, List<SampleLesson>> =
        cache.keyed(Audience.SignedIn, setOf(DataDomain.Goals), isEmpty = { it.isEmpty() }) { session, key ->
            session?.let { api.goalLessons(it, key) }
        }
}
