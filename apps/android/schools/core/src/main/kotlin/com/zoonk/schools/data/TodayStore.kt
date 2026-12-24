package com.zoonk.schools.data

import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.Resource
import com.zoonk.schools.api.models.ListChildrenOutputInner
import com.zoonk.schools.api.models.ListMeetingsTogetherOutputInner
import com.zoonk.schools.api.models.ListQuestionsOutputInner
import com.zoonk.schools.api.models.ListTodayOutput
import com.zoonk.schools.api.models.ListTodayOutputMeetingsInnerRollTaken
import com.zoonk.schools.api.models.OpenMyDayOutput
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.datetime.LocalDate
import kotlin.time.Duration.Companion.minutes

/** A family's day: their children, what a school waits for an answer to, and meetings that fit one trip. */
data class FamilyDay(
    val children: List<ListChildrenOutputInner>,
    val questions: List<ListQuestionsOutputInner>,
    val together: List<ListMeetingsTogetherOutputInner>,
) {
    /** Those booked with one tap aren't asked about again one by one. */
    val asked: List<ListQuestionsOutputInner>
        get() = together.map { it.deliveryId }.toSet().let { inARow -> questions.filter { it.deliveryId !in inARow } }
}

/** One read for each kind of Today. Whoever is signed in has one or, a parent who teaches, two. */
interface TodayApi {
    suspend fun teacher(session: AuthenticatedSession): ListTodayOutput

    suspend fun student(session: AuthenticatedSession): OpenMyDayOutput

    suspend fun children(session: AuthenticatedSession): List<ListChildrenOutputInner>

    suspend fun questions(session: AuthenticatedSession): List<ListQuestionsOutputInner>

    suspend fun meetingsTogether(session: AuthenticatedSession): List<ListMeetingsTogetherOutputInner>
}

class TodayStore(
    api: TodayApi,
    cache: AppCache,
) {
    val teacher: Resource<ListTodayOutput> =
        cache.resource(Audience.SignedIn, setOf(SchoolDomain.Day), FRESH) { api.teacher(it!!) }

    val student: Resource<OpenMyDayOutput> =
        cache.resource(Audience.SignedIn, setOf(SchoolDomain.OwnWork), FRESH) { api.student(it!!) }

    val family: Resource<FamilyDay> =
        cache.resource(Audience.SignedIn, setOf(SchoolDomain.Family, SchoolDomain.Messages), maxAge = FRESH) { session ->
            coroutineScope {
                val questions = async { api.questions(session!!) }
                val together = async { api.meetingsTogether(session!!) }
                FamilyDay(api.children(session!!), questions.await(), together.await())
            }
        }

    /** A class's attendance was just saved, so its day says how many are here with nothing asked again. */
    fun settle(
        classId: String,
        day: LocalDate,
        slot: Long,
        here: Long,
        of: Long,
    ) = teacher.update { today ->
        today.copy(
            meetings =
                today.meetings.map { meeting ->
                    val roll = meeting.roll?.takeIf { meeting.classId == classId && meeting.day == day && it.slot == slot }
                    if (roll == null) meeting else meeting.copy(roll = roll.copy(taken = ListTodayOutputMeetingsInnerRollTaken(here, of)))
                },
        )
    }

    private companion object {
        /** A class begins and a child arrives while the phone is in a pocket. */
        val FRESH = 1.minutes
    }
}
