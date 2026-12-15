package com.zoonk.android.feature.onboarding

import androidx.activity.ComponentActivity
import androidx.compose.material3.Surface
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.data.SignInResult
import com.zoonk.android.data.StepState
import com.zoonk.android.data.StepTimes
import com.zoonk.android.feature.onboarding.setup.LocalSetupWait
import com.zoonk.android.feature.onboarding.setup.LocalSetupWarmUp
import com.zoonk.android.feature.onboarding.setup.NoticeReading
import com.zoonk.android.feature.onboarding.setup.PlacementWaiting
import com.zoonk.android.feature.onboarding.setup.PlanBuilding
import com.zoonk.android.feature.onboarding.setup.PlanNext
import com.zoonk.android.feature.onboarding.setup.PlanRevealStep
import com.zoonk.android.feature.onboarding.setup.PlanSoFar
import com.zoonk.android.feature.onboarding.setup.RevealDoors
import com.zoonk.android.feature.onboarding.setup.SetupColumn
import com.zoonk.android.feature.onboarding.setup.SetupWaitContext
import com.zoonk.android.feature.plan.FakePlanApi
import com.zoonk.android.feature.plan.PlanStore
import com.zoonk.android.feature.warmup.WARM_UP_ID
import com.zoonk.android.feature.warmup.WarmUpStore
import com.zoonk.android.feature.warmup.beekeepingDeck
import com.zoonk.android.feature.warmup.rememberReadyHold
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.scaffold.PageFold
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.tapForRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.ExamDocument
import com.zoonk.api.models.PathOnboardingLibraryCourse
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

