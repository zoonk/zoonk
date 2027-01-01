package com.zoonk.android.feature.brands

import com.zoonk.android.data.ANA
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.value
import com.zoonk.android.feature.onboarding.Refusal
import com.zoonk.android.feature.onboarding.WriteOutcome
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
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Test
import java.util.UUID

@OptIn(ExperimentalCoroutinesApi::class)
class BrandsStoreTest {
    private val dispatcher = StandardTestDispatcher()
    private val session = FakeSession(AuthenticatedSession(ANA, "token", "local"))
    private val cache = AppCache(session, CoroutineScope(SupervisorJob() + dispatcher))
    private val halden = UUID.fromString("00000000-0000-4000-8000-0000000000b1")

    @Test
    fun followingAProductShowsItAtOnceAndReadsItsCompanyAgainForTheAgreementTheyShare() =
        runTest(dispatcher) {
            val company = FollowTarget(halden, FollowTarget.Kind.Brand)
            val bike = FollowTarget(UUID.fromString("00000000-0000-4000-8000-0000000000b2"), FollowTarget.Kind.Product)
            val store = BrandsStore(FakeBrandsApi(halden), cache)
            val pages = listOf(company, bike).map { page -> launch { store.followState[page].shown.collect {} } }
            val list = launch { store.followed["en"].shown.collect {} }
            advanceUntilIdle()

            val state = { page: FollowTarget ->
                store.followState[page]
                    .state.value.value
            }
            assertEquals(BrandFollowState(following = false, needsAgreement = true), state(company))

            assertEquals(MutationResult.Done(FollowAnswer.AgreementNeeded), store.follow(bike, agreed = false))
            assertEquals(BrandFollowState(following = false, needsAgreement = true), state(bike))

            assertEquals(MutationResult.Done(FollowAnswer.Saved), store.follow(bike, agreed = true))
            assertEquals(BrandFollowState(following = true, needsAgreement = false), state(bike))

            advanceUntilIdle()
            assertEquals(BrandFollowState(following = false, needsAgreement = false), state(company))
            assertEquals(true, store.isListedAsFollowed(bike, "en"))

            assertEquals(MutationResult.Done(Unit), store.unfollow(bike))
            advanceUntilIdle()
            assertEquals(BrandFollowState(following = false, needsAgreement = true), state(company))
            assertEquals(false, store.isListedAsFollowed(bike, "en"))
            (pages + list).forEach { it.cancel() }
        }

    @Test
    fun aListShowsItsFirstBrandsAtOnceAndKeepsThemWhenTheRestFails() =
        runTest(dispatcher) {
            val api = FakeBrandsApi(halden)
            val store = BrandsStore(api, cache)
            val list = BrandList("en")
            val names = {
                store.list[list]
                    .state.value.value
                    ?.brands
                    ?.map { it.name }
            }
            store.list[list].load()
            assertEquals(listOf("Halden Bikes"), names())

            api.restFails = true
            assertEquals(false, store.more(list))
            assertEquals(listOf("Halden Bikes"), names())

            api.restFails = false
            assertEquals(true, store.more(list))
            assertEquals(listOf("Halden Bikes", "Kite Calendar"), names())
            assertEquals(
                null,
                store.list[list]
                    .state.value.value
                    ?.nextCursor,
            )
        }

    @Test
    fun whatAPlanStillNeedsIsAnAnswerNotAFailure() =
        runTest(dispatcher) {
            val answers =
                listOf("CONSENT_NEEDED" to 409, "OPENING_CLOSED" to 409, "PLUS_REQUIRED" to 402).map { (code, status) ->
                    val store = JobPlansStore({ _, _, _ -> throw ApiException(ApiError.Unavailable, code, status) }, cache)
                    store.prepare(BrandJob("halden", "mechanic"), agreed = false, language = "en")
                }
            assertEquals(
                listOf(CompanyPlanStart.ConsentNeeded, CompanyPlanStart.JobClosed, CompanyPlanStart.SubscriptionNeeded),
                answers.map { (it as WriteOutcome.Done).value },
            )

            session.session = null
            val visitor = JobPlansStore({ _, _, _ -> unused() }, cache)
            assertEquals(
                WriteOutcome.Refused(Refusal.SignUpRequired),
                visitor.prepare(BrandJob("halden", "mechanic"), agreed = false, language = "en"),
            )
        }
}

