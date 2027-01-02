package com.zoonk.schools.data

import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Resource
import com.zoonk.schools.api.models.AskForPersonInput
import com.zoonk.schools.api.models.DayItemOpensClassSubjectIdCourseIdLessonId
import com.zoonk.schools.api.models.OpenMySubjectInput
import com.zoonk.schools.api.models.OpenMySubjectOutput
import com.zoonk.schools.api.models.OpenMySubjectsOutput
import com.zoonk.schools.api.models.OpenNextLessonInput
import com.zoonk.schools.api.models.PickBuddyInput
import com.zoonk.schools.api.models.SeeCertificatesInput
import com.zoonk.schools.api.models.SeeCertificatesOutput
import com.zoonk.schools.api.models.SeeNextStopInput
import com.zoonk.schools.api.models.SeeNextStopOutput
import com.zoonk.schools.api.models.SeeOwnTestInput
import com.zoonk.schools.api.models.SeeOwnTestOutput
import com.zoonk.schools.api.models.SeeSharedMarksInput
import com.zoonk.schools.api.models.SeeSharedMarksOutput
import com.zoonk.schools.api.models.SeeTalkInput
import com.zoonk.schools.api.models.SeeTalkOutput
import com.zoonk.schools.api.models.Signing
import com.zoonk.schools.api.models.StudentBuddy
import com.zoonk.schools.api.models.SwitchSigningInput
import com.zoonk.schools.api.models.SwitchSigningOutput
import com.zoonk.schools.api.models.TakeCertificateInput
import java.util.UUID

/** Null until a teacher shares some, which the page says in its own words. */
data class OwnMarks(
    val shared: SeeSharedMarksOutput?,
)

/** A student's own pages. The session says whose they are: a child's is theirs alone, at their one school. */
class StudentStore(
    private val api: SchoolsClients,
    private val cache: AppCache,
) {
    private val work = setOf(SchoolDomain.OwnWork)
    val languages = StudentLanguages(api, cache)

    fun lessonSpeech() = SchoolSpeech(api)

    private val subjectPages =
        cache.keyed<String, OpenMySubjectOutput>(Audience.SignedIn, work) { session, id ->
            api.ask(session) { tasks.openMySubject(OpenMySubjectInput(id.id())) }.data
        }

    private val testResults =
        cache.keyed<String, SeeOwnTestOutput>(Audience.SignedIn, work) { session, id ->
            api.ask(session) { marks.seeOwnTest(SeeOwnTestInput(id.id(), session!!.person)) }.data ?: notThere()
        }

    private val nextStops =
        cache.keyed<String, SeeNextStopOutput>(Audience.SignedIn, work) { session, id ->
            api.ask(session) { learning.seeNextStop(SeeNextStopInput(id.id())) }.data
        }

    val subjects: Resource<OpenMySubjectsOutput> =
        cache.resource(Audience.SignedIn, work) { api.ask(it) { tasks.openMySubjects(NOTHING_SENT) }.data }

    /** Every course they finished here, whatever year it was. */
    val certificates: Resource<SeeCertificatesOutput> =
        cache.resource(Audience.SignedIn, work) { session ->
            api.ask(session) { learning.seeCertificates(SeeCertificatesInput(session!!.person)) }.data
        }

    val marks: Resource<OwnMarks> =
        cache.resource(Audience.SignedIn) { session ->
            OwnMarks(api.ask(session) { marks.seeSharedMarks(SeeSharedMarksInput(session!!.person)) }.data)
        }

    /** Who a student can ask for, and who's coming. It changes by the minute, so nothing of it is kept for the next look. */
    val talk: Resource<SeeTalkOutput> =
        cache.resource(Audience.SignedIn, maxAge = kotlin.time.Duration.ZERO) { session ->
            api.ask(session) { people.seeTalk(SeeTalkInput(session!!.person)) }.data
        }

    /** By the subject's id in their class. */
    fun subject(id: String): Resource<OpenMySubjectOutput> = subjectPages[id]

    /** What comes after an activity of their path. Empty for work that's on none. */
    fun nextStop(assignmentId: String): Resource<SeeNextStopOutput> = nextStops[assignmentId]

    fun testResult(assignmentId: String): Resource<SeeOwnTestOutput> = testResults[assignmentId]

    /** Whoever of the class gets to a lesson first opens it for everyone. Answers with the assignment it opened as. */
    suspend fun openLesson(lesson: DayItemOpensClassSubjectIdCourseIdLessonId): MutationResult<String> =
        cache.mutate(work) { session ->
            val sent = OpenNextLessonInput(lesson.classSubjectId.id(), lesson.courseId.id(), lesson.lessonId.id())
            api
                .ask(session) { learning.openNextLesson(sent, UUID.randomUUID()) }
                .data.assignmentId
                .toString()
        }

    /** The one they have for a finished course, or a new one when the course's end was missed. Answers with its code. */
    suspend fun takeCertificate(
        classSubjectId: String,
        courseId: UUID,
    ): MutationResult<String> =
        cache.mutate(work) { session ->
            val sent = TakeCertificateInput(classSubjectId = classSubjectId.id(), courseId = courseId)
            api.ask(session) { learning.takeCertificate(sent, UUID.randomUUID()) }.data.code
        }

    suspend fun pickBuddy(buddy: StudentBuddy): MutationResult<StudentBuddy> =
        cache.mutate { session ->
            api.ask(session) { learning.pickBuddy(PickBuddyInput(buddy, session.person), UUID.randomUUID()) }.data.buddy
        }

    private val signs = mutableMapOf<UUID, Boolean>()
    private val mathSubjects = mutableSetOf<UUID>()

    /** Signs their lessons, or stops, on any device of theirs. */
    suspend fun switchSigning(
        signing: Signing,
        isOn: Boolean,
    ): MutationResult<SwitchSigningOutput> =
        cache.mutate { session ->
            val sent = SwitchSigningInput(classSubjectId = signing.classSubjectId, isOn = isOn, personId = signing.personId)
            api.ask(session) { learning.switchSigning(sent, UUID.randomUUID()) }.data.also {
                signs[signing.personId] = it.isOn
                if (it.isMath) mathSubjects += signing.classSubjectId
            }
        }

    /** [read] as they have it now: a page read before they switched it still says what it was. */
    fun latestSigning(read: Signing): Signing {
        val isOn = signs[read.personId] ?: return read
        return read.copy(isOn = isOn, isMath = isOn && (read.isMath || read.classSubjectId in mathSubjects))
    }

    /** One press, with no reason asked. The page then says who knows. */
    suspend fun askForPerson(helperId: String): MutationResult<Unit> =
        cache.mutate { session ->
            api.ask(
                session,
            ) { asks.askForPerson(AskForPersonInput(personId = session.person, helperId = helperId.id()), UUID.randomUUID()) }
            talk.invalidate()
        }

    private fun String.id(): UUID = UUID.fromString(this)
}

/** A student's and a family's session is one person's at one school. */
val AuthenticatedSession.person: UUID get() = UUID.fromString(accountId)

/** The same answer for what isn't there and what isn't theirs. */
fun notThere(): Nothing = throw ApiException(ApiError.NotFound, status = 404)