/**
 * Review screenshots of the setup's waits with the goal's guesses, written only on demand:
 * `./gradlew :feature:onboarding:testDebugUnitTest --tests '*WarmUpScreenshots*' --rerun -Pzoonk.shots=<folder>`.
 * Each plays one learner through the plan's wait, an exam notice's reading on the plan step (its connection lost and
 * back) and the time question, and placement's wait: a guess on each, then the work ready while they're still guessing,
 * its way on pinned to the page's bottom.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class WarmUpScreenshots {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun compact() = capture("compact")

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun libraryCourseOffer() {
        val course =
            PathOnboardingLibraryCourse("zoonk", 2, java.util.UUID.fromString("11111111-1111-4111-8111-111111111111"), "atoms", "Atoms")
        compose.setContent {
            ZoonkTheme {
                Surface {
                    CompositionLocalProvider(LocalSetupWait provides SetupWaitContext(course = course, onOpenCourse = {})) {
                        SetupColumn(null) { PlanBuilding(MAPPING, onRetry = null) }
                    }
                }
            }
        }
        write("library-course-offer-phone")
    }

    @Test
    @Config(qualifiers = "w700dp-h1200dp-xhdpi")
    fun medium() = capture("medium")

    @Test
    @Config(qualifiers = "w1280dp-h900dp-land-xhdpi")
    fun expanded() = capture("expanded")

    @Test
    @Config(qualifiers = "w411dp-h1400dp-night-xxhdpi")
    fun darkMoreContrast() = capture("dark-more-contrast", dark = true, moreContrast = true)

    /** A phone's height, so the held wait's pinned button shows under content that runs past the screen. */
    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun twiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("font200")
    }

    /** An open book: the wait and its pinned button on the page before the fold, the plan so far after it. */
    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun book() = capture("book", fold = PageFold(start = 418.dp, end = 434.dp, bounds = Rect.Zero))

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun lastGuessAtLargeText() {
        RuntimeEnvironment.setFontScale(2f)
        val session = FakeSession(AuthenticatedSession("ana", "token-a", "local-a"))
        val cache = AppCache(session, CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate))
        val deck = beekeepingDeck()
        val warmUps = WarmUpStore({ _, _ -> deck.copy(cards = deck.cards.take(1)) }, cache, session)
        kotlinx.coroutines.runBlocking { warmUps.decks[WARM_UP_ID].prepare() }
        compose.setContent {
            ZoonkTheme {
                Surface {
                    CompositionLocalProvider(LocalSetupWarmUp provides warmUps) {
                        SetupColumn(null) {
                            PlanBuilding(MAPPING, onRetry = null, hold = rememberReadyHold(false), next = PlanNext.Plan)
                        }
                    }
                }
            }
        }
        compose.onNodeWithText("To put the bees to sleep").performScrollTo().tapForRender()
        compose.waitForIdle()
        write("last-guess-200")
    }

    private fun capture(
        name: String,
        dark: Boolean = false,
        moreContrast: Boolean = false,
        fold: PageFold? = null,
    ) {
        val session = FakeSession(AuthenticatedSession("ana", "token-a", "local-a"))
        val cache = AppCache(session, CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate))
        val warmUps = WarmUpStore({ _, _ -> beekeepingDeck() }, cache, session)
        // Its own places in the deck, so the documents' reading shows the first cards and placement still has its last.
        val readingWarmUps = WarmUpStore({ _, _ -> beekeepingDeck() }, cache, session)
        val planApi = FakePlanApi().apply { shownPlan = planOf(ready = false) }
        val plans = PlanStore(planApi, cache)
        val readingPlanApi = FakePlanApi().apply { shownPlan = planOf(notice = "reading") }
        val readingPlans = PlanStore(readingPlanApi, cache)
        val store = OnboardingStore(FakeOnboardingApi(), cache, session) { SignInResult.SignedIn }
        var scene by mutableIntStateOf(0)
        var scheduleReady by mutableStateOf(false)
        var noticeRead by mutableStateOf(false)
        var placementReady by mutableStateOf(false)

        kotlinx.coroutines.runBlocking {
            warmUps.decks[WARM_UP_ID].prepare()
            readingWarmUps.decks[WARM_UP_ID].prepare()
        }
        compose.setContent {
            ZoonkTheme(darkTheme = dark, moreContrast = moreContrast) {
                Surface {
                    CompositionLocalProvider(LocalSetupWarmUp provides warmUps) {
                        SetupColumn(fold, aside = fold?.let { { PlanSoFar(examGoal()) } }) {
                            key(scene) {
                                when (scene) {
                                    0 -> {
                                        PlanRevealStep(
                                            examGoal(),
                                            isGuest = false,
                                            run = MAPPING,
                                            onRetryRun = {},
                                            plans = plans,
                                            store = store,
                                            navigator = rememberAppNavigator(),
                                            doors = RevealDoors(),
                                        )
                                    }

                                    1 -> {
                                        val hold = rememberReadyHold(scheduleReady)
                                        PlanBuilding(MAPPING, onRetry = null, hold = hold, next = PlanNext.Plan)
                                    }

                                    2 -> {
                                        CompositionLocalProvider(LocalSetupWarmUp provides readingWarmUps) {
                                            PlanRevealStep(
                                                examGoal(),
                                                isGuest = false,
                                                run = MAPPING,
                                                onRetryRun = {},
                                                plans = readingPlans,
                                                store = store,
                                                navigator = rememberAppNavigator(),
                                                doors = RevealDoors(),
                                            )
                                        }
                                    }

                                    3 -> {
                                        CompositionLocalProvider(LocalSetupWarmUp provides readingWarmUps) {
                                            val hold = rememberReadyHold(noticeRead)
                                            NoticeReading(
                                                ExamDocument.NOTICE,
                                                lastEdition = false,
                                                WARM_UP_ID,
                                                failure = null,
                                                onRetry = null,
                                                hold,
                                                PlanNext.Plan,
                                            )
                                        }
                                    }

                                    else -> {
                                        PlacementWaiting(
                                            run = MAPPING,
                                            onRetry = {},
                                            hold = rememberReadyHold(placementReady),
                                            pending = false,
                                            failed = false,
                                            onSkip = {},
                                            onboarding = true,
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        compose.waitForIdle()
        write("plan-wait-$name")
        compose.onNodeWithText("To put the bees to sleep").performScrollTo().tapForRender()
        compose.waitForIdle()
        write("plan-wait-guessed-$name")
        planApi.shownPlan = planOf()
        compose.mainClock.advanceTimeBy(3_500)
        compose.waitForIdle()
        write("plan-wait-ready-$name")

        scene = 1
        compose.waitForIdle()
        compose.onNodeWithText("8").performScrollTo().tapForRender()
        scheduleReady = true
        compose.waitForIdle()
        write("time-wait-ready-$name")

        scene = 2
        compose.waitForIdle()
        write("plan-reading-$name")
        compose.onNodeWithText("To put the bees to sleep").performScrollTo().tapForRender()
        readingPlanApi.planFailure = ApiException(ApiError.Network)
        compose.mainClock.advanceTimeBy(10_500)
        compose.waitForIdle()
        write("plan-reading-connection-lost-$name")
        readingPlanApi.planFailure = null
        readingPlanApi.shownPlan = planOf()
        compose.onNodeWithText(appString(R.string.generation_reconnect)).performScrollTo().tapForRender()
        compose.mainClock.advanceTimeBy(3_500)
        compose.waitForIdle()
        write("plan-reading-ready-$name")

        scene = 3
        compose.waitForIdle()
        compose.onNodeWithText("8").performScrollTo().tapForRender()
        noticeRead = true
        compose.waitForIdle()
        write("time-reading-ready-$name")

        scene = 4
        compose.waitForIdle()
        write("placement-wait-$name")
        compose.onNodeWithText("A summer worker").performScrollTo().tapForRender()
        placementReady = true
        compose.mainClock.advanceTimeBy(3_500)
        compose.waitForIdle()
        write("placement-wait-ready-$name")
    }

    private fun write(name: String) {
        val bitmap = compose.onRoot().captureRender().asAndroidBitmap()
        val file = File(folder, "$name.png").apply { parentFile?.mkdirs() }
        writeRender(file, bitmap)
        println("Screenshot ${file.path}")
    }

    private companion object {
        val MAPPING =
            GenerationRun(
                status = GenerationRun.Status.Following,
                steps = mapOf("understandGoal" to StepState.Completed, "buildSkillGraph" to StepState.Started),
                stepTimes = mapOf("understandGoal" to StepTimes(started = 0, completed = 8_000)),
                skillName = "Prepare colonies for winter",
                warmUpId = WARM_UP_ID,
            )
    }
}
