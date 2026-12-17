package com.zoonk.android.feature.catalog

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.KeyedResources
import com.zoonk.android.data.perform
import com.zoonk.android.feature.catalog.CatalogStore.Companion.CATALOG_MAX_AGE
import com.zoonk.api.models.SampleLesson

fun interface SampleLessonApi {
    suspend fun lessons(language: String): List<SampleLesson>
}

class LiveSampleLessonApi(
    private val api: ApiClients,
) : SampleLessonApi {
    override suspend fun lessons(language: String) = perform { api.clients(null).courses.listSampleLessons(language) }.lessons
}

/** Main's `sampleLessons`: up to three written lessons anyone can play now, the same for everyone in an app language. */
class SampleLessonStore(
    api: SampleLessonApi,
    cache: AppCache,
) {
    val lessons: KeyedResources<String, List<SampleLesson>> =
        cache.keyed(Audience.Everyone, maxAge = CATALOG_MAX_AGE, isEmpty = { it.isEmpty() }) { _, language -> api.lessons(language) }
}
