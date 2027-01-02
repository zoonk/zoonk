package com.zoonk.schools.data

import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Resource
import com.zoonk.android.data.recode
import com.zoonk.android.feature.maps.BaseMaps
import com.zoonk.android.feature.maps.prepareFor
import com.zoonk.schools.api.models.AddToPathInput
import com.zoonk.schools.api.models.AskForStopsInput
import com.zoonk.schools.api.models.GivePathsInput
import com.zoonk.schools.api.models.GivePathsOutput
import com.zoonk.schools.api.models.OpenPathsInput
import com.zoonk.schools.api.models.OpenPathsOutput
import com.zoonk.schools.api.models.PracticeQuestionWithAnswer
import com.zoonk.schools.api.models.SeeClassPathsInput
import com.zoonk.schools.api.models.SeeClassPathsOutput
import com.zoonk.schools.api.models.SeePracticeQuestionsInput
import com.zoonk.schools.api.models.SeeStudentSkillInput
import com.zoonk.schools.api.models.SeeStudentSkillOutput
import com.zoonk.schools.api.models.SeeStudentWorkInput
import com.zoonk.schools.api.models.SeeStudentWorkOutput
import com.zoonk.schools.api.models.TakeBackWorkInput
import kotlinx.serialization.Serializable
import java.util.UUID

/** Which learning paths to look at: everybody's of a class who needs a hand, or these students', for one skill when it's said. */
@Serializable
data class PathsAsked(
    val classId: String,
    val classSubjectId: String? = null,
    val personIds: List<String> = emptyList(),
    val skillId: String? = null,
)

/** What learning paths ask of the school. */
interface PathsApi {
    suspend fun ofClass(
        session: AuthenticatedSession,
        classId: String,
    ): SeeClassPathsOutput

    /** Null for a class that isn't there, or isn't theirs. */
    suspend fun toGive(
        session: AuthenticatedSession,
        asked: PathsAsked,
    ): OpenPathsOutput?

    suspend fun questions(
        session: AuthenticatedSession,
        classSubjectId: String,
        itemIds: List<String>,
    ): List<QuestionWithAnswer>

    suspend fun work(
        session: AuthenticatedSession,
        personId: String,
    ): SeeStudentWorkOutput

    /** Null for a skill they were never asked about, or that isn't this teacher's to see. */
    suspend fun skill(
        session: AuthenticatedSession,
        personId: String,
        skillId: String,
    ): SeeStudentSkillOutput?

    /** Has what some paths are missing written. */
    suspend fun make(
        session: AuthenticatedSession,
        missing: AskForStopsInput,
    )

    suspend fun give(
        session: AuthenticatedSession,
        paths: GivePathsInput,
        key: UUID,
    ): GivePathsOutput

    suspend fun add(
        session: AuthenticatedSession,
        added: AddToPathInput,
        key: UUID,
    )

    /** False when its student opened it first, and then it stays. */
    suspend fun takeOut(
        session: AuthenticatedSession,
        assignmentId: String,
    ): Boolean
}

class LivePathsApi(
    private val api: SchoolsClients,
    private val maps: BaseMaps,
) : PathsApi {
    override suspend fun ofClass(
        session: AuthenticatedSession,
        classId: String,
    ) = api.ask(session) { learning.seeClassPaths(SeeClassPathsInput(classId.id())) }.data

    override suspend fun toGive(
        session: AuthenticatedSession,
        asked: PathsAsked,
    ): OpenPathsOutput? {
        val sent =
            OpenPathsInput(
                classId = asked.classId.id(),
                classSubjectId = asked.classSubjectId?.id(),
                personIds = asked.personIds.map { it.id() }.takeIf { it.isNotEmpty() },
                skillId = asked.skillId?.id(),
            )
        return api.ask(session) { tasks.openPaths(sent) }.data
    }

    override suspend fun questions(
        session: AuthenticatedSession,
        classSubjectId: String,
        itemIds: List<String>,
    ): List<QuestionWithAnswer> {
        val sent = SeePracticeQuestionsInput(classSubjectId = classSubjectId.id(), itemIds = itemIds.map { it.id() })
        val read = maps.prepareFor(api.ask(session) { work.seePracticeQuestions(sent) }.data)
        return read.map { it.recode<PracticeQuestionWithAnswer, QuestionWithAnswer>() }
    }

    override suspend fun work(
        session: AuthenticatedSession,
        personId: String,
    ) = api.ask(session) { learning.seeStudentWork(SeeStudentWorkInput(personId.id())) }.data

    override suspend fun skill(
        session: AuthenticatedSession,
        personId: String,
        skillId: String,
    ): SeeStudentSkillOutput? {
        val sent = SeeStudentSkillInput(personId = personId.id(), skillId = skillId.id())
        return api.ask(session) { learning.seeStudentSkill(sent) }.data
    }

    override suspend fun make(
        session: AuthenticatedSession,
        missing: AskForStopsInput,
    ) {
        api.ask(session) { tasks.askForStops(missing) }
    }

    override suspend fun give(
        session: AuthenticatedSession,
        paths: GivePathsInput,
        key: UUID,
    ) = api.ask(session) { work.givePaths(paths, key) }.data

    override suspend fun add(
        session: AuthenticatedSession,
        added: AddToPathInput,
        key: UUID,
    ) {
        api.ask(session) { work.addToPath(added, key) }
    }

    override suspend fun takeOut(
        session: AuthenticatedSession,
        assignmentId: String,
    ): Boolean {
        val sent = TakeBackWorkInput(assignmentId.id())
        return api.ask(session) { work.takeBackWork(sent, UUID.randomUUID()) }.data.takenBack
    }

    private fun String.id(): UUID = UUID.fromString(this)
}

