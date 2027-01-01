package com.zoonk.android.feature.brands

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.perform
import com.zoonk.api.models.CompanyAskInput
import com.zoonk.api.models.FollowBrandInput
import com.zoonk.api.models.LessonVisitInput
import java.util.UUID

class LiveBrandsApi(
    private val api: ApiClients,
) : BrandsApi {
    private val anonymous get() = api.clients(null).brands

    override suspend fun brands(
        list: BrandList,
        cursor: String?,
        limit: Int?,
    ): BrandPage {
        val page = perform { anonymous.listBrands(list.language, cursor, limit?.toLong() ?: PAGE_SIZE, list.words.ifEmpty { null }) }
        return BrandPage(page.data, page.pagination.nextCursor?.takeIf { page.pagination.hasMore })
    }

    override suspend fun profile(
        slug: String,
        language: String,
    ) = perform { anonymous.getBrand(slug, language) }

    override suspend fun lesson(address: PageLessonAddress) =
        perform { anonymous.getCompanyLesson(address.brandSlug, address.courseSlug, address.language, address.lessonSlug) }

    override suspend fun course(course: CourseInLanguage) =
        perform { anonymous.getCompanyCourse(course.brandSlug, course.slug, course.language) }.course

    override suspend fun lessonWords(brand: BrandInLanguage) =
        perform { anonymous.listCompanyLessonWords(brand.slug, brand.language) }.lessons.associate { it.id to it.toSaid() }

    override suspend fun countVisit(
        session: AuthenticatedSession?,
        brandSlug: String,
        lessonId: UUID,
        visit: LessonVisitInput,
    ) = perform<Unit> { api.clients(session).brands.countLessonVisit(brandSlug, lessonId, visit) }

    override suspend fun ask(
        brandSlug: String,
        input: CompanyAskInput,
    ) = perform<Unit> { anonymous.askCompany(brandSlug, input) }

    override suspend fun product(product: ProductInLanguage) =
        perform { anonymous.getBrandProduct(product.brandSlug, product.slug, product.language) }

    override suspend fun jobs(brandSlug: String) = perform { anonymous.listBrandOpenings(brandSlug) }.openings

    override suspend fun job(
        job: BrandJob,
        language: String,
    ) = perform { anonymous.getBrandOpening(job.brandSlug, job.slug, language) }

    override suspend fun knownLines(
        session: AuthenticatedSession,
        openingId: UUID,
    ) = perform { api.clients(session).brands.getKnownOpeningLines(openingId) }.lineIds.toSet()

    override suspend fun followed(
        session: AuthenticatedSession,
        language: String,
    ): FollowedBrands {
        val brands = perform { api.clients(session).brands.listFollowedBrands(language) }
        return FollowedBrands(brands.following, brands.products)
    }

    override suspend fun news(
        session: AuthenticatedSession,
        language: String,
    ) = perform { api.clients(session).brands.getFollowedBrandNews(language) }.brand

    override suspend fun followState(
        session: AuthenticatedSession,
        target: FollowTarget,
    ) = perform {
        val brands = api.clients(session).brands
        when (target.kind) {
            FollowTarget.Kind.Brand -> brands.getBrandFollow(target.id)
            FollowTarget.Kind.Product -> brands.getProductFollow(target.id)
        }
    }

    override suspend fun follow(
        session: AuthenticatedSession,
        target: FollowTarget,
        agreed: Boolean,
    ): FollowAnswer =
        try {
            perform {
                val brands = api.clients(session).brands
                val input = FollowBrandInput(agreed = true.takeIf { agreed })
                when (target.kind) {
                    FollowTarget.Kind.Brand -> brands.followBrand(target.id, input)
                    FollowTarget.Kind.Product -> brands.followProduct(target.id, input)
                }
            }
            FollowAnswer.Saved
        } catch (e: ApiException) {
            if (e.code != "AGREEMENT_NEEDED") throw e
            FollowAnswer.AgreementNeeded
        }

    override suspend fun unfollow(
        session: AuthenticatedSession,
        target: FollowTarget,
    ) {
        perform {
            val brands = api.clients(session).brands
            when (target.kind) {
                FollowTarget.Kind.Brand -> brands.unfollowBrand(target.id)
                FollowTarget.Kind.Product -> brands.unfollowProduct(target.id)
            }
        }
    }

    override suspend fun newsSeen(
        session: AuthenticatedSession,
        target: FollowTarget,
    ) = perform<Unit> {
        val brands = api.clients(session).brands
        when (target.kind) {
            FollowTarget.Kind.Brand -> brands.createBrandNewsView(target.id)
            FollowTarget.Kind.Product -> brands.createProductNewsView(target.id)
        }
    }

    override suspend fun sharing(session: AuthenticatedSession) = perform { api.clients(session).brands.listSharedCompanies() }.companies

    override suspend fun stopSharing(
        session: AuthenticatedSession,
        id: UUID,
    ) = perform<Unit> { api.clients(session).brands.stopSharingWithCompany(id) }

    private companion object {
        const val PAGE_SIZE = 100L
    }
}
