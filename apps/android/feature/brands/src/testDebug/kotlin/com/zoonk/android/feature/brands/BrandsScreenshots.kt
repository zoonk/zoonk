package com.zoonk.android.feature.brands

import androidx.activity.ComponentActivity
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.isRoot
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onLast
import androidx.lifecycle.SavedStateHandle
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.window.testing.layout.WindowLayoutInfoPublisherRule
import com.zoonk.android.data.ANA
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.SignInResult
import com.zoonk.android.data.Visit
import com.zoonk.android.data.account
import com.zoonk.android.feature.onboarding.AttachedSource
import com.zoonk.android.feature.onboarding.FakeOnboardingApi
import com.zoonk.android.feature.onboarding.MaterialKind
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.WriteOutcome
import com.zoonk.android.feature.onboarding.start.MaterialBox
import com.zoonk.android.feature.onboarding.start.MaterialGoalBox
import com.zoonk.android.ui.components.GoalBox
import com.zoonk.android.ui.scaffold.unfoldBook
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.ApiJson
import com.zoonk.api.models.BrandKind
import com.zoonk.api.models.BrandOpening
import com.zoonk.api.models.BrandOpeningSummary
import com.zoonk.api.models.BrandProfile
import com.zoonk.api.models.BrandProfileCoursesInner
import com.zoonk.api.models.BrandRequest
import com.zoonk.api.models.FollowedBrand
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.util.UUID

