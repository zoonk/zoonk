package com.zoonk.android.feature.mock.runner

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.DraftHandle
import com.zoonk.android.data.DraftStore
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Resource
import com.zoonk.android.data.ShownFailure
import com.zoonk.android.data.Written
import com.zoonk.android.data.apiRefusal
import com.zoonk.android.data.perform
import com.zoonk.android.data.performWritten
import com.zoonk.android.data.recode
import com.zoonk.android.data.withBearer
import com.zoonk.android.feature.maps.BaseMaps
import com.zoonk.android.feature.maps.prepareFor
import com.zoonk.android.feature.plan.PlanStore
import com.zoonk.android.feature.questions.Answer
import com.zoonk.api.encodeWithKnownEnums
import com.zoonk.api.models.MockAnswer
import com.zoonk.api.models.MockAnswerInput
import com.zoonk.api.models.MockExam
import com.zoonk.api.models.MockExamCurrent
import com.zoonk.api.models.MockPlanOfferInput
import com.zoonk.api.models.MockPlanOfferResult
import com.zoonk.api.models.MockPlayInput
import com.zoonk.api.models.MockTimeZoneInput
import com.zoonk.api.models.OnboardingMissions
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.withContext
import kotlinx.serialization.builtins.ListSerializer
import okhttp3.Request
import retrofit2.Response
import java.io.File
import java.io.IOException
import java.util.UUID

/** What a mock answer's save came to: kept, or refused (time up, a locked answer); a failure to reach the server throws. */
enum class SaveOutcome { Stored, Refused }

/** A play the server counted, or none left (another device used the last one). */
sealed interface PlayOutcome {
    data class Counted(
        val played: Int,
    ) : PlayOutcome

    data object UsedUp : PlayOutcome
}

interface MockRunApi {
    /** Null once it's gone. */
    suspend fun mock(
        session: AuthenticatedSession,
        blockId: String,
    ): MockExam?

    suspend fun save(
        session: AuthenticatedSession,
        blockId: String,
        draft: MockDraft,
    ): SaveOutcome

    /** The mock as the hand-in left it; null when another device already took the step. */
    suspend fun submitSection(
        session: AuthenticatedSession,
        blockId: String,
        section: Int,
        timeZone: String,
    ): HandedIn?

    suspend fun endBreak(
        session: AuthenticatedSession,
        blockId: String,
    )

    suspend fun play(
        session: AuthenticatedSession,
        blockId: String,
        setId: String,
    ): PlayOutcome

    /** The run writing the speaking paper when it isn't written yet; null once the part started. */
    suspend fun startSpeaking(
        session: AuthenticatedSession,
        blockId: String,
    ): String?

    /** The mock as the hand-in left it; null when another device already took the step. */
    suspend fun finish(
        session: AuthenticatedSession,
        blockId: String,
        timeZone: String,
    ): HandedIn?

    /** The sitting's one admission covers every answer, so grading is never refused for the day. */
    suspend fun gradeEssays(
        session: AuthenticatedSession,
        blockId: String,
        timeZone: String,
    )

    suspend fun adapt(
        session: AuthenticatedSession,
        blockId: String,
        offer: MockPlanOfferInput.Offer,
        timeZone: String,
    ): MockPlanOfferResult

    /** The finished mock as the API's download, saved as it came under the name the API gives it. */
    suspend fun export(
        session: AuthenticatedSession,
        blockId: String,
    ): File
}

