package com.zoonk.android.feature.onboarding.setup

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasProgressBarRangeInfo
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isEnabled
import androidx.compose.ui.test.junit4.ComposeContentTestRule
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.data.SignInResult
import com.zoonk.android.feature.onboarding.FakeOnboardingApi
import com.zoonk.android.feature.onboarding.GOAL_ID
import com.zoonk.android.feature.onboarding.OnboardingApi
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.draftGuide
import com.zoonk.android.feature.onboarding.examGoal
import com.zoonk.android.feature.onboarding.planOf
import com.zoonk.android.feature.onboarding.syllabusOf
import com.zoonk.android.feature.plan.FakePlanApi
import com.zoonk.android.feature.plan.PlanStore
import com.zoonk.android.feature.session.FakeGoalStopApi
import com.zoonk.android.feature.session.GoalStopApi
import com.zoonk.android.feature.session.GoalStopStore
import com.zoonk.android.feature.session.goalNext
import com.zoonk.android.feature.today.FakeTodayApi
import com.zoonk.android.feature.today.TodayStore
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.ApiJson
import com.zoonk.api.models.GoalNext
import com.zoonk.api.models.OnboardingGuide
import com.zoonk.api.models.OnboardingMissions
import com.zoonk.api.models.PathGoal
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowSystemClock
import java.util.UUID
import java.util.concurrent.TimeUnit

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
    private val stopApi = FakeGoalStopApi()
    private lateinit var navigator: AppNavigator

    /**
     * The reveal on the setup's last step, or on Today. With [withStops] it reads the goal's first set from [stopApi], whose
     * first stop Start opens; [readNext] holds that read.
     */
    private fun show(
        prepareToday: suspend () -> Unit = {},
        mark: suspend () -> Unit = {},
        withStops: Boolean = false,
        readNext: (suspend () -> GoalNext)? = null,
        /** The step shows only while the setup is the current screen, so going back leaves it, as the app's host does. */
        leaves: Boolean = false,
        onToday: Boolean = false,
        goal: PathGoal = examGoal(),
    ) {
        val session = FakeSession(AuthenticatedSession("ana", "token-a", "local-a"))
        val cache = AppCache(session, CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate))
        val plans = PlanStore(planApi, cache)
        val onboarding =
            OnboardingStore(
                object : OnboardingApi by FakeOnboardingApi() {
                    override suspend fun markPlanRevealed(
                        session: AuthenticatedSession,
                        goalId: String,
                    ): OnboardingMissions? {
                        mark()
                        return null
                    }
                },
                cache,
                session,
            ) { SignInResult.SignedIn }
        val stops =
            if (withStops) {
                val api =
                    object : GoalStopApi by stopApi {
                        override suspend fun next(
                            session: AuthenticatedSession,
                            goalId: UUID,
                            timeZone: String,
                        ) = readNext?.invoke() ?: stopApi.next(session, goalId, timeZone)
                    }
                val today =
                    TodayStore(
                        FakeTodayApi(emptyList()),
                        cache,
                        CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate),
                        timeZone = { "UTC" },
                    )
                GoalStopStore(api, cache, today) { "UTC" }
            } else {
                null
            }
        val doors = RevealDoors(prepareToday, stops)
        rule.setContent {
            ZoonkTheme {
                navigator = rememberAppNavigator()
                if (onToday) {
                    TabPlanReveal(
                        plans,
                        stops,
                        rememberReveal(onboarding, doors, navigator),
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
                    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
                        CompositionLocalProvider(LocalSetupWait provides SetupWaitContext(guide = GUIDE)) {
                            PlanRevealStep(
                                goal,
                                GenerationRun(status = GenerationRun.Status.Following),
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

    @Test
    fun setupRevealNamesTheGoal() {
        show(leaves = true)
        navigator.open(SETUP)

        rule.onNodeWithText(appString(R.string.wait_plan_ready)).assertIsDisplayed()
        rule.onNodeWithText(examGoal().displayName).assertIsDisplayed()
    }

    @Test
    fun todayRevealLeavesTheGoalNameToTheTopBar() {
        show(onToday = true)

        rule.onNodeWithText(appString(R.string.wait_plan_ready)).assertIsDisplayed()
        rule.onNodeWithText(examGoal().displayName).assertDoesNotExist()
    }

    @Test
    fun startOpensTheFirstStopAndItsHighlightedRowDoesTheSame() {
        show(withStops = true, leaves = true)
        navigator.open(SETUP)

        rule.onNodeWithText(FIRST_STOP).performScrollTo().performClick()
        rule.waitForIdle()
        val opened = navigator.currentRoute
        assertNotEquals(SETUP, opened)
        assertNotEquals(AppRoute.Today, opened)

        navigator.open(SETUP)
        rule.onNodeWithText(appString(R.string.onboarding_reveal_start)).performScrollTo().performClick()
        rule.waitForIdle()

        assertEquals(opened, navigator.currentRoute)
        assertEquals(listOf(FIRST_KEY, FIRST_KEY), stopApi.starts.map { it.second.stopKey })
    }

    @Test
    fun startIsNotActionableUntilTheFirstSetIsRead() {
        val loaded = CompletableDeferred<GoalNext>()
        show(withStops = true, readNext = { loaded.await() })
        navigator.open(SETUP)
        rule
            .onNode(revealAction())
            .performScrollTo()
            .assertIsNotEnabled()
            .performClick()
        assertEquals(SETUP, navigator.currentRoute)

        loaded.complete(goalNext("first-block"))
        rule.waitUntil {
            rule
                .onAllNodes(hasText(appString(R.string.onboarding_reveal_start)) and isEnabled())
                .fetchSemanticsNodes()
                .isNotEmpty()
        }
        rule.onNode(revealAction()).performScrollTo().performClick()
        rule.waitForIdle()
        assertEquals(listOf(FIRST_KEY), stopApi.starts.map { it.second.stopKey })
    }

    @Test
    fun aPlanThatDidntSaveAsSeenSaysSoAndStays() {
        show(mark = { throw ApiException(ApiError.Network) })
        navigator.open(SETUP)
        rule.onNode(revealAction()).performScrollTo().performClick()

        rule.onNodeWithText(appString(R.string.onboarding_save_failed)).assertExists()
        assertEquals(SETUP, navigator.currentRoute)
    }

    @Test
    fun aFirstStopThatDidntOpenSaysSoAndStays() {
        stopApi.start = { throw ApiException(ApiError.Network) }
        show(withStops = true)
        navigator.open(SETUP)
        rule.onNode(revealAction()).performScrollTo().performClick()

        rule.onNodeWithText(appString(R.string.today_step_open_failed)).assertExists()
        assertEquals(SETUP, navigator.currentRoute)
    }

    /** The reveal's one action: Start, or Continue into a set already started. */
    private fun revealAction() = hasText(appString(R.string.onboarding_reveal_start)) or hasText(appString(R.string.onboarding_continue))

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

        // Lesson 1 isn't known yet, so it's what the wait names.
        rule.onNodeWithText(appString(R.string.wait_writing_lesson_one)).assertIsDisplayed()
        planApi.shownPlan = planOf()
        rule.mainClock.advanceTimeBy(POLL_MILLIS)

        // Nothing moves on by itself: the plan that got ready here waits for the learner's press.
        rule.onNode(revealAction()).assertDoesNotExist()
        pressArrived(appString(R.string.onboarding_see_plan))
        rule.onNode(revealAction()).assertIsDisplayed()
    }

    @Test
    fun thePlansWaitTellsTalkBackOnceThePlanIsReadyFromARegionThereSinceItOpened() {
        planApi.shownPlan = planOf(ready = false)
        show()
        // TalkBack reads a polite region when its words change, never one that only appears with them.
        val region = rule.onNode(announcement("")).fetchSemanticsNode().id

        planApi.shownPlan = planOf()
        rule.mainClock.advanceTimeBy(POLL_MILLIS)

        assertEquals(region, rule.onNode(announcement(appString(R.string.wait_plan_ready))).fetchSemanticsNode().id)
    }

    private fun announcement(words: String) =
        SemanticsMatcher.expectValue(SemanticsProperties.LiveRegion, LiveRegionMode.Polite) and hasContentDescription(words)

    @Test
    fun anExamsDocumentsKeepBeingWaitedForPastTenMinutes() {
        planApi.shownPlan = planOf(notice = "reading")
        show()
        rule.mainClock.advanceTimeBy(ELEVEN_MINUTES)

        planApi.shownPlan = planOf()
        rule.mainClock.advanceTimeBy(POLL_MILLIS)

        pressArrived(appString(R.string.onboarding_see_plan))
        rule.onNode(revealAction()).assertIsDisplayed()
    }

    @Test
    fun aLostConnectionWhileTheDocumentsAreReadReconnectsAndThePlanWaitsForItsPress() {
        planApi.shownPlan = planOf(notice = "reading")
        show()
        planApi.planFailure = ApiException(ApiError.Network)
        rule.mainClock.advanceTimeBy(POLL_MILLIS * 3)

        rule.onNodeWithText(appString(R.string.generation_connection_lost)).assertIsDisplayed()

        planApi.planFailure = null
        planApi.shownPlan = planOf()
        rule.onNodeWithText(appString(R.string.generation_reconnect)).performScrollTo().performClick()
        rule.mainClock.advanceTimeBy(POLL_MILLIS)

        rule.onNodeWithText(appString(R.string.onboarding_see_plan)).assertExists()
        rule.onNode(revealAction()).assertDoesNotExist()
    }

    /** A press on what arrived by itself counts once the moment it holds presses back has passed on Android's clock too. */
    private fun pressArrived(label: String) {
        rule.mainClock.advanceTimeBy(UNSEEN_MILLIS)
        ShadowSystemClock.advanceBy(UNSEEN_MILLIS, TimeUnit.MILLISECONDS)
        rule.onNodeWithText(label).performScrollTo().performClick()
    }

    private companion object {
        const val POLL_MILLIS = 3_500L
        const val UNSEEN_MILLIS = 400L
        const val ELEVEN_MINUTES = 11 * 60_000L
        val SETUP = AppRoute.GoalSetup(GOAL_ID)
        val GUIDE: OnboardingGuide = ApiJson.decodeFromString(draftGuide(steps = listOf("done", "done", "current", "todo")))
        const val FIRST_KEY = "lesson:2b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f5101"
        const val FIRST_STOP = "What you own when you buy a share"
    }
}
