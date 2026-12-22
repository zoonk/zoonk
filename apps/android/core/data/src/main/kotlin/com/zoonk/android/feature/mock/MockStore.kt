package com.zoonk.android.feature.mock

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.GenerationSource
import com.zoonk.android.data.KeyedResources
import com.zoonk.android.data.LiveGenerationSource
import com.zoonk.android.data.perform
import com.zoonk.api.apis.ExamsApi
import com.zoonk.api.models.MockOption
import com.zoonk.api.models.MockOptionSectionsInner
import com.zoonk.api.models.MockOptions
import com.zoonk.api.models.MockOptionsRequested
import com.zoonk.api.models.MockShape
import com.zoonk.api.models.MockWriting
import kotlinx.coroutines.CoroutineScope
import java.util.UUID

interface MockApi {
    /** Null for a goal that isn't an exam. */
    suspend fun options(
        session: AuthenticatedSession,
        goalId: UUID,
    ): MockOptions?

    /** The planned mock or the latest paper the learner requested. */
    suspend fun writing(
        session: AuthenticatedSession,
        goalId: UUID,
        planned: Boolean,
    ): MockWriting

    fun generations(
        session: AuthenticatedSession?,
        namespace: String?,
    ): GenerationSource
}

class LiveMockApi(
    private val api: ApiClients,
) : MockApi {
    override suspend fun options(
        session: AuthenticatedSession,
        goalId: UUID,
    ) = notAnExamAsNull { perform { api.clients(session).exams.listMocks(goalId) } }

    override suspend fun writing(
        session: AuthenticatedSession,
        goalId: UUID,
        planned: Boolean,
    ) = perform {
        val source = if (planned) ExamsApi.SourceGetMockWriting.PLAN else null
        api.clients(session).exams.getMockWriting(goalId, source)
    }

    override fun generations(
        session: AuthenticatedSession?,
        namespace: String?,
    ) = LiveGenerationSource(api, session, namespace)
}

/** The mocks an exam goal offers any time; Today's practice, the exam page and the chooser share it. */
class MockStore(
    private val api: MockApi,
    private val cache: AppCache,
) {
    val options: KeyedResources<UUID, MockOptions> =
        cache.keyed(Audience.SignedIn, OPTIONS_DOMAINS) { session, goalId -> session?.let { api.options(it, goalId)?.known() } }

    /**
     * The server refused a start because it needs a subscription: that answer is the access now, so a
     * read that fails after it keeps the gate, and the next read that succeeds (a purchase) replaces it.
     */
    suspend fun refused(goalId: UUID) {
        val resource = options[goalId]
        resource.update { it.copy(access = MockOptions.Access.PLUS_REQUIRED) }
        resource.refresh()
    }

    /** The wait on a preparing mock's paper, read as the session signed in now. */
    fun paperWait(
        scope: CoroutineScope,
        goalId: UUID,
        planned: Boolean = false,
    ): MockPaperWait {
        val owner = cache.session.current
        return MockPaperWait(
            scope,
            { namespace -> api.generations(owner, namespace) },
        ) { owner?.let { api.writing(it, goalId, planned) } }
    }

    fun requested(
        goalId: UUID,
        shape: MockShape,
    ) {
        options[goalId].update { it.copy(requested = MockOptionsRequested(shape, MockOptionsRequested.Status.PREPARING)) }
    }

    companion object {
        val OPTIONS_DOMAINS =
            setOf(
                DataDomain.Goals,
                DataDomain.LearnerModel,
                DataDomain.LearningProfile,
                DataDomain.UserProgress,
                DataDomain.UserSubscription,
            )
    }
}

/** A goal that isn't an exam has no exam page nor mocks: the API answers 404 or `NOT_AN_EXAM`. */
internal suspend fun <T> notAnExamAsNull(read: suspend () -> T): T? =
    try {
        read()
    } catch (e: ApiException) {
        if (e.error == ApiError.NotFound || e.code == NOT_AN_EXAM) null else throw e
    }

private const val NOT_AN_EXAM = "NOT_AN_EXAM"

/** Without the mocks this build couldn't name, time or run. */
private fun MockOptions.known() =
    copy(
        options =
            options.filter { option ->
                option.kind != MockOption.Kind.UNKNOWN_DEFAULT_OPEN_API && option.pacing != MockOption.Pacing.UNKNOWN_DEFAULT_OPEN_API &&
                    option.sections.orEmpty().none { it.kind == MockOptionSectionsInner.Kind.UNKNOWN_DEFAULT_OPEN_API }
            },
    )