/**
 * Review screenshots of the brands: the list, a page, what a request came to, the one question before a plan and a job,
 * written only on demand: `./gradlew :feature:brands:testDebugUnitTest --tests '*BrandsScreenshots*' --rerun
 * -Pzoonk.shots=<folder>`.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class BrandsScreenshots {
    @get:Rule(order = 0)
    val folds = WindowLayoutInfoPublisherRule()

    @get:Rule(order = 1)
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phone() = capture("phone")

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun phoneDark() = capture("phone-dark", dark = true)

    @Test
    @Config(qualifiers = "pt-rBR-w411dp-h891dp-xxhdpi")
    fun phonePortuguese() = capture("phone-pt")

    @Test
    @Config(qualifiers = "ja-w411dp-h891dp-xxhdpi")
    fun phoneJapanese() = capture("phone-ja")

    @Test
    @Config(qualifiers = "w411dp-h1800dp-xxhdpi")
    fun phoneAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("phone-font200")
    }

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun book() = capture("book", fold = true)

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun tablet() = capture("tablet")

    private fun capture(
        name: String,
        dark: Boolean = false,
        fold: Boolean = false,
    ) {
        var index by mutableIntStateOf(0)
        compose.setContent {
            ZoonkTheme(darkTheme = dark) { Surface { key(index) { screens[index].second() } } }
        }
        if (fold) compose.unfoldBook(folds)
        screens.indices.forEach { screen ->
            index = screen
            compose.waitForIdle()
            val picture =
                compose
                    .onAllNodes(isRoot())
                    .onLast()
                    .captureRender(showsFailure = screens[screen].first in LIST_FAILURES)
                    .asAndroidBitmap()
            writeRender(File(folder, "${screens[screen].first}-$name.png").apply { parentFile?.mkdirs() }, picture)
        }
    }

    private val screens =
        listOf<Pair<String, @Composable () -> Unit>>(
            "brands-first" to { Brands(BrandRows(more = MORE)) },
            "brands-following" to { Brands(BrandRows(FOLLOWING, MORE.drop(1))) },
            "brands-visitor" to { Brands(BrandRows(more = MORE.map { it.copy(follow = null) })) },
            "brands-no-match" to { Brands(BrandRows(more = MORE), typed = "Kayaks") },
            "brands-search-failed" to { Brands(BrandRows(more = MORE), typed = "Trail", rest = UNREAD) },
            "brands-visitor-rest-failed" to { Brands(BrandRows(more = MORE.map { it.copy(follow = null) }), rest = UNREAD) },
            "follow-question" to { FollowAgreement(HALDEN.mark, busy = false, onAgree = {}, onDismiss = {}) },
            "profile" to { Page(HALDEN, JOBS) },
            "profile-photo" to { Page(HALDEN, JOBS, photo = true) },
            "profile-zoonk" to { Page(LUMEN, emptyList()) },
            "ask-reading" to { Asked("reading") },
            "ask-understood" to { Asked("helps") },
            "ask-beyond" to { Asked("beyond") },
            "ask-failed" to { Asked("failed") },
            "ask-continue" to { Continue("Maya Chen", "maya") },
            "ask-continue-unnamed" to { Continue(name = "", username = null) },
            "job" to { JobPage(MECHANIC, HALDEN.mark, plan(), {}, {}, {}) },
            "job-closed" to { JobPage(MECHANIC.copy(isOpen = false), HALDEN.mark, plan(), {}, {}, {}) },
            "job-closed-others" to
                { JobPage(MECHANIC.copy(isOpen = false), HALDEN.mark, plan(), {}, {}, {}, onOtherJobs = {}) },
            "job-subscribe" to { JobPage(MECHANIC, HALDEN.mark, stoppedPlan(CompanyPlanStart.SubscriptionNeeded), {}, {}, {}) },
        )

    @Composable
    private fun Brands(
        rows: BrandRows,
        typed: String = "",
        rest: RestOfList? = null,
    ) = BrandsPage(LoadState.Loaded(rows), rememberTextFieldState(typed), FoundBrands(), rest, emptySet(), false, {}, {}, {}, {}, {}, {})

    @Composable
    private fun Page(
        brand: BrandProfile,
        jobs: List<BrandOpeningSummary>,
        photo: Boolean = false,
    ) = BrandPage(brand, jobs, following = false, saving = false, onFollow = {}, navigate = {}, onBack = {}) { example ->
        if (brand.kind.isCompany) {
            val box = remember { materialBox(photo) }
            MaterialGoalBox(box, MATERIAL.sources, {}, placeholder = example) {}
        } else {
            GoalBox(rememberTextFieldState(), {}, placeholder = example)
        }
    }

    @Composable
    private fun Asked(status: String) {
        val request = request(status)
        UnderstoodAsk(request, request.status, GenerationRun(), plan(), AskRestart({}, busy = false, error = null), {}, {}, {}, {}, {})
    }

    @Composable
    private fun Continue(
        name: String,
        username: String?,
    ) = ContinueToBrandSheet(HALDEN.mark, account(ANA).user.copy(name = name, username = username), false, null, {}, {})

    @Composable
    private fun plan() = remember { CompanyPlanViewModel(SavedStateHandle()) { WriteOutcome.Failed } }

    @Composable
    private fun stoppedPlan(answer: CompanyPlanStart) =
        remember { CompanyPlanViewModel(SavedStateHandle()) { WriteOutcome.Done(answer) }.apply { start() } }

    /** The company's own box, as someone finds it or with a photo in it. */
    private fun materialBox(photo: Boolean) =
        MaterialBox(MATERIAL, SavedStateHandle(), "company", SCOPE, Visit()) { _, _, _ -> }.apply {
            if (photo) composer.show(listOf(AttachedSource(id(5).toString(), "IMG_2043.jpg", kind = MaterialKind.Photo)))
        }

    private companion object {
        val SCOPE by lazy { CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate) }

        val MATERIAL by lazy {
            val session = FakeSession(AuthenticatedSession(ANA, "token", "local"))
            OnboardingStore(FakeOnboardingApi(), AppCache(session, SCOPE), session) { SignInResult.SignedIn }
        }

        val LIST_FAILURES = setOf("brands-search-failed", "brands-visitor-rest-failed")
        val UNREAD = RestOfList(cursor = null, isLoading = false, failed = true) {}

        fun row(
            number: Int,
            name: String,
            line: String?,
            color: String? = null,
        ) = BrandRow(
            id(number),
            name.lowercase().replace(' ', '-'),
            BrandMark(name, color = color, ownPage = line != null),
            line,
            Follow(),
        )

        fun id(number: Int): UUID = UUID.fromString("00000000-0000-4000-8000-00000000000$number")

        val MORE =
            listOf(
                row(1, "Halden Bikes", "Keep a bike running well.", "#0f766e"),
                row(2, "Kite Calendar", "Let people book your time.", "#4f46e5"),
                row(3, "Marlow Coffee", "Make better coffee at home.", "#92400e"),
                row(4, "Tide Robotics and Warehouse Automation", "Give repetitive work to a robot.", "#facc15"),
                row(5, "Lumen Cameras", null),
            )

        val FOLLOWING: List<FollowedBrand> =
            ApiJson.decodeFromString(
                """[{"color":"#0f766e","id":"${id(1)}","kind":"company","line":null,"logo":null,"name":"Halden Bikes","slug":"halden-bikes",
                "isNew":true,"news":{"courseId":null,"courseSlug":null,"publishedAt":"2026-12-20T10:00:00.000Z","title":"Fit the new Trail rack"},"productNames":["Trail rack"]},
                {"color":null,"id":"${id(
                    6,
                )}","kind":"zoonk","line":null,"logo":null,"name":"North Paper","slug":"north-paper","isNew":false,"news":null,"productNames":[]}]""",
            )

        fun profile(
            name: String,
            kind: BrandKind,
            question: String?,
            example: String?,
            product: String,
        ): BrandProfile =
            ApiJson
                .decodeFromString<BrandProfile>(
                    """{"color":null,"id":"${id(1)}","kind":"zoonk","line":null,"logo":null,"name":"$name","slug":"brand","courses":[],
                    "example":null,"problems":[],"products":[{"id":"${id(8)}","name":"$product"}],"question":null,"url":null}""",
                ).copy(
                    kind = kind,
                    color = "#0f766e",
                    domain = "haldenbikes.example".takeIf { kind == BrandKind.COMPANY },
                    question = question,
                    example = example,
                    courses = listOf(BrandProfileCoursesInner(id(9), "fit-the-new-trail-rack", "Fit the new Trail rack")),
                )

        val HALDEN =
            profile("Halden Bikes", BrandKind.COMPANY, "What do you want to fix on your bike?", "stop my chain slipping on hills", "Trail")
        val LUMEN = profile("Lumen Cameras", BrandKind.ZOONK, null, null, "Lumen One")

        val MECHANIC =
            BrandOpening(
                id = id(7),
                place = "Copperhill, Colorado",
                slug = "workshop-mechanic",
                team = "Workshop",
                title = "Workshop Mechanic",
                applyUrl = "https://haldenbikes.example/jobs/1",
                asks =
                    listOf(
                        "Check chains and say if the cassette is worn",
                        "Fit chains and set gears",
                        "Turn a customer’s wheels tubeless",
                        "Tell a customer kindly when a repair isn’t worth it",
                    ),
                isOpen = true,
                isPaidByCompany = false,
            )
        val JOBS =
            listOf(
                BrandOpeningSummary(id(7), "Copperhill, Colorado", "workshop-mechanic", "Workshop", "Workshop Mechanic"),
                BrandOpeningSummary(id(8), null, "product-designer", null, "Product Designer"),
            )

        fun request(status: String): BrandRequest {
            val products =
                """[{"id":"${id(8)}","imageUrl":null,"line":"Shows when a chain is worn.","name":"Trail"},
                {"id":"${id(9)}","imageUrl":null,"line":"Removes the last link without bending it.","name":"Chain tool"}]"""
            return ApiJson.decodeFromString(
                """{"answer":null,"company":{"color":"#0f766e","domain":"haldenbikes.example","logo":null,"name":"Halden Bikes","slug":"halden-bikes"},
                "fileLine":${if (status == "helps") "\"The chain is 0.8% longer than new.\"" else "null"},
                "files":[{"id":"${id(5)}","kind":"photo"}],"generationId":null,"goalId":null,"id":"${id(4)}","language":"en",
                "need":null,"products":${if (status == "helps") products else "[]"},"status":"$status","words":"stop my chain slipping on hills"}""",
            )
        }
    }
}
