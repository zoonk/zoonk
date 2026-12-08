package com.zoonk.android.feature.onboarding.setup

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.hasProgressBarRangeInfo
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isEnabled
import androidx.compose.ui.test.junit4.ComposeContentTestRule
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performFirstLinkClick
import androidx.compose.ui.test.performScrollTo
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.GenerationFirstLesson
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.SignInResult
import com.zoonk.android.data.WritingRuns
import com.zoonk.android.data.writingWaits
import com.zoonk.android.feature.onboarding.FakeOnboardingApi
import com.zoonk.android.feature.onboarding.GOAL_ID
import com.zoonk.android.feature.onboarding.OnboardingApi
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.examGoal
import com.zoonk.android.feature.onboarding.planOf
import com.zoonk.android.feature.onboarding.revealTodayOf
import com.zoonk.android.feature.onboarding.syllabusOf
import com.zoonk.android.feature.plan.FakePlanApi
import com.zoonk.android.feature.plan.PlanOp
import com.zoonk.android.feature.plan.PlanStore
import com.zoonk.android.feature.session.DayStep
import com.zoonk.android.feature.session.DayView
import com.zoonk.android.feature.warmup.WARM_UP_ID
import com.zoonk.android.feature.warmup.WarmUpStore
import com.zoonk.android.feature.warmup.beekeepingDeck
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.android.ui.testing.appLocale
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.ApiJson
import com.zoonk.api.models.Goal
import com.zoonk.api.models.GoalAudience
import com.zoonk.api.models.PlanRevealToday
import com.zoonk.api.models.StudyBlock
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.encodeToJsonElement
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp")
class PlanRevealStepFlowTest {
    @get:Rule
    val rule: ComposeContentTestRule = createComposeRule()

    private val planApi =
        FakePlanApi().apply {
            shownPlan = planOf()
            shownSyllabus = syllabusOf(emptyList(), kind = "modules")
        }
    private lateinit var navigator: AppNavigator

