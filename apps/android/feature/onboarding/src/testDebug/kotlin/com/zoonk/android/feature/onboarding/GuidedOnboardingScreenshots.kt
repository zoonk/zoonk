package com.zoonk.android.feature.onboarding

import android.graphics.Bitmap
import androidx.activity.ComponentActivity
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isDialog
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performTextInput
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.SignInResult
import com.zoonk.android.feature.catalog.FakeReadyLessonApi
import com.zoonk.android.feature.catalog.ReadyLessonStore
import com.zoonk.android.feature.onboarding.setup.GoalSetupScreen
import com.zoonk.android.feature.onboarding.start.StartGoalScreen
import com.zoonk.android.feature.plan.FakePlanApi
import com.zoonk.android.feature.plan.PlanStore
import com.zoonk.android.feature.wait.TryLessons
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.tapForRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.ApiJson
import com.zoonk.api.models.GoalClarification
import com.zoonk.api.models.LearningProfile
import com.zoonk.api.models.PathOnboarding
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/**
 * Review screenshots of the guided first goal, from its start page to its wait, written only on demand:
 * `./gradlew :feature:onboarding:testDebugUnitTest --tests '*GuidedOnboardingScreenshots*' --rerun -Pzoonk.shots=<folder>`.
 * Each is named after the approved mockup it builds.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = PHONE)
class GuidedOnboardingScreenshots {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    fun start() = shot("01-start") { Start(FakeOnboardingApi(), AppRoute.StartGoal(), visitor = true) }

    @Test
    @Config(qualifiers = LAPTOP)
    fun laptopStart() = shot("22-laptop-start") { Start(FakeOnboardingApi(), AppRoute.StartGoal(), visitor = true) }

    @Test
    fun goalQuestion() = shot("02-goal-question") { Start(drafted(asked())) }

    @Test
    fun questionInOwnWords() {
        compose.setContent { ZoonkTheme { Surface { Start(drafted(asked())) } } }
        compose.onNodeWithText(appString(R.string.onboarding_something_else)).tapForRender()
        compose.onNode(hasSetTextAction()).performTextInput("A promotion review")
        compose.waitForIdle()
        write("02-goal-question-own-words", compose.onRoot().captureRender().asAndroidBitmap())
    }

    @Test
    fun openQuestion() =
        shot("02-goal-open-question") {
            Start(
                drafted(
                    understoodDraft(prompt = "get better at work", understanding = clarifyingUnderstanding(WORK_QUESTION), guide = "null"),
                ),
            )
        }

    @Test
    fun secondQuestion() = shot("02-goal-second-question") { Start(drafted(secondAsked())) }

    @Test
    fun backToTheFirstQuestion() {
        compose.setContent { ZoonkTheme { Surface { Start(drafted(secondAsked())) } } }
        compose.onNodeWithContentDescription(appString(R.string.navigation_back)).tapForRender()
        compose.waitForIdle()
        write("02-goal-question-back", compose.onRoot().captureRender().asAndroidBitmap())
    }

    @Test
    fun interviewCard() {
        compose.setContent { ZoonkTheme { Surface { Start(drafted(interviewDraft())) } } }
        compose.onNodeWithText(appString(R.string.onboarding_edit)).tapForRender()
        compose.waitForIdle()
        write("02-goal-interview-card", compose.onRoot().captureRender().asAndroidBitmap())
    }

    @Test
    fun purposePicker() {
        compose.setContent { ZoonkTheme { Surface { Start(drafted(interviewDraft())) } } }
        compose.onNodeWithText(appString(R.string.onboarding_edit)).tapForRender()
        compose
            .onNodeWithContentDescription(
                appString(R.string.onboarding_edit_fact, appString(R.string.onboarding_row_for)),
            ).tapForRender()
        compose.waitForIdle()
        write("02-goal-purpose-picker", compose.onNode(isDialog()).captureRender().asAndroidBitmap())
    }

    @Test
    fun buddy() = shot("03-buddy") { Start(drafted(courseDraft()), buddyPicked = false) }

    @Test
    fun examRequired() =
        shot("04-exam-required") {
            Setup(
                setupOf(
                    setupView(
                        listOf("contentCountry", "level", "plan"),
                        kind = "exam",
                        guide = draftGuide(steps = listOf("current", "todo", "todo", "todo")),
                        required = listOf("contentCountry"),
                    ),
                ),
            )
        }

    @Test
    fun overviewCourse() = shot("05-overview-course") { Start(drafted(courseDraft())) }

    @Test
    fun overviewRequired() =
        shot("05-overview-required") {
            Start(drafted(understoodDraft(understanding = COURSE, guide = draftGuide(steps = listOf("current", "todo", "todo", "todo")))))
        }

    @Test
    @Config(qualifiers = LAPTOP)
    fun laptopOverview() = shot("23-laptop-overview") { Start(drafted(courseDraft())) }

    @Test
    fun overviewLanguage() =
        shot("06-overview-language") {
            Start(
                drafted(
                    understoodDraft(
                        understanding = LANGUAGE,
                        guide = draftGuide(preparationMinutes = null, testMinutes = 4, lessonTitle = "Hello and thank you"),
                    ),
                ),
            )
        }

    @Test
    fun question() = shot("08-question") { Setup(setupOf(setupView(listOf("level", "plan"), guide = draftGuide()))) }

    @Test
    fun levelTestOffer() =
        shot("09-language-level-test") {
            Setup(
                setupOf(
                    setupView(
                        listOf("placement", "plan"),
                        kind = "language",
                        targetLanguage = "he",
                        placement = """{"mode":"offer","test":{"kind":"language"}}""",
                        guide = draftGuide(testMinutes = 4),
                    ),
                ).apply { levelTest = levelTestOf() },
            )
        }

    @Test
    fun courseTestWaiting() {
        val api =
            setupOf(
                setupView(
                    listOf("placement", "plan"),
                    placement = """{"mode":"offer","test":{"kind":"course","offer":{"estimatedMinutes":4,"questions":8}}}""",
                    guide = draftGuide(),
                ),
            ).apply {
                placement = placementOf(status = "done", next = null)
                sitting = { placementOf(status = "waitingForQuestions", next = null).copy(attempt = placementAttemptOf()) }
            }
        compose.setContent { ZoonkTheme { Surface { Setup(api) } } }
        compose.onNodeWithText(appString(R.string.placementtest_start)).tapForRender()
        compose.waitForIdle()
        write("26-course-test-waiting", compose.onRoot().captureRender().asAndroidBitmap())
    }

    @Test
    fun levelTestWaiting() {
        val api =
            setupOf(
                setupView(
                    listOf("placement", "plan"),
                    kind = "language",
                    targetLanguage = "he",
                    placement = """{"mode":"offer","test":{"kind":"language"}}""",
                    guide = draftGuide(testMinutes = 4),
                ),
            ).apply {
                levelTest = preparingTestOf()
                startedLevelTest = { preparingTestOf(attemptId = "a1b2c3d4-0000-4000-8000-000000000001") }
            }
        compose.setContent { ZoonkTheme { Surface { Setup(api) } } }
        compose.onNodeWithText(appString(R.string.onboarding_level_offer_start)).tapForRender()
        compose.waitForIdle()
        write("27-level-test-waiting", compose.onRoot().captureRender().asAndroidBitmap())
    }

    @Test
    fun aboutYou() = shot("10-about-you") { Setup(setupOf(setupView(listOf("work", "plan"), guide = draftGuide(aboutYouQuestions = 10)))) }

    @Test
    fun waitLessonOne() = shot("11-wait-lesson-1") { Setup(waitSetup(WRITING)) }

    @Test
    fun readyLessons() {
        compose.setContent { ZoonkTheme { Surface { Setup(waitSetup(WRITING)) } } }
        compose.waitForIdle()
        compose.onNode(hasText(appString(R.string.wait_play_lesson_now)) and hasClickAction()).tapForRender()
        compose.waitForIdle()
        write("12-ready-lessons", compose.onNode(isDialog()).captureRender().asAndroidBitmap())
    }

    @Test
    fun lessonOneReady() = shot("13-lesson-1-ready") { Setup(waitSetup(READY)) }

    @Test
    fun laterGoalPlan() =
        shot("24-later-goal-plan") {
            Setup(
                waitSetup(
                    DONE,
                    draftGuide(
                        steps = listOf("done", "later", "done", "current"),
                        questionsLater = true,
                        firstGoal = false,
                        lessonState = "done",
                    ),
                ),
            )
        }

    @Test
    fun planReading() =
        shot("25-plan-reading") {
            Setup(
                waitSetup(
                    DONE,
                    draftGuide(steps = listOf("done", "later", "done", "current"), questionsLater = true, lessonState = "done"),
                ),
                plans = FakePlanApi().apply { shownPlan = planOf(ready = false, notice = "reading") },
            )
        }

    @Test
    fun secondGoal() =
        shot("21-second-goal") {
            Start(
                drafted(
                    understoodDraft(
                        understanding = LANGUAGE,
                        guide =
                            draftGuide(
                                preparationMinutes = null,
                                testMinutes = 4,
                                firstGoal = false,
                                lessonTitle = "Hello and thank you",
                            ),
                    ),
                ),
            )
        }

    private fun shot(
        name: String,
        screen: @Composable () -> Unit,
    ) {
        compose.setContent { ZoonkTheme { Surface { screen() } } }
        compose.waitForIdle()
        write(name, compose.onRoot().captureRender().asAndroidBitmap())
    }

    private fun write(
        name: String,
        bitmap: Bitmap,
    ) {
        val file = File(folder, "$name.png").apply { parentFile?.mkdirs() }
        writeRender(file, bitmap)
        println("Screenshot ${file.path}")
    }

    @Composable
    private fun Setup(
        api: FakeOnboardingApi,
        plans: FakePlanApi = FakePlanApi().apply { shownPlan = planOf(ready = false) },
    ) {
        val session = remember { FakeSession(AuthenticatedSession("ana", "token-a", "local-a")) }
        val cache = remember { AppCache(session, CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)) }
        GoalSetupScreen(
            AppRoute.GoalSetup(GOAL_ID, personalize = true),
            remember { OnboardingStore(api, cache, session) { SignInResult.SignedIn } },
            remember { PlanStore(plans, cache) },
            rememberAppNavigator(),
            tries = remember { TryLessons(ReadyLessonStore(FakeReadyLessonApi(), cache, session), play = {}, goalId = GOAL_ID) },
        )
    }

    @Composable
    private fun Start(
        api: FakeOnboardingApi,
        route: AppRoute.StartGoal = AppRoute.StartGoal(draftId = DRAFT_ID),
        visitor: Boolean = false,
        buddyPicked: Boolean = true,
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
            tries = remember { TryLessons(ReadyLessonStore(FakeReadyLessonApi(), cache, session), play = {}) },
            profile = remember { cache.resource<LearningProfile>(Audience.SignedIn) { profileOf(buddyPicked) } },
        )
    }

    private companion object {
        const val LESSON_ONE = """"id":"3d4e5f6a-7b8c-4d9e-8f0a-2b3c4d5e6f7a","title":"The Byzantine Empire","minutes":4"""
        const val WRITING = """{$LESSON_ONE,"status":"writing"}"""
        const val READY = """{$LESSON_ONE,"status":"ready"}"""
        const val DONE = """{$LESSON_ONE,"status":"done"}"""
        const val PROMPT = "help me get ready for a support engineer role at stripe"
        const val FIRST_QUESTION = "What are you preparing for at Stripe?"
        const val WORK_QUESTION = "What kind of work do you do?"
        val FIRST_CHOICES = listOf("A job interview", "Starting a job there", "Studying to become a developer support engineer")

        fun asked() =
            understoodDraft(prompt = PROMPT, understanding = clarifyingUnderstanding(FIRST_QUESTION, FIRST_CHOICES), guide = "null")

        fun secondAsked() =
            understoodDraft(
                prompt = PROMPT,
                understanding =
                    clarifyingUnderstanding(
                        "Which part of the interview worries you most?",
                        listOf("Debugging a customer's integration", "Explaining subscriptions", "The take-home task"),
                    ),
                guide = "null",
            ).copy(clarifications = listOf(GoalClarification("A job interview", FIRST_CHOICES, FIRST_QUESTION)))

        /** A learn goal for an interview at a named company, as the reading fills it after the learner's answer. */
        fun interviewDraft() =
            understoodDraft(
                prompt = PROMPT,
                understanding =
                    goalsUnderstanding(
                        title = "Developer support interview",
                        details =
                            """{"onboardingId":"$DRAFT_ID","purpose":"interview","institution":"Stripe",""" +
                                """"targetPosition":"Developer support engineer"}""",
                    ).replace("\"kind\":\"exam\"", "\"kind\":\"learn\"")
                        .replace("\"subjectIsDiscipline\":false,", "\"subjectIsDiscipline\":false,\"breadth\":\"bounded\","),
                guide = draftGuide(preparationMinutes = 2),
            ).copy(clarifications = listOf(GoalClarification("A job interview", FIRST_CHOICES, FIRST_QUESTION)))

        /** A whole subject read from the learner's words, as a course goal. */
        val COURSE = goalsUnderstanding(title = "Byzantine history").replace("\"kind\":\"exam\"", "\"kind\":\"learn\"")
        val LANGUAGE = goalsUnderstanding(title = "Hebrew").replace("\"kind\":\"exam\"", "\"kind\":\"language\"")

        fun courseDraft() = understoodDraft(understanding = COURSE, guide = draftGuide(preparationMinutes = 2))

        fun drafted(draft: com.zoonk.api.models.PathOnboardingDraft) = FakeOnboardingApi().apply { this.draft = draft }

        fun setupOf(view: PathOnboarding) = FakeOnboardingApi().apply { setup = { view } }

        fun waitSetup(
            firstLesson: String,
            guide: String = draftGuide(steps = listOf("done", "later", "current", "todo"), questionsLater = true),
        ) = setupOf(
            setupView(
                listOf("plan"),
                planReady = false,
                firstLesson = firstLesson,
                guide = guide,
            ).copy(goal = setupView(listOf("plan")).goal.copy(displayName = "Byzantine history")),
        ).apply { generationId = { "run-1" } }

        fun profileOf(picked: Boolean): LearningProfile =
            ApiJson.decodeFromString(
                """{"activeGoalId":null,"availableGlasses":["round"],""" +
                    """"buddy":{"glasses":"round","kind":"zu","name":null,"picked":$picked},""" +
                    """"homeCountry":null,"homeCountryName":null,"leftHanded":false,"shareUsageData":null,"soundsEnabled":true,"suggested":[]}""",
            )
    }
}

private const val PHONE = "w411dp-h891dp-xxhdpi"
private const val LAPTOP = "w1280dp-h800dp-land-xhdpi"
