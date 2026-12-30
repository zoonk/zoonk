package com.zoonk.android.feature.brands

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.perform
import com.zoonk.android.feature.onboarding.Refusal
import com.zoonk.android.feature.onboarding.WriteOutcome
import com.zoonk.android.feature.onboarding.outcome
import com.zoonk.api.models.OpeningPlanInput
import java.util.TimeZone

fun interface JobPlansApi {
    suspend fun prepare(
        session: AuthenticatedSession,
        job: BrandJob,
        input: OpeningPlanInput,
    )
}

/** What came of starting a plan with a company. */
enum class CompanyPlanStart {
    /** It's the learner's current goal now. */
    Started,

    /** The company sees who learns with it, and the learner hasn't accepted that yet. */
    ConsentNeeded,

    /** The company closed the job meanwhile. */
    JobClosed,

    /** The company doesn't pay for plans to get ready for its jobs, so it takes the learner's own subscription. */
    SubscriptionNeeded,
}

/** The plans that get learners ready for companies' jobs. */
class JobPlansStore(
    private val api: JobPlansApi,
    private val cache: AppCache,
) {
    /**
     * Starts the plan that gets the learner ready for a job, or opens the one they have. It takes an account, so someone
     * without a session is asked for one with nothing sent. [agreed] also accepts what the company sees.
     */
    suspend fun prepare(
        job: BrandJob,
        agreed: Boolean,
        language: String,
    ): WriteOutcome<CompanyPlanStart> {
        if (cache.session.current == null) return WriteOutcome.Refused(Refusal.SignUpRequired)
        val input = OpeningPlanInput(language = language, agreed = true.takeIf { agreed }, timeZone = TimeZone.getDefault().id)
        return cache.outcome(
            setOf(DataDomain.Goals, DataDomain.LearningProfile, DataDomain.Allowance, DataDomain.FollowedBrands),
        ) { session ->
            try {
                api.prepare(session, job, input)
                CompanyPlanStart.Started
            } catch (e: ApiException) {
                when (e.code) {
                    "CONSENT_NEEDED" -> CompanyPlanStart.ConsentNeeded
                    "OPENING_CLOSED" -> CompanyPlanStart.JobClosed
                    "PLUS_REQUIRED" -> CompanyPlanStart.SubscriptionNeeded
                    else -> throw e
                }
            }
        }
    }
}

class LiveJobPlansApi(
    private val api: ApiClients,
) : JobPlansApi {
    override suspend fun prepare(
        session: AuthenticatedSession,
        job: BrandJob,
        input: OpeningPlanInput,
    ) {
        perform { api.clients(session).brands.createBrandOpeningGoal(job.brandSlug, job.slug, input) }
    }
}
