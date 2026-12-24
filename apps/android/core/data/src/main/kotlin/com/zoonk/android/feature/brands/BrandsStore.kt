package com.zoonk.android.feature.brands

import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.KeyedResources
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Resource
import com.zoonk.android.data.value
import com.zoonk.api.models.BrandCourse
import com.zoonk.api.models.BrandFollowState
import com.zoonk.api.models.BrandOpening
import com.zoonk.api.models.BrandOpeningSummary
import com.zoonk.api.models.BrandProfile
import com.zoonk.api.models.BrandSummary
import com.zoonk.api.models.FollowableBrand
import com.zoonk.api.models.FollowedBrand
import com.zoonk.api.models.SharedCompany
import kotlinx.coroutines.flow.first
import java.util.UUID
import kotlin.time.Duration.Companion.hours

interface BrandsApi {
    /** The brands of [list] after [cursor]; its first ones without it. */
    suspend fun brands(
        list: BrandList,
        cursor: String?,
    ): BrandPage

    suspend fun profile(
        slug: String,
        language: String,
    ): BrandProfile

    /** The course at an address on a company's page, in [CourseInLanguage.language] when it's written in it. */
    suspend fun course(course: CourseInLanguage): BrandCourse

    /** The jobs a company takes applications for now. */
    suspend fun jobs(brandSlug: String): List<BrandOpeningSummary>

