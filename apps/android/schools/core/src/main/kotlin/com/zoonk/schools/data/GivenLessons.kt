package com.zoonk.schools.data

import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.Resource
import com.zoonk.android.feature.maps.BaseMaps
import com.zoonk.android.feature.maps.prepareFor
import com.zoonk.android.feature.player.LessonPlaceSaves
import com.zoonk.android.feature.player.drawing.Drawing
import com.zoonk.android.feature.player.model.PlayableLesson
import com.zoonk.android.feature.player.model.toLessonSteps
import com.zoonk.android.feature.player.model.withIdeas
import com.zoonk.api.models.LessonClockInput
import com.zoonk.api.models.LessonIcon
import com.zoonk.api.models.LessonPlaceInput
import com.zoonk.api.models.LessonStepCheckInput
import com.zoonk.api.models.LessonStepCheckResult
import com.zoonk.schools.api.models.AskWhyWrongInput
import com.zoonk.schools.api.models.CheckLessonAnswerInput
import com.zoonk.schools.api.models.FinishLessonInput
import com.zoonk.schools.api.models.FinishLessonOutputFinished
import com.zoonk.schools.api.models.GivenLessonRun
import com.zoonk.schools.api.models.KeepLessonPlaceInput
import com.zoonk.schools.api.models.KeptLesson
import com.zoonk.schools.api.models.SeeGivenLessonInput
import com.zoonk.schools.api.models.SeeGivenWorkInput
import com.zoonk.schools.api.models.SeeNextLessonInput
import com.zoonk.schools.api.models.Signing
import com.zoonk.schools.api.models.StartLessonInput
import com.zoonk.schools.api.models.StartLessonOutput
import com.zoonk.schools.api.models.TakeCertificateInput
import com.zoonk.schools.api.models.TakeCertificateOutput
import java.util.UUID

/** A lesson a class was given, as one student has it, with where they stopped. */
data class GivenLesson(
    val assignmentId: UUID,
    val classSubjectId: UUID,
    /** Null for a lesson given by itself, which has no next one. */
    val courseId: UUID?,
    val version: Long,
    /** Whether a model may explain this student's answers. */
    val isAiOn: Boolean,
    /** Whether a line this student says aloud may be heard and checked. */
    val isHeard: Boolean,
    val lesson: PlayableLesson,
    /** What signs it, where the place has something that does. */
    val signing: Signing? = null,
) {
    val lessonId: UUID get() = UUID.fromString(lesson.id)

    /** The lesson at the version it was given and the work it was given in, which what a phone keeps of it is named by. */
    val key: String get() = "${lesson.id}@$version@$assignmentId"
}

/** What comes after a lesson: the subject's next one or, after the last, the certificate. */
data class LessonAfter(
    val finished: FinishLessonOutputFinished,
    /** How far the class is this week, from 0 to 1, with this lesson in it. */
    val goal: Float? = null,
    val next: NextLesson? = null,
    val certificate: TakeCertificateOutput? = null,
)

data class NextLesson(
    val id: UUID,
    val title: String,
    val picture: LessonIcon?,
)

/** What a school's lesson asks of the API. */
interface GivenLessonApi {
    suspend fun lesson(
        session: AuthenticatedSession,
        assignmentId: UUID,
    ): GivenLesson

    suspend fun start(
        session: AuthenticatedSession,
        given: GivenLesson,
    ): StartLessonOutput

    suspend fun check(
        session: AuthenticatedSession,
        stepId: UUID,
        input: LessonStepCheckInput,
    ): LessonStepCheckResult

    suspend fun why(
        session: AuthenticatedSession,
        stepId: UUID,
        workId: UUID,
    ): String

    suspend fun clock(
        session: AuthenticatedSession,
        input: LessonClockInput,
    ): KeptLesson.Status

    /** [key] is [GivenLesson.key], since a place may be sent after the app was closed. */
    suspend fun place(
        session: AuthenticatedSession,
        key: String,
        input: LessonPlaceInput,
    )

    /** Null when an answer they gave never arrived. */
    suspend fun finish(
        session: AuthenticatedSession,
        given: GivenLesson,
        workId: UUID,
        skippedWriting: List<UUID>,
        /** Screens this app couldn't show, which came after it was built. */
        unplayable: List<UUID>,
    ): LessonAfter?
}

