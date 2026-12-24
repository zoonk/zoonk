package com.zoonk.schools.data

import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.Resource
import com.zoonk.schools.api.models.ListChildrenOutputInner
import com.zoonk.schools.api.models.ListQuestionsOutputInner
import com.zoonk.schools.api.models.ListTodayOutput
import com.zoonk.schools.api.models.OpenMyDayOutput
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlin.time.Duration.Companion.minutes

/** A family's day: their children, and whether a school waits for an answer. */
data class FamilyDay(
    val children: List<ListChildrenOutputInner>,
    val questions: List<ListQuestionsOutputInner>,
)

/** One read for each kind of Today. Whoever is signed in has one or, a parent who teaches, two. */
interface TodayApi {
    suspend fun teacher(session: AuthenticatedSession): ListTodayOutput

    suspend fun student(session: AuthenticatedSession): OpenMyDayOutput

    suspend fun children(session: AuthenticatedSession): List<ListChildrenOutputInner>

    suspend fun questions(session: AuthenticatedSession): List<ListQuestionsOutputInner>
}

class TodayStore(
    api: TodayApi,
    cache: AppCache,
) {
    val teacher: Resource<ListTodayOutput> = cache.resource(Audience.SignedIn, maxAge = FRESH) { api.teacher(it!!) }

    val student: Resource<OpenMyDayOutput> = cache.resource(Audience.SignedIn, maxAge = FRESH) { api.student(it!!) }

    val family: Resource<FamilyDay> =
        cache.resource(Audience.SignedIn, maxAge = FRESH) { session ->
            coroutineScope {
                val questions = async { api.questions(session!!) }
                FamilyDay(api.children(session!!), questions.await())
            }
        }

    private companion object {
        /** A class begins and a child arrives while the phone is in a pocket. */
        val FRESH = 1.minutes
    }
}
