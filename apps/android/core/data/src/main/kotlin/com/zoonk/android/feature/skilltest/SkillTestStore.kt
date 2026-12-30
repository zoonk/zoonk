package com.zoonk.android.feature.skilltest

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Written
import com.zoonk.android.data.perform
import com.zoonk.android.data.performWritten
import com.zoonk.android.data.recode
import com.zoonk.android.feature.maps.BaseMaps
import com.zoonk.android.feature.maps.prepareFor
import com.zoonk.android.feature.questions.Answer
import com.zoonk.android.feature.questions.requireAskable
import com.zoonk.android.ui.components.Limit
import com.zoonk.api.models.QuestionAnswer
import com.zoonk.api.models.SkillTest
import com.zoonk.api.models.SkillTestAnswer
import com.zoonk.api.models.SkillTestOptions
import com.zoonk.api.models.SkillTestStart
import com.zoonk.api.models.SkillTestText
import com.zoonk.api.models.TrueFalseLabels
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import java.util.UUID

/** Whose levels to list, with the names of courses in [language], the app's. */
data class SkillTestQuery(
    val language: String,
    val courseId: UUID? = null,
    val targetLanguage: String? = null,
    val skillId: UUID? = null,
)

interface SkillTestApi {
    suspend fun options(
        session: AuthenticatedSession,
        query: SkillTestQuery,
    ): SkillTestOptions

    suspend fun start(
        session: AuthenticatedSession,
        input: SkillTestStart,
    ): Written<SkillTest>

    suspend fun sitting(
        session: AuthenticatedSession,
        id: UUID,
    ): SkillTest

    suspend fun answer(
        session: AuthenticatedSession,
        id: UUID,
        input: SkillTestAnswer,
    ): SkillTest

    suspend fun text(
        session: AuthenticatedSession,
        id: UUID,
        input: SkillTestText,
    ): SkillTest

    /** Hands in the call, which our server heard for itself. */
    suspend fun talk(
        session: AuthenticatedSession,
        id: UUID,
    ): SkillTest

    suspend fun resume(
        session: AuthenticatedSession,
        id: UUID,
    ): SkillTest

    suspend fun finish(
        session: AuthenticatedSession,
        id: UUID,
    ): SkillTest
}

class LiveSkillTestApi(
    private val api: ApiClients,
    private val maps: BaseMaps,
) : SkillTestApi {
    private fun learner(session: AuthenticatedSession) = api.clients(session).learner

    override suspend fun options(
        session: AuthenticatedSession,
        query: SkillTestQuery,
    ) = perform {
        learner(session).listSkillTests(
            language = query.language,
            courseId = query.courseId,
            skillId = query.skillId,
            targetLanguage = query.targetLanguage,
        )
    }

    override suspend fun start(
        session: AuthenticatedSession,
        input: SkillTestStart,
    ) = performWritten { learner(session).startSkillTest(input) }

    override suspend fun sitting(
        session: AuthenticatedSession,
        id: UUID,
    ) = sitting { learner(session).getSkillTest(id) }

    override suspend fun answer(
        session: AuthenticatedSession,
        id: UUID,
        input: SkillTestAnswer,
    ) = sitting { learner(session).answerSkillTest(id, input) }

    override suspend fun text(
        session: AuthenticatedSession,
        id: UUID,
        input: SkillTestText,
    ) = sitting { learner(session).submitSkillTestText(id, input) }

    override suspend fun talk(
        session: AuthenticatedSession,
        id: UUID,
    ) = sitting { learner(session).submitSkillTestTalk(id) }

    override suspend fun resume(
        session: AuthenticatedSession,
        id: UUID,
    ) = sitting { learner(session).resumeSkillTest(id) }

    override suspend fun finish(
        session: AuthenticatedSession,
        id: UUID,
    ) = sitting { learner(session).finishSkillTest(id) }

    /** With the maps its next question draws, and only one this build can ask. */
    private suspend fun sitting(call: suspend () -> retrofit2.Response<SkillTest>): SkillTest {
        val test = perform(call)
        requireAskable(listOfNotNull(test.next), TrueFalseLabels.TRUE_FALSE)
        return maps.prepareFor(test)
    }
}

sealed interface SkillTestRefusal {
    data class Limited(
        val limit: Limit,
        /** The minutes of calls ran out, not the questions written. */
        val isCalls: Boolean,
    ) : SkillTestRefusal

    /** No provider takes calls now, and a language's test needs one. */
    data object CallsPaused : SkillTestRefusal

    /** Starting one comes with Plus. */
    data object PlusRequired : SkillTestRefusal

    data object Failed : SkillTestRefusal
}

sealed interface SkillTestOpening {
    data class Started(
        val id: UUID,
    ) : SkillTestOpening

    data class Writing(
        val generationId: String,
    ) : SkillTestOpening

    /** The next try's day hasn't come, which another device's try can have set. */
    data object Later : SkillTestOpening

    data class Refused(
        val refusal: SkillTestRefusal,
    ) : SkillTestOpening

    data object Obsolete : SkillTestOpening
}

sealed interface SittingAnswer {
    data class Read(
        val sitting: SkillTest,
        /** False for what the server wouldn't take, such as what reached it too late. */
        val isSaved: Boolean = true,
    ) : SittingAnswer

    data object NotFound : SittingAnswer

