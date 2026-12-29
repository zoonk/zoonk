package com.zoonk.android.feature.brands

import com.zoonk.android.data.ANA
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.value
import com.zoonk.android.feature.onboarding.Refusal
import com.zoonk.android.feature.onboarding.WriteOutcome
import com.zoonk.api.models.AcademyCoursePlanInput
import com.zoonk.api.models.BrandCourse
import com.zoonk.api.models.BrandCourseProduct
import com.zoonk.api.models.BrandFollowState
import com.zoonk.api.models.BrandOpening
import com.zoonk.api.models.BrandOpeningSummary
import com.zoonk.api.models.BrandProduct
import com.zoonk.api.models.BrandProfile
import com.zoonk.api.models.BrandRequest
import com.zoonk.api.models.BrandRequestInput
import com.zoonk.api.models.BrandSummary
import com.zoonk.api.models.FollowedBrand
import com.zoonk.api.models.FollowedProduct
import com.zoonk.api.models.OpeningPlanInput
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
    fun aCourseLinkInAnotherLanguageOpensTheCourseInsteadOfTheCompany() =
        runTest(dispatcher) {
            val chain = course("chain")
            val linked = mapOf("corrente" to chain, "freio" to course("freio"))
            val store = BrandsStore(FakeBrandsApi(UUID.randomUUID(), linked), cache)
            // The page in the app's language holds one course, and one of the links names another edition.
            val brand = profile(chain)

            suspend fun open(slug: String): BrandCourseOpening {
                if (brand.holds(slug)) return brand.openingOf(slug, read = null)
                val read = store.course[CourseInLanguage("halden", slug, "en")]
                read.load()
                return brand.openingOf(slug, read.state.value)
            }

            assertEquals(BrandCourseOpening.Course(chain), open("chain"))
            assertEquals(BrandCourseOpening.Course(chain), open("corrente"))
            assertEquals(BrandCourseOpening.Course(course("freio")), open("freio"))
            assertEquals(BrandCourseOpening.Company, open("nothing"))
            assertEquals(
                BrandCourseOpening.Reading(LoadState.Failed(ApiError.Network)),
                brand.openingOf("unread", LoadState.Failed(ApiError.Network)),
            )
        }

    private fun course(slug: String) =
        BrandCourse(
            byZoonk = false,
            id = UUID.nameUUIDFromBytes(slug.toByteArray()),
            imageUrl = null,
            isHowTo = false,
            lessonCount = 1,
            lessons = listOf(slug),
            line = slug,
            product = BrandCourseProduct(UUID.nameUUIDFromBytes(byteArrayOf()), "Bikes", "bikes"),
            slug = slug,
            title = slug,
            topicId = null,
        )

    private fun profile(course: BrandCourse) =
        BrandProfile(
            allCourses = listOf(course),
            color = null,
            domain = null,
            hasJobs = false,
            id = UUID.randomUUID(),
            isClaimed = true,
            isVerified = true,
            line = null,
            links = emptyList(),
            logo = null,
            name = "Halden Bikes",
            products = emptyList(),
            slug = "halden",
            topics = emptyList(),
            url = null,
        )

    @Test
    fun whatAPlanStillNeedsIsAnAnswerNotAFailure() =
        runTest(dispatcher) {
            val answers =
                listOf("CONSENT_NEEDED" to 409, "OPENING_CLOSED" to 409, "PLUS_REQUIRED" to 402).map { (code, status) ->
                    val store = BrandRequestsStore(RefusingRequests(code, status), cache) { null }
                    store.prepare(BrandJob("halden", "mechanic"), agreed = false, language = "en")
                }
            assertEquals(
                listOf(CompanyPlanStart.ConsentNeeded, CompanyPlanStart.JobClosed, CompanyPlanStart.SubscriptionNeeded),
                answers.map { (it as WriteOutcome.Done).value },
            )

            session.session = null
            val visitor = BrandRequestsStore(RefusingRequests("UNUSED", 500), cache) { null }
            assertEquals(
                WriteOutcome.Refused(Refusal.SignUpRequired),
                visitor.prepare(BrandJob("halden", "mechanic"), agreed = false, language = "en"),
            )
        }

    @Test
    fun aCourseTheCompanyTookAwayIsNotAFailedPlan() =
        runTest(dispatcher) {
            val store = BrandRequestsStore(RefusingRequests("NOT_FOUND", 404, ApiError.NotFound), cache) { null }

            assertEquals(
                CompanyPlanStart.CourseGone,
                (store.startCourse("halden", UUID.randomUUID(), agreed = false, language = "en") as WriteOutcome.Done).value,
            )
        }
}

/** One company, whose followers agree first. */
private class FakeBrandsApi(
    private val id: UUID,
    private val linked: Map<String, BrandCourse> = emptyMap(),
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

    override suspend fun course(course: CourseInLanguage): BrandCourse = linked[course.slug] ?: throw ApiException(ApiError.NotFound)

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

private class RefusingRequests(
    private val code: String,
    private val status: Int,
    private val error: ApiError = ApiError.Unavailable,
) : BrandRequestsApi {
    override suspend fun prepare(
        session: AuthenticatedSession,
        job: BrandJob,
        input: OpeningPlanInput,
    ): Unit = throw ApiException(error, code, status)

    override suspend fun startCourse(
        session: AuthenticatedSession,
        brandSlug: String,
        courseId: UUID,
        input: AcademyCoursePlanInput,
    ): Unit = throw ApiException(error, code, status)

    override suspend fun send(
        session: AuthenticatedSession,
        brandSlug: String,
        input: BrandRequestInput,
    ): BrandRequest = unused()

    override suspend fun read(
        session: AuthenticatedSession,
        id: String,
    ): BrandRequest = unused()

    override suspend fun readAgain(
        session: AuthenticatedSession,
        id: String,
    ): BrandRequest = unused()

    override suspend fun start(
        session: AuthenticatedSession,
        id: String,
        agreed: Boolean,
    ): Unit = unused()
}

private fun unused(): Nothing = error("Not asked for here")
