package com.zoonk.android.feature.brands

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.perform
import com.zoonk.api.models.BrandSummary
import com.zoonk.api.models.FollowBrandInput
import java.util.UUID

class LiveBrandsApi(
    private val api: ApiClients,
) : BrandsApi {
    private val anonymous get() = api.clients(null).brands

    override suspend fun list(
        language: String,
        query: String?,
    ): List<BrandSummary> =
        unlessMissing(emptyList()) {
            buildList {
                var cursor: String? = null
                do {
                    val page = perform { anonymous.listBrands(language, cursor, PAGE_SIZE, query) }
                    addAll(page.data)
                    cursor = page.pagination.nextCursor?.takeIf { page.pagination.hasMore }
                } while (cursor != null)
            }
        }

    override suspend fun profile(
        slug: String,
        language: String,
    ) = perform { anonymous.getBrand(slug, language) }

    override suspend fun jobs(brandSlug: String) =
        unlessMissing(emptyList()) { perform { anonymous.listBrandOpenings(brandSlug) }.openings }

    override suspend fun job(
        job: BrandJob,
        language: String,
    ) = perform { anonymous.getBrandOpening(job.brandSlug, job.slug, language) }

    override suspend fun followed(
        session: AuthenticatedSession,
        language: String,
    ) = unlessMissing(FollowedBrands(emptyList(), emptyList())) {
        val brands = perform { api.clients(session).brands.listFollowedBrands(language) }
        FollowedBrands(brands.following, brands.more.map(::BrandToFollow))
    }

    override suspend fun news(
        session: AuthenticatedSession,
        language: String,
    ) = unlessMissing(null) { perform { api.clients(session).brands.getFollowedBrandNews(language) }.brand }

    override suspend fun followState(
        session: AuthenticatedSession,
        id: UUID,
    ) = perform { api.clients(session).brands.getBrandFollow(id) }

    override suspend fun follow(
        session: AuthenticatedSession,
        id: UUID,
        agreed: Boolean,
    ): FollowAnswer =
        try {
            perform { api.clients(session).brands.followBrand(id, FollowBrandInput(agreed = true.takeIf { agreed })) }
            FollowAnswer.Saved
        } catch (e: ApiException) {
            if (e.code != "AGREEMENT_NEEDED") throw e
            FollowAnswer.AgreementNeeded
        }

    override suspend fun unfollow(
        session: AuthenticatedSession,
        id: UUID,
    ) {
        perform { api.clients(session).brands.unfollowBrand(id) }
    }

    override suspend fun newsSeen(
        session: AuthenticatedSession,
        id: UUID,
    ) = perform<Unit> { api.clients(session).brands.createBrandNewsView(id) }

    override suspend fun sharing(session: AuthenticatedSession) =
        unlessMissing(emptyList()) { perform { api.clients(session).brands.listSharedCompanies() }.companies }

    override suspend fun stopSharing(
        session: AuthenticatedSession,
        id: UUID,
    ) = perform<Unit> { api.clients(session).brands.stopSharingWithCompany(id) }

    /** An API that has no brands yet doesn't have these pages, which reads as nobody to show. */
    private suspend fun <T> unlessMissing(
        none: T,
        read: suspend () -> T,
    ): T =
        try {
            read()
        } catch (e: ApiException) {
            if (e.error == ApiError.NotFound) none else throw e
        }

    private companion object {
        const val PAGE_SIZE = 100L
    }
}