/** [exports] is the cache folder the app's file provider shares a mock's download from. */
class LiveMockRunApi(
    private val api: ApiClients,
    private val maps: BaseMaps,
    private val exports: File,
) : MockRunApi {
    override suspend fun mock(
        session: AuthenticatedSession,
        blockId: String,
    ) = try {
        maps.prepareFor(perform { api.clients(session).exams.getMock(UUID.fromString(blockId)) })
    } catch (e: ApiException) {
        if (e.error == ApiError.NotFound) null else throw e
    }

    override suspend fun save(
        session: AuthenticatedSession,
        blockId: String,
        draft: MockDraft,
    ): SaveOutcome =
        try {
            perform {
                api.clients(session).exams.saveMockAnswer(
                    UUID.fromString(blockId),
                    MockAnswerInput(
                        answer = draft.answer?.recode<Answer, MockAnswer>(),
                        durationMs = draft.durationMs,
                        flagged = draft.unsure,
                        itemId = UUID.fromString(draft.itemId),
                        edit = draft.edit?.recode(),
                    ),
                )
            }
            SaveOutcome.Stored
        } catch (e: ApiException) {
            // The server won't keep it (time's up, the answer is locked): sending it again changes nothing. A 404 isn't
            // a refusal: as on main, the answer stays on the device and goes again, as when signed out.
            if (e.error == ApiError.Unavailable && e.status in REFUSALS) SaveOutcome.Refused else throw e
        }

    override suspend fun submitSection(
        session: AuthenticatedSession,
        blockId: String,
        section: Int,
        timeZone: String,
    ) = stepping { api.clients(session).exams.submitMockSection(UUID.fromString(blockId), section.toLong(), MockTimeZoneInput(timeZone)) }
        ?.let { HandedIn(maps.prepareFor(it.mock), it.onboardingMissions) }

    override suspend fun endBreak(
        session: AuthenticatedSession,
        blockId: String,
    ) {
        stepping { api.clients(session).exams.endMockBreak(UUID.fromString(blockId)) }
    }

    override suspend fun play(
        session: AuthenticatedSession,
        blockId: String,
        setId: String,
    ): PlayOutcome =
        try {
            PlayOutcome.Counted(
                perform {
                    api.clients(session).exams.recordMockPlay(UUID.fromString(blockId), MockPlayInput(UUID.fromString(setId)))
                }.played.toInt(),
            )
        } catch (e: ApiException) {
            if (e.code == PLAYS_USED) PlayOutcome.UsedUp else throw e
        }

    override suspend fun startSpeaking(
        session: AuthenticatedSession,
        blockId: String,
    ): String? =
        (performWritten { api.clients(session).exams.startMockSpeaking(UUID.fromString(blockId)) } as? Written.Writing)?.generationId

    override suspend fun finish(
        session: AuthenticatedSession,
        blockId: String,
        timeZone: String,
    ) = stepping { api.clients(session).exams.finishMock(UUID.fromString(blockId), MockTimeZoneInput(timeZone)) }
        ?.let { HandedIn(maps.prepareFor(it.mock), it.onboardingMissions) }

    override suspend fun gradeEssays(
        session: AuthenticatedSession,
        blockId: String,
        timeZone: String,
    ) {
        perform { api.streamingClients(session).exams.gradeMockEssays(UUID.fromString(blockId), MockTimeZoneInput(timeZone)) }
    }

    override suspend fun adapt(
        session: AuthenticatedSession,
        blockId: String,
        offer: MockPlanOfferInput.Offer,
        timeZone: String,
    ): MockPlanOfferResult =
        perform { api.clients(session).exams.adaptPlanFromMock(UUID.fromString(blockId), MockPlanOfferInput(offer, timeZone)) }

    override suspend fun export(
        session: AuthenticatedSession,
        blockId: String,
    ): File {
        val url =
            api.baseUrl
                .newBuilder()
                .addPathSegments("mocks")
                .addPathSegment(blockId)
                .addPathSegment("export")
                .build()
        return withContext(Dispatchers.IO) {
            try {
                api.http.withBearer(session.bearerToken).newCall(Request.Builder().url(url).build()).execute().use { response ->
                    if (!response.isSuccessful) throw apiRefusal(response.code) { response.body.string() }
                    exports.mkdirs()
                    val file = File(exports, exportName(response.header("Content-Disposition")))
                    val partial = File.createTempFile("export", ".part", exports)
                    try {
                        partial.outputStream().use { response.body.byteStream().copyTo(it) }
                        if (!partial.renameTo(file)) throw ApiException(ApiError.Unavailable)
                    } finally {
                        partial.delete()
                    }
                    file
                }
            } catch (_: IOException) {
                throw ApiException(ApiError.Network)
            }
        }
    }

    /** A step another device already took (409) leaves the mock as it stands, which a read then shows. */
    private suspend inline fun <reified T> stepping(noinline call: suspend () -> Response<T>): T? =
        try {
            perform(call)
        } catch (e: ApiException) {
            if (e.status != CONFLICT) throw e
            null
        }

    private companion object {
        val FILE_NAME = Regex("filename=\"([^\"/\\\\]+)\"")

        /** Main's fallback when the answer names no file. */
        const val EXPORT_NAME = "zoonk-mock.md"

        fun exportName(disposition: String?): String =
            disposition
                ?.let { FILE_NAME.find(it)?.groupValues?.get(1) }
                ?.takeUnless { it.isBlank() || it.startsWith(".") }
                ?: EXPORT_NAME

        const val CONFLICT = 409
        val REFUSALS = setOf(400, CONFLICT, 422)
        const val PLAYS_USED = "MOCK_PLAYS_USED"
    }
}

/** The mock as the server has it and the answers this device hasn't sent yet: a runner starts from both. */
data class OpenedMock(
    val view: MockExam,
    val unsent: List<MockDraft>,
)

/** The mock as a hand-in left it, and the onboarding missions that hand-in finished. */
class HandedIn(
    val mock: MockExam,
    val missions: OnboardingMissions?,
)