    suspend fun job(
        job: BrandJob,
        language: String,
    ): BrandOpening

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
        id: UUID,
    ): BrandFollowState

    suspend fun follow(
        session: AuthenticatedSession,
        id: UUID,
        agreed: Boolean,
    ): FollowAnswer

    suspend fun unfollow(
        session: AuthenticatedSession,
        id: UUID,
    )

    suspend fun newsSeen(
        session: AuthenticatedSession,
        id: UUID,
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

/** Every course on the company's page. */
val BrandProfile.ownCourses: List<BrandCourse>
    get() = shelves.flatMap { shelf -> shelf.courses + shelf.guides.flatMap { it.courses } } + firstCourses

/** What a course's address opens. */
sealed interface BrandCourseOpening {
    /** The company's page: the course left it. */
    data object Company : BrandCourseOpening

    data class Course(
        val course: BrandCourse,
    ) : BrandCourseOpening

    /** It's being looked up, or that failed. */
    data class Reading(
        val state: LoadState<BrandCourse>,
    ) : BrandCourseOpening
}

fun BrandProfile.holds(courseSlug: String): Boolean = ownCourses.any { it.slug == courseSlug }

/**
 * A course the profile holds opens at once. An address in another language isn't among those, so [read] looks it up: null
 * while the profile holds it, since nothing is read then.
 */
fun BrandProfile.openingOf(
    courseSlug: String,
    read: LoadState<BrandCourse>?,
): BrandCourseOpening =
    ownCourses.find { it.slug == courseSlug }?.let { BrandCourseOpening.Course(it) }
        ?: when (read) {
            is LoadState.Loaded -> BrandCourseOpening.Course(read.value)
            LoadState.Failed(ApiError.NotFound) -> BrandCourseOpening.Company
            else -> BrandCourseOpening.Reading(read ?: LoadState.Loading)
        }

/** A course by its address on a company's page. */
data class CourseInLanguage(
    val brandSlug: String,
    val slug: String,
    val language: String,
)

data class BrandInLanguage(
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

data class FollowedBrands(
    /** The newest news first. */
    val following: List<FollowedBrand>,
    /** Companies that subscribe first. */
    val more: List<BrandToFollow>,
)

/** A brand on a row of "More to follow". [followed] there, it stays on that row until the page is opened again. */
data class BrandToFollow(
    val brand: FollowableBrand,
    val followed: Boolean = false,
)

/**
 * Brands anyone can open, and the ones the learner follows or shares with. An API without brands yet answers as if there
 * were none, so nothing here fails on it.
 */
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

    val profile: KeyedResources<BrandInLanguage, BrandProfile> =
        cache.keyed(Audience.Everyone, maxAge = PUBLIC_MAX_AGE) { _, brand -> api.profile(brand.slug, brand.language) }

    val course: KeyedResources<CourseInLanguage, BrandCourse> =
        cache.keyed(Audience.Everyone, maxAge = PUBLIC_MAX_AGE) { _, course -> api.course(course) }

    /** Reads again what may hold a course, once the company took it away. */
    suspend fun refreshCourse(course: CourseInLanguage) {
        profile[BrandInLanguage(course.brandSlug, course.language)].refresh()
        this.course[course].refresh()
    }

    val jobs: KeyedResources<String, List<BrandOpeningSummary>> =
        cache.keyed(Audience.Everyone, isEmpty = { it.isEmpty() }) { _, brandSlug -> api.jobs(brandSlug) }

    val job: KeyedResources<JobInLanguage, BrandOpening> =
        cache.keyed(Audience.Everyone) { _, key -> api.job(key.job, key.language) }

    val followed: KeyedResources<String, FollowedBrands> =
        cache.keyed(
            Audience.SignedIn,
            setOf(DataDomain.FollowedBrands),
            isEmpty = { it.following.isEmpty() && it.more.isEmpty() },
        ) { session, language -> session?.let { api.followed(it, language) } }

    /** The one new thing Today shows from a followed brand; empty without one. */
    val news: KeyedResources<String, FollowedBrand> =
        cache.keyed(Audience.SignedIn, setOf(DataDomain.FollowedBrands)) { session, language -> session?.let { api.news(it, language) } }

    /** Whether the learner follows a brand, read on its own page. */
    val followState: KeyedResources<UUID, BrandFollowState> =
        cache.keyed(Audience.SignedIn, setOf(DataDomain.FollowedBrands)) { session, id -> session?.let { api.followState(it, id) } }

    /** Whether the lists already show [id] as followed, so its page opens on that while its own state is read. */
    fun isListedAsFollowed(
        id: UUID,
        language: String,
    ): Boolean =
        followed[language].state.value.value?.let { brands ->
            brands.following.any { it.id == id } || brands.more.any { it.brand.id == id && it.followed }
        } == true

    /** Adds the brands after those read of [list]; false when they couldn't be read. A list read again meanwhile starts over from its new end. */
    suspend fun more(list: BrandList): Boolean {
        val read = this.list[list]
        while (true) {
            val cursor =
                read.state.value.value
                    ?.nextCursor ?: return true
            val revision = read.revision
            val next =
                try {
                    api.brands(list, cursor)
                } catch (_: ApiException) {
                    return false
                }
            read.isRefreshing.first { !it }
            if (read.revision == revision) {
                read.update { shown -> BrandPage((shown.brands + next.brands).distinctBy { it.id }, next.nextCursor) }
                return true
            }
        }
    }

    /** The companies that see the learner, or will again once they pay; empty without one. */
    val sharing: Resource<List<SharedCompany>> =
        cache.resource(Audience.SignedIn, setOf(DataDomain.FollowedBrands), isEmpty = { it.isEmpty() }) { session ->
            session?.let { api.sharing(it) }
        }

    /** [agreed] once the learner accepted that the company sees their name and email. */
    suspend fun follow(
        id: UUID,
        agreed: Boolean,
    ): MutationResult<FollowAnswer> =
        cache.save {
            val result = cache.mutate { api.follow(it, id, agreed) }
            if (result is MutationResult.Done) {
                when (result.value) {
                    FollowAnswer.Saved -> show(id, following = true, needsAgreement = false)
                    FollowAnswer.AgreementNeeded -> show(id, following = false, needsAgreement = true)
                }
            }
            result
        }

    suspend fun unfollow(id: UUID): MutationResult<Unit> =
        cache.save {
            val result = cache.mutate { api.unfollow(it, id) }
            if (result is MutationResult.Done) {
                show(id, following = false)
                // Unfollowing takes the agreement back, so the next follow may need it again.
                followState.invalidate { it == id }
            }
            result
        }

    /** The learner opened what's new from a brand. One that doesn't save only leaves its dot, so nothing says so. */
    suspend fun openNews(id: UUID) {
        cache.save {
            val result = cache.mutate(shows = null) { api.newsSeen(it, id) }
            if (result is MutationResult.Done) {
                followed.update({ true }) { brands ->
                    brands.copy(following = brands.following.map { if (it.id == id) it.copy(isNew = false) else it })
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
     * Shows a follow everywhere at once. The list keeps its rows until it's opened again, so nothing moves under the tap;
     * the rest reads again.
     */
    private fun show(
        id: UUID,
        following: Boolean,
        needsAgreement: Boolean? = null,
    ) {
        followed.update({ true }) { brands ->
            brands.copy(
                more =
                    brands.more.map { row ->
                        if (row.brand.id != id) return@map row
                        BrandToFollow(
                            row.brand.copy(needsAgreement = needsAgreement ?: row.brand.needsAgreement),
                            followed = following,
                        )
                    },
            )
        }
        followed.invalidate(rereadsWhileShown = false) { true }
        followState.update({ it == id }) { BrandFollowState(following, needsAgreement ?: it.needsAgreement) }
        news.invalidate { true }
        sharing.invalidate()
    }

    private companion object {
        /** Public content changes rarely; pull to refresh reads it sooner. */
        val PUBLIC_MAX_AGE = 1.hours
    }
}
