package com.zoonk.schools.data

import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Resource
import com.zoonk.schools.api.models.ClassState
import com.zoonk.schools.api.models.ListChildrenOutputInner
import com.zoonk.schools.api.models.ListMeetingsTogetherOutputInner
import com.zoonk.schools.api.models.ListQuestionsOutputInner
import com.zoonk.schools.api.models.ListTodayOutput
import com.zoonk.schools.api.models.ListTodayOutputMeetingsInner
import com.zoonk.schools.api.models.ListTodayOutputMeetingsInnerRollTaken
import com.zoonk.schools.api.models.OpenMyDayOutput
import com.zoonk.schools.api.models.OpenTownOutput
import com.zoonk.schools.api.models.OpenTownSchoolOutput
import com.zoonk.schools.api.models.SayHowItWentInput
import com.zoonk.schools.api.models.SeeSchoolDayOutput
import com.zoonk.schools.api.models.SendBoardPhotoInput
import com.zoonk.schools.files.FileToSend
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.datetime.LocalDate
import java.util.UUID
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

/** What became of a class. */
enum class HowItWent {
    Taught,

    /** It happened, and there's more of its topic to teach. */
    Started,
    Skipped,
}

/** One read for each kind of Today. Whoever is signed in has one, or two with children at a school or a job at a town's office. */
interface TodayApi {
    suspend fun teacher(session: AuthenticatedSession): ListTodayOutput

    suspend fun town(session: AuthenticatedSession): OpenTownOutput

    suspend fun townSchool(
        session: AuthenticatedSession,
        schoolId: String,
    ): OpenTownSchoolOutput

    /** Null for whoever doesn't have the whole school. */
    suspend fun school(
        session: AuthenticatedSession,
        schoolId: String,
    ): SeeSchoolDayOutput?

    suspend fun student(session: AuthenticatedSession): OpenMyDayOutput

    suspend fun children(session: AuthenticatedSession): List<ListChildrenOutputInner>

    suspend fun questions(session: AuthenticatedSession): List<ListQuestionsOutputInner>

    suspend fun sayHowItWent(
        session: AuthenticatedSession,
        input: SayHowItWentInput,
    )

    suspend fun sendBoardPhoto(
        session: AuthenticatedSession,
        input: SendBoardPhotoInput,
        photo: FileToSend,
    )

    suspend fun meetingsTogether(session: AuthenticatedSession): List<ListMeetingsTogetherOutputInner>
}

class TodayStore(
    private val api: TodayApi,
    private val cache: AppCache,
) {
    val teacher: Resource<ListTodayOutput> =
        cache.resource(Audience.SignedIn, setOf(SchoolDomain.Day), FRESH) { api.teacher(it!!) }

    /** A town's schools today and the tests they're taking, for whoever works at its office. */
    val town: Resource<OpenTownOutput> =
        cache.resource(Audience.SignedIn, setOf(SchoolDomain.Day), FRESH) { api.town(it!!) }

    private val townSchools =
        cache.keyed<String, OpenTownSchoolOutput>(Audience.SignedIn, setOf(SchoolDomain.Day)) { session, schoolId ->
            api.townSchool(session!!, schoolId)
        }

    /** One school of the town. */
    fun townSchool(schoolId: String): Resource<OpenTownSchoolOutput> = townSchools[schoolId]

    // It also shows which classes there are, and taking one's attendance changes it.
    private val schools =
        cache.keyed<String, SeeSchoolDayOutput>(Audience.SignedIn, setOf(SchoolDomain.Day, SchoolDomain.Classes), FRESH) { session, id ->
            api.school(session!!, id)
        }

    /** A whole school's day by class, for whoever has all of it. Empty for anybody else. */
    fun school(schoolId: String): Resource<SeeSchoolDayOutput> = schools[schoolId]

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

    /** One photo of what was on the board. Its id makes one sent twice the same, and what went wrong is said beside it. */
    suspend fun sendBoardPhoto(
        meeting: ListTodayOutputMeetingsInner,
        id: UUID,
        photo: FileToSend,
    ): MutationResult<*> =
        cache.mutate(shows = null, explained = { true }) { session ->
            val input =
                SendBoardPhotoInput(
                    classSubjectId = UUID.fromString(meeting.classSubjectId),
                    day = meeting.day,
                    photoId = id,
                    slot = meeting.sessionSlot,
                )
            api.sendBoardPhoto(session, input, photo)
        }

    /** Writes a class in the diary. Its day asks no more about it. */
    suspend fun sayHowItWent(
        meeting: ListTodayOutputMeetingsInner,
        how: HowItWent,
        note: String,
    ): MutationResult<*> =
        cache.mutate(setOf(SchoolDomain.Day, SchoolDomain.Classes)) { session ->
            val state = if (how == HowItWent.Skipped) SayHowItWentInput.State.SKIPPED else SayHowItWentInput.State.TAUGHT
            val subject = UUID.fromString(meeting.classSubjectId)
            api.sayHowItWent(session, SayHowItWentInput(subject, meeting.day, note, meeting.sessionSlot, state, how == HowItWent.Taught))
            val said = if (how == HowItWent.Skipped) ClassState.SKIPPED else ClassState.TAUGHT
            teacher.update { today -> today.copy(meetings = today.meetings.map { if (it == meeting) it.copy(state = said) else it }) }
        }

    private companion object {
        /** A class begins and a child arrives while the phone is in a pocket. */
        val FRESH = 1.minutes
    }
}