/** A running mock's reads and writes; its unsent answers wait on the device until the server has them. */
class MockRunStore(
    private val api: MockRunApi,
    private val cache: AppCache,
    private val drafts: DraftStore,
    val timeZone: () -> String,
) {
    /** Each opening reads the mock again, as main's page does, so a runner never starts from a read older than its saves. */
    fun open(blockId: String): Resource<OpenedMock> =
        cache.resource(Audience.SignedIn) { session ->
            session ?: return@resource null
            val view = readMock(session, blockId) ?: return@resource null
            OpenedMock(view, unsent(session, blockId).value.first().orEmpty())
        }

    private suspend fun readMock(
        session: AuthenticatedSession,
        blockId: String,
    ): MockExam? = api.mock(session, blockId)?.let(::known)

    /** A section this app can't draw is a failure to show, never a question drawn wrong. */
    private fun known(mock: MockExam): MockExam {
        val current = mock.current
        if (current != null && encodeWithKnownEnums(MockExamCurrent.serializer(), current) == null) {
            throw ApiException(ApiError.Unavailable)
        }
        return mock
    }

    fun unsent(
        session: AuthenticatedSession,
        blockId: String,
    ): DraftHandle<List<MockDraft>> = drafts.open(session, "mock:$blockId", ListSerializer(MockDraft.serializer()))

    /** The app's, so answers still waiting when the mock's screen goes are sent too. */
    val saveScope get() = cache.scope

    suspend fun save(
        blockId: String,
        draft: MockDraft,
    ): MutationResult<SaveOutcome> = cache.mutate(shows = ShownFailure.AnswersNotSent) { api.save(it, blockId, draft) }

    suspend fun play(
        blockId: String,
        setId: String,
    ): MutationResult<PlayOutcome> = cache.request { api.play(it, blockId, setId) }

    /** Each step answers with where the mock stands. Handing in the last section grades it. */
    suspend fun submitSection(
        blockId: String,
        section: Int,
    ): MutationResult<MockExam?> = step(blockId, FINISHING) { handedIn(blockId, api.submitSection(it, blockId, section, timeZone())) }

    /** Ending a break answers with nothing, so the mock is read again. */
    suspend fun endBreak(blockId: String): MutationResult<MockExam?> =
        step(blockId, FINISHING) {
            api.endBreak(it, blockId)
            null
        }

    /** The mock read again once the part started, or the run writing its paper first. */
    suspend fun startSpeaking(blockId: String): MutationResult<Written<MockExam?>> =
        cache.request { session ->
            api.startSpeaking(session, blockId)?.let { Written.Writing(it) }
                ?: Written.Ready(readMock(session, blockId))
        }

    suspend fun finish(blockId: String): MutationResult<MockExam?> =
        step(blockId, FINISHING) {
            handedIn(blockId, api.finish(it, blockId, timeZone()))
        }

    private val earned = mutableMapOf<String, OnboardingMissions>()

    /** The onboarding missions this device's hand-ins of [blockId] finished, for its result's story. */
    fun earnedMissions(blockId: String): OnboardingMissions? = earned[blockId]

    private fun handedIn(
        blockId: String,
        handedIn: HandedIn?,
    ): MockExam? {
        handedIn?.missions?.takeIf { it.finished.isNotEmpty() }?.let { earned[blockId] = it }
        return handedIn?.mock
    }

    fun gradesReceived() = cache.invalidate(setOf(DataDomain.LearnerModel))

    /** What a handed-in mock earned is recorded a moment after its hand-in, moving what a finish moves. */
    fun settled() = cache.invalidate(FINISHING)

    /** Grading writes the essays' grades and records them as the learner's answers. */
    suspend fun gradeEssays(blockId: String): MutationResult<MockExam?> =
        cache.mutate(invalidating = setOf(DataDomain.LearnerModel)) { session ->
            api.gradeEssays(session, blockId, timeZone())
            readMock(session, blockId)
        }

    /** One of the result's plan offers, only on the learner's yes: it changes the plan as any plan edit does. */
    suspend fun adapt(
        blockId: String,
        offer: MockPlanOfferInput.Offer,
    ): MutationResult<MockPlanOfferResult> =
        cache.mutate(invalidating = PlanStore.WRITE_DOMAINS) { api.adapt(it, blockId, offer, timeZone()) }

    /** The finished mock as a file for the learner's own tools: a read, so it writes nothing on the server. */
    suspend fun export(blockId: String): MutationResult<File> = cache.request(shows = null) { api.export(it, blockId) }

    /** [write] answers with the mock as it left it, or null for a read of it. */
    private suspend fun step(
        blockId: String,
        invalidating: Set<DataDomain> = emptySet(),
        write: suspend (AuthenticatedSession) -> MockExam?,
    ): MutationResult<MockExam?> =
        cache.mutate(invalidating) { session ->
            write(session)?.let(::known) ?: readMock(session, blockId)
        }

    private companion object {
        /** A graded mock (its last section handed in, finished, or its break ending on a mock out of time) completes its block in the day's session, moves progress and the learner model, and can bring lessons back into the plan. */
        val FINISHING = setOf(DataDomain.Goals, DataDomain.LearnerModel, DataDomain.UserProgress, DataDomain.UserSession)
    }
}
