package com.zoonk.android.feature.brands

import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.KeyedResources
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Resource
import com.zoonk.android.data.ShownFailure
import com.zoonk.android.data.ShownFailures
import com.zoonk.android.data.appendNext
import com.zoonk.android.data.value
import com.zoonk.api.models.BrandFollowState
import com.zoonk.api.models.BrandOpening
import com.zoonk.api.models.BrandOpeningSummary
import com.zoonk.api.models.BrandProduct
import com.zoonk.api.models.BrandProfile
import com.zoonk.api.models.BrandSummary
import com.zoonk.api.models.CompanyAskInput
import com.zoonk.api.models.CompanyCourse
import com.zoonk.api.models.CompanyLesson
import com.zoonk.api.models.FollowedBrand
import com.zoonk.api.models.FollowedProduct
import com.zoonk.api.models.LessonVisitInput
import com.zoonk.api.models.SharedCompany
import kotlinx.coroutines.launch
import java.util.UUID
import kotlin.time.Duration.Companion.hours

interface BrandsApi {
    /** The brands of [list] after [cursor], or its first ones without it: [limit] of them, or a whole page. */
    suspend fun brands(
        list: BrandList,
        cursor: String?,
        limit: Int? = null,
    ): BrandPage

    suspend fun profile(
        slug: String,
        language: String,
    ): BrandProfile

    /** The lesson at an address on a company's page, in [PageLessonAddress.language] when it's written in it. */
    suspend fun lesson(address: PageLessonAddress): CompanyLesson

    /** The course at an address on a company's page, or a lesson by itself. */
    suspend fun course(course: CourseInLanguage): CompanyCourse

    /** What the screens of each lesson on a company's page say, by the lesson's id. */
    suspend fun lessonWords(brand: BrandInLanguage): Map<UUID, SaidInLesson>

    /** Adds what happened in a lesson on a company's page to its counts. The company sees who finished only if they agreed to it. */
    suspend fun countVisit(
        session: AuthenticatedSession?,
        brandSlug: String,
        lessonId: UUID,
        visit: LessonVisitInput,
    )

    /** Sends a company what someone looked for on its page and didn't find. Nothing says who. */
    suspend fun ask(
        brandSlug: String,
        input: CompanyAskInput,
    )

    suspend fun product(product: ProductInLanguage): BrandProduct

    /** The jobs a company takes applications for now. */
    suspend fun jobs(brandSlug: String): List<BrandOpeningSummary>

    suspend fun job(
        job: BrandJob,
        language: String,
    ): BrandOpening

    /** The lines of a job's posting that ask for what the learner already learned here. */
    suspend fun knownLines(
        session: AuthenticatedSession,
        openingId: UUID,
    ): Set<UUID>

    suspend fun followed(
        session: AuthenticatedSession,
        language: String,
    ): FollowedBrands

    suspend fun news(
        session: AuthenticatedSession,
        language: String,
    ): FollowedBrand?

    suspend fun followState(
        session: AuthenticatedSession,
        target: FollowTarget,
    ): BrandFollowState

    suspend fun follow(
        session: AuthenticatedSession,
        target: FollowTarget,
        agreed: Boolean,
    ): FollowAnswer

    suspend fun unfollow(
        session: AuthenticatedSession,
        target: FollowTarget,
    )

    suspend fun newsSeen(
        session: AuthenticatedSession,
        target: FollowTarget,
    )

    /** The companies the learner agreed to share their details with. */
    suspend fun sharing(session: AuthenticatedSession): List<SharedCompany>

    suspend fun stopSharing(
        session: AuthenticatedSession,
        id: UUID,
    )
}

data class BrandJob(
    val brandSlug: String,
    val slug: String,
)

data class BrandInLanguage(
    val slug: String,
    val language: String,
)

data class ProductInLanguage(
    val brandSlug: String,
    val slug: String,
    val language: String,
)

data class CourseInLanguage(
    val brandSlug: String,
    val slug: String,
    val language: String,
)

data class JobInLanguage(
    val job: BrandJob,
    val language: String,
)

/** Every brand, or those [words] find by their name or a product's. */
data class BrandList(
    val language: String,
    val words: String = "",
)

data class BrandPage(
    val brands: List<BrandSummary>,
    /** Where the brands after these start; null once all are here. */
    val nextCursor: String?,
)

enum class FollowAnswer {
    Saved,