    data class Failed(
        val error: ApiError,
    ) : SittingAnswer
}

/** The tests that give a skill its check: which levels there are, and one sitting. Nothing of it is kept: what's next is only what the server says now. */
class SkillTestStore(
    private val api: SkillTestApi,
    private val cache: AppCache,
) {
    val options =
        cache.keyed<SkillTestQuery, SkillTestOptions>(
            Audience.SignedIn,
            setOf(DataDomain.OwnPage, DataDomain.UserSubscription),
        ) { session, query ->
            session?.let { api.options(it, query) }
        }

    suspend fun start(input: SkillTestStart): SkillTestOpening {
        val result =
            cache.request(
                invalidating = setOf(DataDomain.OwnPage),
                explained = { it.status == CONFLICT || it.status == UNAVAILABLE || it.code == PLUS_REQUIRED || Limit.of(it) != null },
            ) { api.start(it, input) }
        return when (result) {
            is MutationResult.Done -> {
                when (val written = result.value) {
                    is Written.Ready -> SkillTestOpening.Started(written.value.id)
                    is Written.Writing -> SkillTestOpening.Writing(written.generationId)
                }
            }

            is MutationResult.Failed -> {
                val limit = Limit.of(result)
                when {
                    limit != null -> SkillTestOpening.Refused(SkillTestRefusal.Limited(limit, result.isAboutCalls))
                    result.code == PLUS_REQUIRED -> SkillTestOpening.Refused(SkillTestRefusal.PlusRequired)
                    result.status == CONFLICT -> later()
                    result.status == UNAVAILABLE -> SkillTestOpening.Refused(SkillTestRefusal.CallsPaused)
                    else -> SkillTestOpening.Refused(SkillTestRefusal.Failed)
                }
            }

            MutationResult.Obsolete -> {
                SkillTestOpening.Obsolete
            }
        }
    }

    private suspend fun later(): SkillTestOpening {
        cache.invalidate(setOf(DataDomain.OwnPage))
        return SkillTestOpening.Later
    }

    suspend fun read(id: UUID): SittingAnswer = answered(cache.request(shows = null) { api.sitting(it, id) })

    suspend fun answer(
        id: UUID,
        itemId: String,
        answer: Answer,
        durationMs: Long,
    ): SittingAnswer =
        save(id) { api.answer(it, id, SkillTestAnswer(answer.recode<Answer, QuestionAnswer>(), durationMs, UUID.fromString(itemId))) }

    private val keeping = Mutex()
    private var newest = 0

    /**
     * Saves the text so far, so it opens on another device. One save at a time, since each replaces the last whichever lands
     * last; false for one that didn't save, or that newer words waiting behind it replaced.
     */
    suspend fun keepText(
        id: UUID,
        text: String,
    ): Boolean =
        cache.save {
            val session = cache.session.current
            val asked = ++newest
            keeping.withLock {
                asked == newest && cache.session.current == session &&
                    (save(id) { api.text(it, id, SkillTestText(isDone = false, text)) } as? SittingAnswer.Read)?.isSaved == true
            }
        }

    /** Hands the text in, without waiting for a save on its way: the server lets none replace it. */
    suspend fun handInText(
        id: UUID,
        text: String,
    ): SittingAnswer =
        cache.save {
            newest++
            save(id) { api.text(it, id, SkillTestText(isDone = true, text)) }
        }

    suspend fun talk(id: UUID): SittingAnswer = save(id) { api.talk(it, id) }

    suspend fun resume(id: UUID): SittingAnswer = save(id) { api.resume(it, id) }

    /** Grades the text and the talk, which gives the learner's skill its check. */
    suspend fun finish(id: UUID): SittingAnswer = save(id, setOf(DataDomain.OwnPage, DataDomain.People)) { api.finish(it, id) }

    /** What it wouldn't take is out of step with the sitting: reading it again shows where it stands. */
    private suspend fun save(
        id: UUID,
        invalidating: Set<DataDomain> = emptySet(),
        write: suspend (AuthenticatedSession) -> SkillTest,
    ): SittingAnswer {
        val saved = cache.mutate(invalidating, shows = null) { write(it) }
        if (saved !is MutationResult.Failed || saved.status != UNPROCESSABLE) return answered(saved)
        val now = read(id)
        return if (now is SittingAnswer.Read) now.copy(isSaved = false) else now
    }

    private fun answered(result: MutationResult<SkillTest>): SittingAnswer =
        when (result) {
            is MutationResult.Done -> {
                SittingAnswer.Read(result.value)
            }

            is MutationResult.Failed -> {
                if (result.error ==
                    ApiError.NotFound
                ) {
                    SittingAnswer.NotFound
                } else {
                    SittingAnswer.Failed(result.error)
                }
            }

            MutationResult.Obsolete -> {
                SittingAnswer.NotFound
            }
        }

    private companion object {
        const val CONFLICT = 409
        const val UNPROCESSABLE = 422
        const val UNAVAILABLE = 503
        const val PLUS_REQUIRED = "PLUS_REQUIRED"
    }
}

private val MutationResult.Failed.isAboutCalls: Boolean
    get() {
        val limit = (details as? JsonObject)?.get("limit") as? JsonObject
        return (limit?.get("resource") as? JsonPrimitive)?.contentOrNull == "callSeconds"
    }