    private fun show(
        prepareToday: suspend () -> Unit = {},
        restoration: StateRestorationTester? = null,
        reveal: PlanRevealToday? = null,
        onOpenStep: ((DayView, DayStep) -> Unit)? = null,
        readReveal: (suspend () -> PlanRevealToday)? = null,
        mark: suspend () -> Unit = {},
        open: (suspend (DayView, DayStep) -> MutationResult<AppRoute?>)? = null,
        /** The step shows only while the setup is the current screen, so going back leaves it, as the app's host does. */
        leaves: Boolean = false,
        buddy: () -> BuddyLook? = { null },
        onToday: Boolean = false,
        goal: Goal = examGoal(),
    ) {
        val session = FakeSession(AuthenticatedSession("ana", "token-a", "local-a"))
        val cache = AppCache(session, CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate))
        val plans = PlanStore(planApi, cache)
        val onboarding =
            OnboardingStore(
                object : OnboardingApi by FakeOnboardingApi() {
                    override suspend fun revealToday(
                        session: AuthenticatedSession,
                        goalId: String,
                    ) = readReveal?.invoke() ?: reveal ?: throw ApiException(ApiError.NotFound)

                    override suspend fun markPlanRevealed(
                        session: AuthenticatedSession,
                        goalId: String,
                    ) = mark()
                },
                cache,
                session,
            ) { SignInResult.SignedIn }
        val opens: (suspend (DayView, DayStep) -> MutationResult<AppRoute?>)? =
            open ?: onOpenStep?.let { tapped ->
                { day, step ->
                    tapped(day, step)
                    MutationResult.Done(null)
                }
            }
        val doors = RevealDoors(prepareToday, opens?.let { o -> { day, step, _ -> o(day, step) } })
        val warmUps = WarmUpStore({ _, _ -> beekeepingDeck() }, cache, session)
        val setContent: (@Composable () -> Unit) -> Unit = restoration?.let { it::setContent } ?: rule::setContent
        setContent {
            ZoonkTheme {
                navigator = rememberAppNavigator()
                CompositionLocalProvider(LocalRevealPlanEditing provides RevealPlanEditing(writingWaits(WritingRuns(), session), null)) {
                    if (onToday) {
                        TodayPlanReveal(
                            plans,
                            onboarding,
                            rememberReveal(onboarding, doors, navigator),
                            isGuest = false,
                            navigator,
                            goal,
                            BuddyLook(),
                            frame = { _, bar, _, content ->
                                Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
                                    content(false)
                                    bar()
                                }
                            },
                            fallback = {},
                        )
                    } else if (!leaves || navigator.currentRoute == SETUP) {
                        CompositionLocalProvider(LocalSetupWarmUp provides warmUps, LocalSetupBuddy provides buddy()) {
                            Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
                                PlanRevealStep(
                                    goal,
                                    isGuest = false,
                                    GenerationRun(status = GenerationRun.Status.Following, warmUpId = WARM_UP_ID),
                                    onRetryRun = null,
                                    plans,
                                    onboarding,
                                    navigator,
                                    doors,
                                )
                            }
                        }
                    }
                }
            }
        }
    }

    @Test
    fun setupRevealNamesTheGoal() {
        show(reveal = revealTodayOf(), leaves = true)
        navigator.open(SETUP)

        rule.onNodeWithText(appString(R.string.warm_up_plan_ready)).assertIsDisplayed()
        rule.onNodeWithText(examGoal().displayName).assertIsDisplayed()
    }

    @Test
    fun todayRevealLeavesTheGoalNameToTheTopBar() {
        show(reveal = revealTodayOf(), onToday = true)

        rule.onNodeWithText(appString(R.string.warm_up_plan_ready)).assertIsDisplayed()
        rule.onNodeWithText(examGoal().displayName).assertDoesNotExist()
    }

    @Test
    fun setupReadoutsOpenTheTimeEditorOverTheRevealAndShowTheSavedTime() {
        planApi.shownPlan = revealPlan(30)
        show(reveal = revealTodayOf(), leaves = true)
        navigator.open(SETUP)

        changeDailyTimeOnReveal(SETUP)
    }

    @Test
    fun todayReadoutsOpenTheTimeEditorOverTheRevealAndShowTheSavedTime() {
        planApi.shownPlan = revealPlan(30)
        show(reveal = revealTodayOf(), onToday = true)

        changeDailyTimeOnReveal(AppRoute.Today)
    }

    @Test
    fun audienceChangeOpensTheEditorOverTheRevealAndReportsAFailedSave() {
        val audience =
            GoalAudience(
                built = GoalAudience.Built.PRACTITIONER,
                choice = null,
                rebuild = GoalAudience.Rebuild.NONE,
                switching = null,
            )
        planApi.goalFailure = ApiException(ApiError.NotFound)
        show(reveal = revealTodayOf(), leaves = true, goal = examGoal().copy(kind = Goal.Kind.LEARN, audience = audience))
        navigator.open(SETUP)

        rule
            .onNodeWithText(appString(R.string.catalog_for_professionals), substring = true)
            .performScrollTo()
            .performFirstLinkClick()
        rule.onNodeWithText(appString(R.string.plan_audience_section)).assertIsDisplayed()
        rule.onNodeWithText(appString(R.string.catalog_for_everyone)).performClick()
        rule.onNodeWithText(appString(R.string.plan_apply)).performClick()
        rule.onNodeWithText(appString(R.string.plan_save_failed)).assertIsDisplayed()
        rule.runOnIdle { assertEquals(SETUP, navigator.currentRoute) }
    }

    private fun changeDailyTimeOnReveal(route: AppRoute) {
        val save = CompletableDeferred<Unit>()
        val operation = PlanOp.DailyMinutes(15)
        planApi.gates[operation] = save

        rule.onNodeWithText(dailyReadout(30)).performScrollTo().performClick()
        rule.runOnIdle { assertEquals(route, navigator.currentRoute) }
        rule.onNodeWithText(appString(R.string.plan_adjust_plan)).assertIsDisplayed()
        rule.onNodeWithContentDescription(appString(R.string.daily_time_less)).assertIsDisplayed().performClick()

        rule.runOnIdle { planApi.shownPlan = revealPlan(15) }
        save.complete(Unit)
        rule.onNodeWithContentDescription(appString(R.string.plan_editor_close)).performClick()

        rule.onNodeWithText(appString(R.string.plan_adjust_plan)).assertDoesNotExist()
        rule.onNodeWithText(dailyReadout(15)).assertIsDisplayed()
        rule.onNodeWithText(appString(R.string.onboarding_start_lesson_one)).assertIsEnabled()
        rule.runOnIdle {
            assertEquals(route, navigator.currentRoute)
            assertEquals(listOf(listOf(operation)), planApi.changes)
        }
    }

    private fun dailyReadout(minutes: Int) = appString(R.string.plan_time_per_day, formatMinutes(minutes, appLocale()))

    private fun revealPlan(minutes: Long) =
        planOf(targetDate = null).let { plan ->
            val schedule = plan.schedule
            plan.copy(
                schedule =
                    schedule.copy(
                        dailyMinutes = minutes,
                        shape = schedule.shape.copy(weekdays = minutes, weekdayDays = (0L..6L).toList()),
                        weekdayMinutes = List(7) { minutes },
                    ),
            )
        }

    @Test
    fun returningToAnAutomaticallyOpenedFirstLessonKeepsTheWaitOpen() {
        val restoration = StateRestorationTester(rule)
        var opened = 0
        restoration.setContent {
            ZoonkTheme {
                CompositionLocalProvider(
                    LocalSetupWait provides
                        SetupWaitContext(
                            firstLesson = GenerationFirstLesson("lesson-1", "Dawn songs", ready = true),
                            onStartLesson = { opened++ },
                        ),
                ) {
                    SetupColumn {
                        PlanBuilding(GenerationRun(status = GenerationRun.Status.Following), null, next = PlanNext.TimeQuestion)
                    }
                }
            }
        }
        rule.waitForIdle()
        assertEquals(1, opened)
        restoration.emulateSavedInstanceStateRestore()
        rule.waitForIdle()
        assertEquals(1, opened)
        rule.onNodeWithText(appString(R.string.onboarding_start_lesson_one)).assertExists()
    }

    @Test
    fun startLessonOneOpensLessonOneAndItsRowAtTheHeadOfThePlanDoesTheSame() {
        val lesson = AppRoute.Lesson("019a482c-6a00-7000-8000-000000000011")
        val opened = mutableListOf<StudyBlock.Kind>()
        show(reveal = revealTodayOf(), open = { _, step -> MutationResult.Done(lesson).also { opened += step.kind } })
        navigator.open(SETUP)

        rule.onNodeWithText(appString(R.string.onboarding_reveal_lesson_one)).assertExists()
        rule.onNodeWithText("Mean, median and mode").performScrollTo().performClick()
        rule.waitForIdle()
        assertEquals(lesson, navigator.currentRoute)

        navigator.open(SETUP)
        rule.onNodeWithText(appString(R.string.onboarding_start_lesson_one)).performScrollTo().performClick()
        rule.waitForIdle()

        assertEquals(lesson, navigator.currentRoute)
        assertEquals(listOf(StudyBlock.Kind.LEARN, StudyBlock.Kind.LEARN), opened)
    }

    @Test
    fun startIsNotActionableUntilTheRevealTodayReadSettles() {
        val loaded = CompletableDeferred<PlanRevealToday>()
        var opened = false
        show(readReveal = { loaded.await() }, onOpenStep = { _, _ -> opened = true })
        navigator.open(SETUP)
        rule
            .onNode(revealAction())
            .performScrollTo()
            .assertIsNotEnabled()
            .performClick()
        assertEquals(SETUP, navigator.currentRoute)
        loaded.complete(revealWithNextPosition(1))
        rule.waitUntil {
            rule
                .onAllNodes(
                    hasText(appString(R.string.onboarding_reveal_start)) and isEnabled(),
                ).fetchSemanticsNodes()
                .isNotEmpty()
        }
        rule.onNode(revealAction()).performScrollTo().performClick()
        rule.runOnIdle { assertEquals(true, opened) }
        assertEquals(SETUP, navigator.currentRoute)
    }

    @Test
    fun aFailedRevealTodayReadAllowsTheTodayFallbackAndShowsSaveFailure() {
        show(readReveal = { throw ApiException(ApiError.Network) }, mark = { throw ApiException(ApiError.Network) })
        navigator.open(SETUP)
        rule.onNode(revealAction()).performScrollTo().performClick()
        rule.onNodeWithText(appString(R.string.onboarding_save_failed)).assertExists()
        rule.onNodeWithText(appString(R.string.today_step_open_failed)).assertDoesNotExist()
        assertEquals(SETUP, navigator.currentRoute)
    }

    /** The reveal's one action, whichever step it names: lesson 1, another step, or Today while the day isn't read. */
    private fun revealAction() =
        hasText(appString(R.string.onboarding_reveal_start)) or
            hasText(appString(R.string.onboarding_start_lesson_one)) or
            hasText(appString(R.string.onboarding_reveal_go_to_today))

    private fun revealWithNextPosition(position: Long): PlanRevealToday {
        val reveal = ApiJson.encodeToJsonElement(revealTodayOf()).jsonObject
        val today = reveal.getValue("today").jsonObject
        return ApiJson.decodeFromJsonElement(
            JsonObject(reveal + ("today" to JsonObject(today + ("nextPosition" to JsonPrimitive(position))))),
        )
    }

    @Test
    fun startWaitsForTodayAndShowsItIsWorkingWhileTodayLoads() {
        val today = CompletableDeferred<Unit>()
        show(prepareToday = { today.await() })
        navigator.select(AppTab.Plan)
        navigator.open(SETUP)

        rule.onNode(revealAction()).performScrollTo().performClick()
        rule.mainClock.advanceTimeBy(500)

        assertNotEquals(AppRoute.Today, navigator.currentRoute)
        rule.onNode(revealAction()).assertIsNotEnabled()
        rule.onNode(hasProgressBarRangeInfo(ProgressBarRangeInfo.Indeterminate)).assertIsDisplayed()

        today.complete(Unit)
        rule.waitForIdle()

        assertEquals(AppRoute.Today, navigator.currentRoute)
    }

    @Test
    fun goingBackWhileTodayLoadsKeepsTheLearnerWhereBackWent() {
        val today = CompletableDeferred<Unit>()
        show(prepareToday = { today.await() }, leaves = true)
        navigator.select(AppTab.Plan)
        navigator.open(SETUP)

        rule.onNode(revealAction()).performScrollTo().performClick()
        navigator.back()
        today.complete(Unit)
        rule.waitForIdle()

        assertEquals(AppRoute.Plan(), navigator.currentRoute)
    }

    @Test
    fun aPlanStillBeingBuiltShowsItsWaitUntilARead() {
        planApi.shownPlan = planOf(ready = false)
        show()

        rule.onNodeWithText(appString(R.string.onboarding_reveal_building_title)).assertIsDisplayed()
        planApi.shownPlan = planOf()
        rule.mainClock.advanceTimeBy(POLL_MILLIS)

        rule.onNode(revealAction()).assertIsDisplayed()
    }

    @Test
    fun anExamsDocumentsKeepBeingWaitedForPastTenMinutes() {
        planApi.shownPlan = planOf(notice = "reading")
        show()
        rule.mainClock.advanceTimeBy(ELEVEN_MINUTES)

        planApi.shownPlan = planOf()
        rule.mainClock.advanceTimeBy(POLL_MILLIS)

        rule.onNode(revealAction()).assertIsDisplayed()
    }

    @Test
    fun aGuessWhileThePlanIsBuiltDoesntHoldItOnceItsDocumentsAreRead() {
        planApi.shownPlan = planOf(ready = false)
        show()
        rule.onNodeWithText("To put the bees to sleep").performScrollTo().performClick()
        planApi.shownPlan = planOf(notice = "reading")
        rule.mainClock.advanceTimeBy(POLL_MILLIS)

        rule.onNodeWithText(appString(R.string.onboarding_reveal_reading_title)).assertIsDisplayed()
        rule.onNodeWithText(appString(R.string.warm_up_plan_ready)).assertDoesNotExist()

        planApi.shownPlan = planOf()
        rule.mainClock.advanceTimeBy(POLL_MILLIS)

        rule.onNode(revealAction()).assertIsDisplayed()
    }

    @Test
    fun aGuessWhileTheDocumentsAreReadKeepsItsAnswerThroughALostConnectionAndHoldsThePlan() {
        planApi.shownPlan = planOf(notice = "reading")
        show()
        rule.onNodeWithText("To put the bees to sleep").performScrollTo().performClick()
        planApi.planFailure = ApiException(ApiError.Network)
        rule.mainClock.advanceTimeBy(POLL_MILLIS * 3)

        rule.onNodeWithText(appString(R.string.generation_connection_lost)).assertIsDisplayed()
        rule.onNodeWithText(appString(R.string.player_verdict_guess)).assertExists()

        planApi.planFailure = null
        planApi.shownPlan = planOf()
        rule.onNodeWithText(appString(R.string.generation_reconnect)).performScrollTo().performClick()
        rule.mainClock.advanceTimeBy(POLL_MILLIS)

        rule.onNodeWithText(appString(R.string.warm_up_plan_ready)).assertIsDisplayed()
        rule.onNodeWithText(appString(R.string.player_verdict_guess)).assertExists()
        rule.onNodeWithText(appString(R.string.warm_up_next)).assertDoesNotExist()
        rule.onNode(revealAction()).assertDoesNotExist()
    }

    private companion object {
        const val POLL_MILLIS = 3_500L
        const val ELEVEN_MINUTES = 11 * 60_000L
        val SETUP = AppRoute.GoalSetup(GOAL_ID)
    }
}