    /** Nothing was saved: the learner has to accept what the company sees first. */
    AgreementNeeded,
}

/** What a learner follows: a brand, or one of the things it makes. */
data class FollowTarget(
    val id: UUID,
    val kind: Kind,
) {
    enum class Kind { Brand, Product }
}

/** The newest news first in each. */
data class FollowedBrands(
    val following: List<FollowedBrand>,
    val products: List<FollowedProduct>,
) {
    fun has(target: FollowTarget): Boolean =
        when (target.kind) {
            FollowTarget.Kind.Brand -> following.any { it.id == target.id }
            FollowTarget.Kind.Product -> products.any { it.id == target.id }
        }
}

/** Brands anyone can open, and the ones the learner follows or shares with. */
class BrandsStore(
    private val api: BrandsApi,
    private val cache: AppCache,
) {
    /** The brands read so far of each list anyone can see. Words also find a brand by a product's name, which its row doesn't carry. */
    val list: KeyedResources<BrandList, BrandPage> =
        cache.keyed(
            Audience.Everyone,
            maxAge = PUBLIC_MAX_AGE,
            isEmpty = { it.brands.isEmpty() },
        ) { _, list -> api.brands(list, cursor = null) }

    /** The few a picker offers for what's typed so far. */
    val suggested: KeyedResources<BrandList, List<BrandSummary>> =
        cache.keyed(Audience.Everyone, maxAge = PUBLIC_MAX_AGE, isEmpty = { it.isEmpty() }) { _, list ->
            api.brands(list, cursor = null, limit = SUGGESTED).brands
        }

    val profile: KeyedResources<BrandInLanguage, BrandProfile> =
        cache.keyed(Audience.Everyone, maxAge = PUBLIC_MAX_AGE) { _, brand -> api.profile(brand.slug, brand.language) }

    val lesson: KeyedResources<PageLessonAddress, PageLesson> =
        cache.keyed(Audience.Everyone, maxAge = PUBLIC_MAX_AGE) { _, address -> api.lesson(address).toPageLesson() }

    val course: KeyedResources<CourseInLanguage, CompanyCourse> =
        cache.keyed(Audience.Everyone, maxAge = PUBLIC_MAX_AGE) { _, course -> api.course(course) }

    /** Many times a page's titles, so it's read once someone searches. */
    val lessonWords: KeyedResources<BrandInLanguage, Map<UUID, SaidInLesson>> =
        cache.keyed(Audience.Everyone, maxAge = PUBLIC_MAX_AGE, isEmpty = { it.isEmpty() }) { _, brand -> api.lessonWords(brand) }

    val product: KeyedResources<ProductInLanguage, BrandProduct> =
        cache.keyed(Audience.Everyone, maxAge = PUBLIC_MAX_AGE) { _, product -> api.product(product) }

    /** Counts what happened in a lesson on a company's page, whoever plays it. Nobody waits for it, and one that fails is let go. */
    fun countVisit(
        brandSlug: String,
        lessonId: UUID,
        visit: LessonVisitInput,
    ) {
        cache.scope.launch {
            try {
                api.countVisit(cache.session.current, brandSlug, lessonId, visit)
            } catch (_: ApiException) {
            }
        }
    }

    suspend fun ask(
        brandSlug: String,
        words: String,
        language: String,
    ): Boolean =
        cache.save {
            try {
                api.ask(brandSlug, CompanyAskInput(language = language, words = words))
                true
            } catch (e: ApiException) {
                ShownFailures.report(ShownFailure.ChangeNotSaved, e)
                false
            }
        }

    val jobs: KeyedResources<String, List<BrandOpeningSummary>> =
        cache.keyed(Audience.Everyone, isEmpty = { it.isEmpty() }) { _, brandSlug -> api.jobs(brandSlug) }

    val job: KeyedResources<JobInLanguage, BrandOpening> =
        cache.keyed(Audience.Everyone) { _, key -> api.job(key.job, key.language) }

    /** Read apart from the job, which is the same for everyone. */
    val knownLines: KeyedResources<UUID, Set<UUID>> =
        cache.keyed(
            Audience.SignedIn,
            setOf(DataDomain.LearnerModel),
        ) { session, openingId -> session?.let { api.knownLines(it, openingId) } }

    val followed: KeyedResources<String, FollowedBrands> =
        cache.keyed(
            Audience.SignedIn,
            setOf(DataDomain.FollowedBrands),
            isEmpty = { it.following.isEmpty() && it.products.isEmpty() },
        ) { session, language -> session?.let { api.followed(it, language) } }

    /** The one new thing Learn shows from a followed brand; empty without one. */
    val news: KeyedResources<String, FollowedBrand> =
        cache.keyed(Audience.SignedIn, setOf(DataDomain.FollowedBrands)) { session, language -> session?.let { api.news(it, language) } }

    /** Whether the learner follows a brand or a product, read on its own page. */
    val followState: KeyedResources<FollowTarget, BrandFollowState> =
        cache.keyed(Audience.SignedIn, setOf(DataDomain.FollowedBrands)) { session, target ->
            session?.let { api.followState(it, target) }
        }

    /** Whether the list already shows [target] as followed, so its page opens on that while its own state is read. */
    fun isListedAsFollowed(
        target: FollowTarget,
        language: String,
    ): Boolean =
        followed[language]
            .state.value.value
            ?.has(target) == true

    /** Adds the brands after those read of [list], as [appendNext] does. */
    suspend fun more(list: BrandList): Boolean =
        this.list[list].appendNext(
            cursor = { it.nextCursor },
            read = { _, cursor -> api.brands(list, cursor) },
            append = { shown, next -> BrandPage((shown.brands + next.brands).distinctBy { it.id }, next.nextCursor) },
        )

    /** The companies that see the learner, or will again once they pay; empty without one. */
    val sharing: Resource<List<SharedCompany>> =
        cache.resource(Audience.SignedIn, setOf(DataDomain.FollowedBrands), isEmpty = { it.isEmpty() }) { session ->
            session?.let { api.sharing(it) }
        }

    /** [agreed] once the learner accepted that the company sees their name and email. */
    suspend fun follow(
        target: FollowTarget,
        agreed: Boolean,
    ): MutationResult<FollowAnswer> =
        cache.save {
            val result = cache.mutate { api.follow(it, target, agreed) }
            if (result is MutationResult.Done) {
                val saved = result.value == FollowAnswer.Saved
                show(target, BrandFollowState(following = saved, needsAgreement = !saved))
            }
            result
        }

    suspend fun unfollow(target: FollowTarget): MutationResult<Unit> =
        cache.save {
            val result = cache.mutate { api.unfollow(it, target) }
            if (result is MutationResult.Done) {
                show(target, BrandFollowState(following = false, needsAgreement = false))
                // Unfollowing the last of a company's pages takes the agreement back, so the next follow may need it again.
                followState.invalidate { it == target }
            }
            result
        }

    /** The learner opened what's new from what they follow. One that doesn't save only leaves its dot, so nothing says so. */
    suspend fun openNews(target: FollowTarget) {
        cache.save {
            val result = cache.mutate(shows = null) { api.newsSeen(it, target) }
            if (result is MutationResult.Done) {
                followed.update({ true }) { brands ->
                    when (target.kind) {
                        FollowTarget.Kind.Brand -> {
                            brands.copy(following = brands.following.map { if (it.id == target.id) it.copy(isNew = false) else it })
                        }

                        FollowTarget.Kind.Product -> {
                            brands.copy(products = brands.products.map { if (it.id == target.id) it.copy(isNew = false) else it })
                        }
                    }
                }
                news.invalidate { true }
            }
        }
    }

    /** The company stops seeing the learner, which also unfollows it. Their plans stay. */
    suspend fun stopSharing(id: UUID): MutationResult<Unit> =
        cache.save {
            val result = cache.mutate { api.stopSharing(it, id) }
            if (result is MutationResult.Done) {
                sharing.update { companies -> companies.filterNot { it.id == id } }
                cache.invalidate(setOf(DataDomain.FollowedBrands))
            }
            result
        }

    /**
     * Shows a follow at once where it was pressed; everything else that says who the learner follows reads again, another page
     * of the same company included, since they share one agreement.
     */
    private fun show(
        target: FollowTarget,
        state: BrandFollowState,
    ) {
        followState.update({ it == target }) { state }
        followState.invalidate { it != target }
        followed.invalidate { true }
        news.invalidate { true }
        sharing.invalidate()
    }

    private companion object {
        /** Public content changes rarely; pull to refresh reads it sooner. */
        val PUBLIC_MAX_AGE = 1.hours
        const val SUGGESTED = 6
    }
}
