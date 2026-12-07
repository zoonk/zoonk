package com.zoonk.android.feature.onboarding

import androidx.activity.ComponentActivity
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.remember
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.SignInResult
import com.zoonk.android.feature.onboarding.setup.GoalSetupScreen
import com.zoonk.android.feature.onboarding.setup.LocalSetupBuddy
import com.zoonk.android.feature.plan.FakePlanApi
import com.zoonk.android.feature.plan.PlanStore
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.ApiJson
import com.zoonk.api.models.Onboarding
import com.zoonk.api.models.ProfileQuestionView
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.awaitCancellation
import kotlinx.coroutines.flow.flow
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.time.LocalDate

/**
 * The setup's way into lesson 1, on a phone in light mode, written only on demand:
 * `./gradlew :feature:onboarding:testDebugUnitTest --tests '*LessonStartScreenshots*' --rerun -Pzoonk.shots=<folder>`.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w411dp-h891dp-xxhdpi")
class LessonStartScreenshots {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    /** Continue on an About you question while its answer is still on its way to the server. */
    @Test
    fun aboutYouAnswerHeld() {
        val api =
            FakeOnboardingApi().apply {
                setup = { aboutYou(listOf("watch", "read", "plan")) }
                reply = { _, _ -> aboutYou(listOf("read", "plan")) }
                answerGate = CompletableDeferred()
            }
        show(api)
        compose.onNode(hasText(appString(R.string.onboarding_continue)) and hasClickAction()).performClick()
        compose.waitForIdle()
        capture("setup-about-you-continued")
    }

    /** An undated goal's time question while the plan still works out when it finishes. */
    @Test
    fun timeQuestionAdviceHeld() {
        val api =
            FakeOnboardingApi().apply {
                setup = { setupView(listOf("schedule", "plan")) }
                adviceGate = CompletableDeferred()
            }
        show(api)
        capture("setup-time-question")
    }

    /** A dated goal's time question while the plan still works out the time it needs. */
    @Test
    fun datedTimeQuestionCoverHeld() {
        val api =
            FakeOnboardingApi().apply {
                setup = { setupView(listOf("schedule", "plan"), kind = "exam", targetDate = "2030-11-08") }
                coverGate = CompletableDeferred()
                coverGateAfter = 0
            }
        show(api)
        capture("setup-time-question-dated")
    }

    /** The plan is still being built and lesson 1 is written. */
    @Test
    fun planWaitLessonReady() {
        val api =
            FakeOnboardingApi().apply {
                setup = { setupView(listOf("plan"), planReady = false, firstLesson = FIRST_LESSON) }
                generationId = { "plan-run" }
                events = flow { awaitCancellation() }
            }
        show(api, FakePlanApi().apply { shownPlan = planOf(ready = false) })
        capture("setup-plan-wait-lesson-ready")
    }

    @Test
    fun reveal() {
        showReveal()
        capture("setup-reveal")
    }

    @Test
    @Config(qualifiers = "w411dp-h1600dp-xxhdpi")
    fun revealWhole() {
        showReveal()
        capture("setup-reveal-whole")
    }

    private fun showReveal() {
        val api =
            FakeOnboardingApi().apply {
                setup = { setupView(listOf("plan")) }
                revealDay = { revealTodayOf() }
            }
        show(api, FakePlanApi().apply { shownPlan = learnPlan() })
    }

    private fun show(
        api: FakeOnboardingApi,
        plans: FakePlanApi = FakePlanApi().apply { shownPlan = planOf() },
    ) {
        compose.setContent { ZoonkTheme { Surface { Setup(api, plans) } } }
        compose.waitForIdle()
    }

    private fun capture(name: String) {
        val file = File(folder, "$name.png").apply { parentFile?.mkdirs() }
        writeRender(file, compose.onRoot().captureRender(scenario = name).asAndroidBitmap())
        println("Screenshot ${file.path}")
    }

    private companion object {
        const val FIRST_LESSON = """{"id":"019a482c-6a00-7000-8000-000000000011","status":"ready","title":"Mean, median and mode"}"""

        val QUESTIONS: List<ProfileQuestionView> =
            ApiJson.decodeFromString(
                """
                [{"id":"watch","options":[{"id":"documentaries","label":"Documentaries","description":null},
                   {"id":"sciFi","label":"Science fiction","description":null},{"id":"news","label":"News","description":null}],
                  "saved":{"picks":["documentaries"],"studies":[],"text":""},"status":"answered","version":1},
                 {"id":"read","options":[{"id":"novels","label":"Novels","description":null},
                   {"id":"articles","label":"Articles","description":null}],
                  "saved":{"picks":[],"studies":[],"text":""},"status":null,"version":1}]
                """.trimIndent(),
            )

        fun aboutYou(steps: List<String>): Onboarding = setupView(steps).let { it.copy(profile = it.profile.copy(questions = QUESTIONS)) }

        fun learnPlan() =
            planOf(
                targetDate = null,
                endDate = LocalDate.now().plusDays(120),
                phases =
                    listOf(
                        "Descriptive statistics" to "Summarize data with averages and spread",
                        "Probability" to "Reason about chance and outcomes",
                        "Inference" to "Draw conclusions from samples",
                    ).mapIndexed { index, (name, milestone) ->
                        val start = LocalDate.now().plusDays(index * 40L)
                        val chapters = listOf("Averages", "Spread", "Charts").joinToString(",", "[", "]") { chapterOf("$name: $it") }
                        """
                        {"chapterCount":3,"chapters":$chapters,"hours":20,"index":$index,"kind":"learn","lessonsDone":0,"lessonsTotal":12,
                         "mocks":{"count":0,"nextDate":null},"milestone":"$milestone","name":"$name","notPlannedReason":null,
                         "state":"${if (index == 0) "current" else "upcoming"}","startDate":"$start","endDate":"${start.plusDays(39)}"}
                        """.trimIndent()
                    },
            )

        @Composable
        fun Setup(
            api: FakeOnboardingApi,
            plans: FakePlanApi,
        ) {
            val session = remember { FakeSession(AuthenticatedSession("ana", "token-a", "local-a")) }
            val store =
                remember {
                    OnboardingStore(api, AppCache(session, CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)), session) {
                        SignInResult.SignedIn
                    }
                }
            val planStore = remember { PlanStore(plans, AppCache(session, CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate))) }
            CompositionLocalProvider(LocalSetupBuddy provides BuddyLook()) {
                GoalSetupScreen(AppRoute.GoalSetup(GOAL_ID), store, planStore, isGuest = false, rememberAppNavigator())
            }
        }
    }
}
