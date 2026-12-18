package com.zoonk.android.feature.onboarding

import android.graphics.Bitmap
import androidx.activity.ComponentActivity
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.GenerationFailure
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.data.SignInResult
import com.zoonk.android.feature.catalog.FakeReadyLessonApi
import com.zoonk.android.feature.catalog.ReadyLessonStore
import com.zoonk.android.feature.catalog.readyLessons
import com.zoonk.android.feature.onboarding.setup.GoalSetupScreen
import com.zoonk.android.feature.onboarding.setup.PlacementWaiting
import com.zoonk.android.feature.onboarding.setup.SetupColumn
import com.zoonk.android.feature.onboarding.start.StartGoalScreen
import com.zoonk.android.feature.plan.FakePlanApi
import com.zoonk.android.feature.plan.PlanStore
import com.zoonk.android.feature.wait.SetupStrip
import com.zoonk.android.feature.wait.SetupWait
import com.zoonk.android.feature.wait.StoppedStrip
import com.zoonk.android.feature.wait.TryLessons
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.tapForRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.Generation
import com.zoonk.api.models.PathGoal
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
 * Review screenshots of the play first onboarding, written only on demand:
 * `./gradlew :feature:onboarding:testDebugUnitTest --tests '*PlayFirstScreenshots*' --rerun -Pzoonk.shots=<folder>`.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class PlayFirstScreenshots {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun compact() = capture("compact")

    @Test
    @Config(qualifiers = "w700dp-h1000dp-xhdpi")
    fun medium() = capture("medium")

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun expanded() = capture("expanded")

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun compactDarkMoreContrast() = capture("compact-dark-more-contrast", dark = true, moreContrast = true)

    @Test
    @Config(qualifiers = "w411dp-h1800dp-xxhdpi")
    fun compactAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("compact-font200")
    }

    /** "Try a lesson" opens the lessons in the question's place, and "Edit" opens what was read. */
    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun opened() {
        compose.setContent { ZoonkTheme { Surface { Setup(writingSetup()) } } }
        compose.waitForIdle()
        compose.onNodeWithText(appString(R.string.wait_try_lesson)).tapForRender()
        compose.waitForIdle()
        write("wait-lessons-compact", compose.onRoot().captureRender().asAndroidBitmap())
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun editedChoice() {
        val api = FakeOnboardingApi().apply { draft = understoodDraft(understanding = learnGoal(), opening = OPENING, guide = TAILOR) }
        compose.setContent { ZoonkTheme { Surface { Start(api) } } }
        compose.waitForIdle()
        compose.onNodeWithText(appString(R.string.onboarding_edit)).tapForRender()
        compose.waitForIdle()
        write("choice-edit-compact", compose.onRoot().captureRender().asAndroidBitmap())
    }

    /** Lesson 1's reads kept failing after its run's updates ended: the wait offers Reconnect over the question. */
    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun lostCompact() = lost("compact")

    @Test
    @Config(qualifiers = "w700dp-h1000dp-xhdpi")
    fun lostMedium() = lost("medium")

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun lostExpanded() = lost("expanded")

    private fun lost(name: String) {
        var reads = 0
        val api =
            FakeOnboardingApi().apply {
                setup = {
                    reads++
                    if (reads > 1) throw ApiException(ApiError.Network)
                    setupView(listOf("level", "purpose", "plan"), planReady = false, firstLesson = WRITING)
                }
                generationId = { "run-1" }
                generationStatus = Generation.Status.COMPLETED
            }
        compose.setContent { ZoonkTheme { Surface { Setup(api) } } }
        compose.mainClock.advanceTimeBy(LOST_AFTER_MILLIS)
        compose.waitForIdle()
        write("wait-lost-$name", compose.onRoot().captureRender().asAndroidBitmap())
    }

    private fun capture(
        name: String,
        dark: Boolean = false,
        moreContrast: Boolean = false,
    ) {
        var index by mutableIntStateOf(0)
        compose.setContent {
            ZoonkTheme(darkTheme = dark, moreContrast = moreContrast) {
                Surface { key(index) { SCREENS[index].second() } }
            }
        }
        SCREENS.indices.forEach { screen ->
            compose.activity.viewModelStore.clear()
            index = screen
            compose.waitForIdle()
            write("${SCREENS[screen].first}-$name", compose.onRoot().captureRender().asAndroidBitmap())
        }
    }

    private fun write(
        name: String,
        bitmap: Bitmap,
    ) {
        val file = File(folder, "$name.png").apply { parentFile?.mkdirs() }
        writeRender(file, bitmap)
        println("Screenshot ${file.path}")
    }

    private companion object {
        const val LOST_AFTER_MILLIS = 10_000L
        const val OPENING = """{"lessonId":"0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d","title":"Hello and goodbye","minutes":3}"""
        val TAILOR = draftGuide(preparationMinutes = null, planQuestions = 3, testMinutes = 3)
        const val LESSON_ONE = """"id":"3d4e5f6a-7b8c-4d9e-8f0a-2b3c4d5e6f7a","title":"An empire that outlived Rome","minutes":4"""
        const val WRITING = """{$LESSON_ONE,"status":"writing"}"""
        const val READY = """{$LESSON_ONE,"status":"ready"}"""

        /** A whole subject read from the learner's words, as a course goal. */
        fun learnGoal() = goalsUnderstanding(title = "Byzantine history").replace("\"kind\":\"exam\"", "\"kind\":\"learn\"")

        fun drafted(draft: com.zoonk.api.models.PathOnboardingDraft) = FakeOnboardingApi().apply { this.draft = draft }

        fun setupOf(
            steps: List<String>,
            firstLesson: String = "null",
            planReady: Boolean = false,
            canTailor: Boolean = false,
        ) = FakeOnboardingApi().apply {
            setup =
                { setupView(steps, planReady = planReady, firstLesson = firstLesson, canTailor = canTailor) }
        }

        fun building() = FakePlanApi().apply { shownPlan = planOf(ready = false) }

        fun writingSetup(steps: List<String> = listOf("level", "purpose", "plan")) =
            FakeOnboardingApi().apply { setup = { setupView(steps, planReady = false, firstLesson = WRITING) } }

        val SCREENS: List<Pair<String, @Composable () -> Unit>> =
            listOf(
                "entry-start" to { Start(FakeOnboardingApi(), AppRoute.StartGoal()) },
                "entry-start-visitor" to { Start(FakeOnboardingApi(), AppRoute.StartGoal(), visitor = true) },
                "choice-ready" to {
                    Start(drafted(understoodDraft(understanding = learnGoal(), opening = OPENING, guide = TAILOR)))
                },
                "choice-unwritten" to
                    { Start(drafted(understoodDraft(understanding = learnGoal(), guide = draftGuide(preparationMinutes = 2)))) },
                "choice-unwritten-exam" to {
                    Start(drafted(understoodDraft(guide = draftGuide(preparationMinutes = 4))))
                },
                "choice-unwritten-empty" to {
                    Start(
                        drafted(understoodDraft(understanding = learnGoal(), guide = draftGuide(preparationMinutes = 2))),
                        lessons = false,
                    )
                },
                "wait-question" to { Setup(writingSetup()) },
                "wait-question-preparing" to {
                    Setup(setupOf(listOf("level", "plan")))
                },
                "wait-ready" to {
                    Setup(setupOf(listOf("level", "plan"), READY))
                },
                "wait-question-empty" to { Setup(writingSetup(), lessons = false) },
                "tailor-question" to {
                    Setup(setupOf(listOf("level", "purpose", "plan"), READY), tailor = true)
                },
                "plan-wait" to { Setup(writingSetup(listOf("plan")), plans = building()) },
                "plan-wait-empty" to {
                    Setup(writingSetup(listOf("plan")), plans = building(), lessons = false)
                },
                "plan-wait-ready" to {
                    Setup(setupOf(listOf("plan"), READY), plans = building())
                },
                "reveal-tailor" to {
                    Setup(setupOf(listOf("plan"), READY.replace("ready", "done"), planReady = true, canTailor = true))
                },
                "placement-wait" to {
                    SetupColumn {
                        PlacementWaiting(
                            GenerationRun(status = GenerationRun.Status.Following),
                            onRetry = null,
                            ready = false,
                            onStart = {},
                            pending = false,
                            failed = false,
                            onSkip = {},
                            onboarding = true,
                        )
                    }
                },
                "strips" to {
                    SetupColumn {
                        SetupStrip(SetupWait.Lesson(SetupWait.LessonPhase.Writing), PathGoal.Kind.LEARN, GenerationRun())
                        val following = GenerationRun(status = GenerationRun.Status.Following)
                        SetupStrip(SetupWait.Plan(notice = false), PathGoal.Kind.LEARN, following)
                        SetupStrip(SetupWait.PlanReady, PathGoal.Kind.LEARN, GenerationRun())
                        StoppedStrip(GenerationFailure.Generation, onRetry = {})
                        StoppedStrip(GenerationFailure.Connection, onRetry = {})
                    }
                },
            )

        @Composable
        private fun Setup(
            api: FakeOnboardingApi,
            plans: FakePlanApi = FakePlanApi().apply { shownPlan = planOf() },
            tailor: Boolean = false,
            lessons: Boolean = true,
        ) {
            val session = remember { FakeSession(AuthenticatedSession("ana", "token-a", "local-a")) }
            val cache = remember { AppCache(session, CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)) }
            GoalSetupScreen(
                AppRoute.GoalSetup(GOAL_ID, tailor = tailor),
                remember { OnboardingStore(api, cache, session) { SignInResult.SignedIn } },
                remember { PlanStore(plans, cache) },
                rememberAppNavigator(),
                tries =
                    remember {
                        TryLessons(
                            ReadyLessonStore(FakeReadyLessonApi(if (lessons) readyLessons() else emptyList()), cache, session),
                            play = {},
                            goalId = GOAL_ID,
                        )
                    },
            )
        }

        @Composable
        private fun Start(
            api: FakeOnboardingApi,
            route: AppRoute.StartGoal = AppRoute.StartGoal(draftId = DRAFT_ID),
            visitor: Boolean = false,
            lessons: Boolean = true,
        ) {
            val session = remember { FakeSession(AuthenticatedSession("ana", "token-a", "local-a")) }
            val cache = remember { AppCache(session, CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)) }
            StartGoalScreen(
                route,
                remember { OnboardingStore(api, cache, session) { SignInResult.SignedIn } },
                remember { cache.noAllowance() },
                sessionKey = if (visitor) null else "local-a",
                canAttach = !visitor,
                rememberAppNavigator(),
                tries =
                    remember {
                        TryLessons(
                            ReadyLessonStore(FakeReadyLessonApi(if (lessons) readyLessons() else emptyList()), cache, session),
                            play = {},
                        )
                    },
            )
        }
    }
}