/** The learning paths of a class's students: who needs one, what it would be, and how far along each of them is. */
class PathsStore(
    private val api: PathsApi,
    private val cache: AppCache,
) {
    private data class SkillAsked(
        val personId: String,
        val skillId: String,
    )

    private data class StopAsked(
        val classSubjectId: String,
        val itemIds: List<String>,
    )

    private val about = setOf(SchoolDomain.Students)
    private val given = setOf(SchoolDomain.Classes, SchoolDomain.Students, SchoolDomain.Work)

    private val classes =
        cache.keyed<String, SeeClassPathsOutput>(Audience.SignedIn, about) { session, classId -> api.ofClass(session!!, classId) }
    private val toGive =
        cache.keyed<PathsAsked, OpenPathsOutput>(Audience.SignedIn, about) { session, asked ->
            api.toGive(session!!, asked) ?: notThere()
        }
    private val questions =
        cache.keyed<StopAsked, List<QuestionWithAnswer>>(Audience.SignedIn) { session, stop ->
            api.questions(session!!, stop.classSubjectId, stop.itemIds)
        }
    private val works =
        cache.keyed<String, SeeStudentWorkOutput>(Audience.SignedIn, about) { session, personId -> api.work(session!!, personId) }
    private val skills =
        cache.keyed<SkillAsked, SeeStudentSkillOutput>(Audience.SignedIn, about) { session, asked ->
            api.skill(session!!, asked.personId, asked.skillId) ?: notThere()
        }

    /** Who of a class needs a hand and has no path, and how far along everybody else's is. */
    fun ofClass(classId: String): Resource<SeeClassPathsOutput> = classes[classId]

    fun toGive(asked: PathsAsked): Resource<OpenPathsOutput> = toGive[asked]

    /** What a practice would ask, with its answers. */
    fun questions(
        classSubjectId: String,
        itemIds: List<String>,
    ): Resource<List<QuestionWithAnswer>> = questions[StopAsked(classSubjectId, itemIds)]

    /** The paths a student is on and what they did. */
    fun work(personId: String): Resource<SeeStudentWorkOutput> = works[personId]

    /** What a student said the last times they were asked about a skill. */
    fun skill(
        personId: String,
        skillId: String,
    ): Resource<SeeStudentSkillOutput> = skills[SkillAsked(personId, skillId)]

    /** Whoever asked reads again what's being made. */
    suspend fun make(missing: AskForStopsInput): MutationResult<Unit> = cache.mutate { api.make(it, missing) }

    /** The same [key] gives one path, however often it's sent. */
    suspend fun give(
        paths: GivePathsInput,
        key: UUID,
    ): MutationResult<GivePathsOutput> = cache.mutate(given) { api.give(it, paths, key) }

    /** One more activity at the end of a path. */
    suspend fun add(
        added: AddToPathInput,
        key: UUID,
    ): MutationResult<Unit> = cache.mutate(given) { api.add(it, added, key) }

    /** They're on another path by now, or it changed: what's on screen is read again. */
    fun lookAgain() = cache.invalidate(about)

    suspend fun takeOut(assignmentId: String): MutationResult<Boolean> = cache.mutate(given) { api.takeOut(it, assignmentId) }
}
