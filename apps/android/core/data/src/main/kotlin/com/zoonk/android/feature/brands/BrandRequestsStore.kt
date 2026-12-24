package com.zoonk.android.feature.brands

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.KeyedResources
import com.zoonk.android.data.perform
import com.zoonk.android.feature.catalog.toUuid
import com.zoonk.android.feature.onboarding.Refusal
import com.zoonk.android.feature.onboarding.WriteOutcome
import com.zoonk.android.feature.onboarding.outcome
import com.zoonk.api.models.AcademyCoursePlanInput
import com.zoonk.api.models.BrandPlanInput
import com.zoonk.api.models.BrandRequest
import com.zoonk.api.models.BrandRequestInput
import com.zoonk.api.models.OpeningPlanInput
import java.util.TimeZone
import java.util.UUID

interface BrandRequestsApi {
    suspend fun send(
        session: AuthenticatedSession,
        brandSlug: String,
        input: BrandRequestInput,
    ): BrandRequest

    suspend fun read(
        session: AuthenticatedSession,
        id: String,
    ): BrandRequest

    /** Starts reading it again, after a reading that stopped. */
    suspend fun readAgain(
        session: AuthenticatedSession,
        id: String,
    ): BrandRequest

    suspend fun start(
        session: AuthenticatedSession,
        id: String,
        agreed: Boolean,
    )

    suspend fun prepare(
        session: AuthenticatedSession,
        job: BrandJob,
        input: OpeningPlanInput,
    )

    suspend fun startCourse(
        session: AuthenticatedSession,
        brandSlug: String,
        courseId: UUID,
        input: AcademyCoursePlanInput,
    )
}

/** What came of starting a plan with a company. */
enum class CompanyPlanStart {
    /** It's the learner's current goal now. */
    Started,

    /** The company sees who learns with it, and the learner hasn't accepted that yet. */
    ConsentNeeded,

    /** The company took the course off its page meanwhile. */
    CourseGone,

    /** The company closed the job meanwhile. */
    JobClosed,

    /** The company doesn't pay for plans to get ready for its jobs, so it takes the learner's own subscription. */
    SubscriptionNeeded,
}

/** What learners bring to companies, and the plans that come of it. Reading and starting only follow a learner's tap. */
class BrandRequestsStore(
    private val api: BrandRequestsApi,
    private val cache: AppCache,
    /** Makes a visitor a guest, so what they ask is theirs and moves to their account; what it returns when none started. */
    private val startAsGuest: suspend () -> WriteOutcome<Nothing>?,
) {
    val requests: KeyedResources<String, BrandRequest> =
        cache.keyed(Audience.SignedIn) { session, id -> session?.let { api.read(it, id) } }

    /** [replacing] is the learner's earlier request this one corrects. */
    suspend fun send(
        brandSlug: String,
        words: String,
        sourceIds: List<String>,
        language: String,
        replacing: UUID? = null,
    ): WriteOutcome<BrandRequest> {
        startAsGuest()?.let { return it }
        val input =
            BrandRequestInput(
                language = language,
                replacing = replacing,
                sourceIds = sourceIds.map(UUID::fromString).takeIf { it.isNotEmpty() },
                timeZone = TimeZone.getDefault().id,
                words = words.takeIf { it.isNotEmpty() },
            )
        return cache.outcome(setOf(DataDomain.Allowance), replacing = ::replacingRequest) { api.send(it, brandSlug, input) }
    }

    suspend fun readAgain(id: String): WriteOutcome<BrandRequest> =
        cache.outcome(setOf(DataDomain.Allowance), replacing = ::replacingRequest) { api.readAgain(it, id) }

    /** [agreed] also accepts what the company sees, which following it shares too. */
    suspend fun start(
        id: String,
        agreed: Boolean,
    ): WriteOutcome<CompanyPlanStart> = plan { api.start(it, id, agreed) }

    /**
     * Starts the plan that gets the learner ready for a job, or opens the one they have. It takes an account, so someone
     * without a session is asked for one with nothing sent.
     */
    suspend fun prepare(
        job: BrandJob,
        agreed: Boolean,
        language: String,
    ): WriteOutcome<CompanyPlanStart> {
        if (cache.session.current == null) return WriteOutcome.Refused(Refusal.SignUpRequired)
        val input = OpeningPlanInput(language = language, agreed = true.takeIf { agreed }, timeZone = TimeZone.getDefault().id)
        return plan { api.prepare(it, job, input) }
    }

    /** Starts one of the courses on a company's page, or opens the plan the learner has on it. */
    suspend fun startCourse(
        brandSlug: String,
        courseId: UUID,
        agreed: Boolean,
        language: String,
    ): WriteOutcome<CompanyPlanStart> {
        startAsGuest()?.let { return it }
        val input = AcademyCoursePlanInput(language = language, agreed = true.takeIf { agreed }, timeZone = TimeZone.getDefault().id)
        return plan(notFound = CompanyPlanStart.CourseGone) { api.startCourse(it, brandSlug, courseId, input) }
    }

    /** [notFound] is what a missing answer means, when it means something. */
    private suspend fun plan(
        notFound: CompanyPlanStart? = null,
        write: suspend (AuthenticatedSession) -> Unit,
    ): WriteOutcome<CompanyPlanStart> =
        cache.outcome(setOf(DataDomain.Goals, DataDomain.LearningProfile, DataDomain.Allowance, DataDomain.FollowedBrands)) { session ->
            try {
                write(session)
                CompanyPlanStart.Started
            } catch (e: ApiException) {
                when (e.code) {
                    "CONSENT_NEEDED" -> CompanyPlanStart.ConsentNeeded
                    "OPENING_CLOSED" -> CompanyPlanStart.JobClosed
                    "PLUS_REQUIRED" -> CompanyPlanStart.SubscriptionNeeded
                    else -> notFound?.takeIf { e.error == ApiError.NotFound } ?: throw e
                }
            }
        }

    private fun replacingRequest(request: BrandRequest) = listOf(requests[request.id.toString()].replacing(request))
}

class LiveBrandRequestsApi(
    private val api: ApiClients,
) : BrandRequestsApi {
    override suspend fun send(
        session: AuthenticatedSession,
        brandSlug: String,
        input: BrandRequestInput,
    ) = perform { api.clients(session).brands.createBrandRequest(brandSlug, input) }

    override suspend fun read(
        session: AuthenticatedSession,
        id: String,
    ) = perform { api.clients(session).brands.getBrandRequest(id.toUuid()) }

    override suspend fun readAgain(
        session: AuthenticatedSession,
        id: String,
    ) = perform { api.clients(session).brands.createBrandRequestGeneration(id.toUuid()) }

    override suspend fun start(
        session: AuthenticatedSession,
        id: String,
        agreed: Boolean,
    ) {
        perform { api.clients(session).brands.createBrandRequestGoal(id.toUuid(), BrandPlanInput(agreed = true.takeIf { agreed })) }
    }

    override suspend fun prepare(
        session: AuthenticatedSession,
        job: BrandJob,
        input: OpeningPlanInput,
    ) {
        perform { api.clients(session).brands.createBrandOpeningGoal(job.brandSlug, job.slug, input) }
    }

    override suspend fun startCourse(
        session: AuthenticatedSession,
        brandSlug: String,
        courseId: UUID,
        input: AcademyCoursePlanInput,
    ) {
        perform { api.clients(session).brands.createBrandCourseGoal(brandSlug, courseId, input) }
    }
}