/** One company, whose followers agree first. */
private class FakeBrandsApi(
    private val id: UUID,
) : BrandsApi {
    private var followed = emptySet<FollowTarget>()
    var restFails = false

    override suspend fun followed(
        session: AuthenticatedSession,
        language: String,
    ) = FollowedBrands(
        following = emptyList(),
        products =
            followed.map { target ->
                FollowedProduct(
                    brand = brand(id, "Halden Bikes"),
                    id = target.id,
                    imageUrl = null,
                    isNew = false,
                    line = null,
                    name = "Rain Bike",
                    news = null,
                    slug = "rain-bike",
                )
            },
    )

    override suspend fun followState(
        session: AuthenticatedSession,
        target: FollowTarget,
    ) = BrandFollowState(following = target in followed, needsAgreement = followed.isEmpty())

    override suspend fun follow(
        session: AuthenticatedSession,
        target: FollowTarget,
        agreed: Boolean,
    ): FollowAnswer {
        if (!agreed) return FollowAnswer.AgreementNeeded
        followed += target
        return FollowAnswer.Saved
    }

    override suspend fun unfollow(
        session: AuthenticatedSession,
        target: FollowTarget,
    ) {
        followed -= target
    }

    override suspend fun brands(
        list: BrandList,
        cursor: String?,
        limit: Int?,
    ): BrandPage {
        if (cursor == null) return BrandPage(listOf(brand(id, "Halden Bikes")), nextCursor = "1")
        if (restFails) throw ApiException(ApiError.Network)
        // One listed since moved the first brand onto this page too.
        return BrandPage(listOf(brand(id, "Halden Bikes"), brand(UUID.randomUUID(), "Kite Calendar")), nextCursor = null)
    }

    private fun brand(
        id: UUID,
        name: String,
    ) = BrandSummary(null, null, id, true, true, null, null, name, name.lowercase())

    override suspend fun profile(
        slug: String,
        language: String,
    ): BrandProfile = unused()

    override suspend fun lesson(address: PageLessonAddress): CompanyLesson = unused()

    override suspend fun course(course: CourseInLanguage): CompanyCourse = unused()

    override suspend fun lessonWords(brand: BrandInLanguage): Map<UUID, SaidInLesson> = unused()

    override suspend fun countVisit(
        session: AuthenticatedSession?,
        brandSlug: String,
        lessonId: UUID,
        visit: LessonVisitInput,
    ): Unit = unused()

    override suspend fun ask(
        brandSlug: String,
        input: CompanyAskInput,
    ): Unit = unused()

    override suspend fun jobs(brandSlug: String): List<BrandOpeningSummary> = unused()

    override suspend fun job(
        job: BrandJob,
        language: String,
    ): BrandOpening = unused()

    override suspend fun product(product: ProductInLanguage): BrandProduct = unused()

    override suspend fun knownLines(
        session: AuthenticatedSession,
        openingId: UUID,
    ): Set<UUID> = unused()

    override suspend fun news(
        session: AuthenticatedSession,
        language: String,
    ): FollowedBrand? = null

    override suspend fun newsSeen(
        session: AuthenticatedSession,
        target: FollowTarget,
    ): Unit = unused()

    override suspend fun sharing(session: AuthenticatedSession): List<SharedCompany> = emptyList()

    override suspend fun stopSharing(
        session: AuthenticatedSession,
        id: UUID,
    ): Unit = unused()
}

private fun unused(): Nothing = error("Not asked for here")