class LiveGivenLessonApi(
    private val api: SchoolsClients,
    private val maps: BaseMaps,
) : GivenLessonApi {
    override suspend fun lesson(
        session: AuthenticatedSession,
        assignmentId: UUID,
    ): GivenLesson {
        val work = api.ask(session) { learning.seeGivenWork(SeeGivenWorkInput(assignmentId)) }.data
        val which = work.lesson ?: notThere()
        val sent = SeeGivenLessonInput(assignmentId = assignmentId, lessonId = which.lessonId, version = which.version)
        val given = maps.prepareFor(api.ask(session) { learning.seeGivenLesson(sent) }.data).given ?: notThere()
        return GivenLesson(
            assignmentId = assignmentId,
            classSubjectId = work.classSubjectId,
            courseId = work.courseId,
            version = which.version,
            isAiOn = given.isAiOn,
            isHeard = given.isHeard,
            lesson = given.lesson.playable(given.run),
            signing = given.signing,
        )
    }

    override suspend fun start(
        session: AuthenticatedSession,
        given: GivenLesson,
    ): StartLessonOutput {
        val sent = StartLessonInput(assignmentId = given.assignmentId, lessonId = given.lessonId, version = given.version)
        return api.ask(session) { learning.startLesson(sent, UUID.randomUUID()) }.data
    }

    override suspend fun check(
        session: AuthenticatedSession,
        stepId: UUID,
        input: LessonStepCheckInput,
    ): LessonStepCheckResult {
        val sent =
            CheckLessonAnswerInput(
                answer = input.answer,
                attemptId = input.attemptId ?: UUID.randomUUID(),
                durationMs = input.durationMs,
                retryRound = input.retryRound,
                stepId = stepId,
                usedHelp = input.usedHelp,
                workId = input.runId,
            )
        return api.askSlowly(session) { tasks.checkLessonAnswer(sent) }.data.result
    }

    override suspend fun why(
        session: AuthenticatedSession,
        stepId: UUID,
        workId: UUID,
    ): String =
        api.askSlowly(session) { tasks.askWhyWrong(AskWhyWrongInput(stepId = stepId, workId = workId)) }.data.explanation
            ?: throw ApiException(ApiError.Unavailable)

    override suspend fun clock(
        session: AuthenticatedSession,
        input: LessonClockInput,
    ): KeptLesson.Status = api.ask(session) { learning.keepLessonClock(input) }.data.status

    override suspend fun place(
        session: AuthenticatedSession,
        key: String,
        input: LessonPlaceInput,
    ) {
        val (lessonId, version) = key.split('@')
        val sent = KeepLessonPlaceInput(input.runId, UUID.fromString(lessonId), version.toLong(), input.place)
        try {
            api.ask(session) { learning.keepLessonPlace(sent) }
        } catch (e: ApiException) {
            // A place in work that's closed is nobody's anymore, so it isn't sent again.
            if (e.reason == null) throw e
        }
    }

    override suspend fun finish(
        session: AuthenticatedSession,
        given: GivenLesson,
        workId: UUID,
        skippedWriting: List<UUID>,
        unplayable: List<UUID>,
    ): LessonAfter? {
        val sent =
            FinishLessonInput(
                lessonId = given.lessonId,
                version = given.version,
                workId = workId,
                skippedWritingStepIds = skippedWriting.takeIf { it.isNotEmpty() },
                unplayableStepIds = unplayable.takeIf { it.isNotEmpty() },
            )
        val saved = api.ask(session) { learning.finishLesson(sent, UUID.randomUUID()) }.data
        val finished = saved.finished ?: return null
        return LessonAfter(finished, saved.goal?.share?.toFloat()).after(session, given)
    }

    /** The lesson is saved either way: what comes next can fail and only then goes unsaid. */
    private suspend fun LessonAfter.after(
        session: AuthenticatedSession,
        given: GivenLesson,
    ): LessonAfter {
        val course = given.courseId ?: return this
        return try {
            val next = api.ask(session) { learning.seeNextLesson(SeeNextLessonInput(given.classSubjectId, course)) }.data.lesson
            if (next != null) {
                copy(next = NextLesson(next.id, next.title, next.picture))
            } else {
                val sent = TakeCertificateInput(given.classSubjectId, course)
                copy(certificate = api.ask(session) { learning.takeCertificate(sent, UUID.randomUUID()) }.data)
            }
        } catch (_: ApiException) {
            this
        }
    }
}

private fun com.zoonk.schools.api.models.PlayableLesson.playable(run: GivenLessonRun?): PlayableLesson {
    val drawn = drawing?.let(Drawing::read)
    return PlayableLesson(
        id = id.toString(),
        title = title,
        description = description,
        language = language,
        targetLanguage = targetLanguage,
        chapterId = chapter?.id?.toString(),
        steps = steps.toLessonSteps(title, drawn, drawn?.icons ?: icons.orEmpty()),
        map = summary.withIdeas(),
        tutorSuggestions = emptyList(),
        resume = run?.answers.orEmpty(),
        appliedFigures = appliedFigures.orEmpty(),
        place = run?.place,
        drawing = drawn,
    )
}

/** A student's lessons, by their assignment, and where they stopped in each. */
class GivenLessonStore(
    val api: GivenLessonApi,
    cache: AppCache,
) {
    val places = LessonPlaceSaves(api::place, cache)

    private val lessons =
        cache.keyed<String, GivenLesson>(Audience.SignedIn, setOf(SchoolDomain.OwnWork)) { session, assignmentId ->
            api.lesson(session!!, UUID.fromString(assignmentId))
        }

    fun lesson(assignmentId: String): Resource<GivenLesson> = lessons[assignmentId]
}
