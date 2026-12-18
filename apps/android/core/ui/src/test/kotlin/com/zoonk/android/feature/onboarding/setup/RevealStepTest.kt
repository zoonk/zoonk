package com.zoonk.android.feature.onboarding.setup

import androidx.compose.runtime.mutableStateOf
import androidx.lifecycle.ViewModelStore
import androidx.navigation3.runtime.NavBackStack
import androidx.navigation3.runtime.NavKey
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.SignInResult
import com.zoonk.android.feature.onboarding.FakeOnboardingApi
import com.zoonk.android.feature.onboarding.GOAL_ID
import com.zoonk.android.feature.onboarding.OnboardingApi
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.session.FakeGoalStopApi
import com.zoonk.android.feature.session.GoalStopStore
import com.zoonk.android.feature.session.StopRef
import com.zoonk.android.feature.session.goalNextJson
import com.zoonk.android.feature.session.ref
import com.zoonk.android.feature.session.route
import com.zoonk.android.feature.session.studyNext
import com.zoonk.android.feature.today.FakeTodayApi
import com.zoonk.android.feature.today.TodayStore
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.api.models.GoalStopStart
import com.zoonk.api.models.OnboardingMissions
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import java.util.UUID

@OptIn(ExperimentalCoroutinesApi::class)
@RunWith(AndroidJUnit4::class)
class RevealStepTest {
    private val here = AppRoute.GoalSetup(GOAL_ID)
    private val stopApi = FakeGoalStopApi()
    private val lesson = (stopApi.start() as GoalStopStart.GoalStopStartedValue).value.opening.route()

    /** The first block's first stop, which Start opens. */
    private val first: StopRef =
        studyNext("first-block")
            .block.stops
            .first()
            .ref(UUID.fromString(GOAL_ID))

    private fun check(
        mark: suspend () -> Unit = {},
        prepareToday: suspend () -> Unit = {},
        body: suspend TestScope.(RevealViewModel) -> Unit,
    ) = runTest {
        Dispatchers.setMain(StandardTestDispatcher(testScheduler))
        val models = ViewModelStore()
        try {
            val api =
                object : OnboardingApi by FakeOnboardingApi() {
                    override suspend fun markPlanRevealed(
                        session: AuthenticatedSession,
                        goalId: String,
                    ): OnboardingMissions? {
                        mark()
                        return null
                    }
                }
            val session = FakeSession(AuthenticatedSession("ana", "token-a", "local-a"))
            val cache = AppCache(session, backgroundScope)
            val store = OnboardingStore(api, cache, session) { SignInResult.SignedIn }
            val stops =
                GoalStopStore(stopApi, cache, TodayStore(FakeTodayApi(emptyList()), cache, backgroundScope, timeZone = { "UTC" })) { "UTC" }
            val vm = RevealViewModel(store, RevealDoors(prepareToday, stops))
            models.put("reveal", vm)
            body(vm)
        } finally {
            models.clear()
            Dispatchers.resetMain()
        }
    }

    private fun navigator() =
        AppNavigator(
            stacks = AppTab.entries.associateWith { NavBackStack<NavKey>(it.root) },
            selected = mutableStateOf(AppTab.Today),
            tasks = NavBackStack(),
            openWebPage = {},
        ).also { it.open(here) }

    /** What the reveal's page does on its next frame (`ActOn`): leads where the reveal owes, then says so. */
    private fun RevealViewModel.act(navigator: AppNavigator) =
        revealed.value?.let {
            leadToRevealed(navigator, it)
            revealed.acted(it)
        }

    @Test
    fun aStopOpenedFromAVisitThatEndedOpensNothingOnReturn() {
        val marked = CompletableDeferred<Unit>()
        check(mark = { marked.await() }) { vm ->
            val navigator = navigator()

            vm.start(GOAL_ID, first)
            runCurrent()
            navigator.select(AppTab.Plan)
            vm.visit.end()
            navigator.select(AppTab.Today)
            marked.complete(Unit)
            runCurrent()
            vm.act(navigator)

            assertEquals(here, navigator.currentRoute)
            assertTrue("no stop of an ended visit is started", stopApi.starts.isEmpty())
        }
    }

    @Test
    fun aStopOpenedWhileTheSetupIsRecreatedLeadsThereOnce() {
        val marked = CompletableDeferred<Unit>()
        check(mark = { marked.await() }) { vm ->
            val navigator = navigator()

            // A recreation: no frame acts while it marks and opens; the next one does.
            vm.start(GOAL_ID, first)
            marked.complete(Unit)
            runCurrent()
            vm.act(navigator)

            assertEquals(lesson, navigator.currentRoute)
            assertNull(vm.revealed.value)
            navigator.back()
            assertEquals(AppRoute.Today, navigator.currentRoute)
        }
    }

    @Test
    fun startFromAVisitThatEndedLeadsNowhereOnReturn() {
        val marked = CompletableDeferred<Unit>()
        check(mark = { marked.await() }) { vm ->
            val navigator = navigator()

            vm.start(GOAL_ID, null)
            runCurrent()
            vm.visit.end()
            marked.complete(Unit)
            runCurrent()
            vm.act(navigator)

            assertEquals(here, navigator.currentRoute)
        }
    }

    @Test
    fun startWithoutAFirstBlockLeadsToTodayOnceWhileTheSetupIsRecreated() {
        val prepared = CompletableDeferred<Unit>()
        check(prepareToday = { prepared.await() }) { vm ->
            val navigator = navigator()

            // A recreation: no frame acts while it marks and reads Today; the next one does.
            vm.start(GOAL_ID, null)
            prepared.complete(Unit)
            runCurrent()
            vm.act(navigator)

            assertEquals(AppRoute.Today, navigator.currentRoute)
            assertNull(vm.revealed.value)
        }
    }

    @Test
    fun markingFinishesBeforeOpeningAndRepeatedTapsDoNoWork() {
        val marked = CompletableDeferred<Unit>()
        var marks = 0
        check(
            mark = {
                marks++
                marked.await()
            },
        ) { vm ->
            vm.start(GOAL_ID, first)
            vm.start(GOAL_ID, first)
            runCurrent()
            assertEquals(1, marks)
            assertTrue(stopApi.starts.isEmpty())
            assertTrue(vm.starting)
            marked.complete(Unit)
            runCurrent()
            assertEquals(listOf(UUID.fromString(GOAL_ID) to first.key), stopApi.starts.map { it.first to it.second.stopKey })
            assertEquals(Revealed(lesson), vm.revealed.value)
            assertFalse(vm.starting)
        }
    }

    @Test
    fun markAndOpenFailuresSayWhichFailedAndCanBeRetried() {
        var markFails = true
        val opens = stopApi.start
        stopApi.start = { throw ApiException(ApiError.Network) }
        check(mark = { if (markFails) throw ApiException(ApiError.Network) }) { vm ->
            vm.start(GOAL_ID, first)
            runCurrent()
            assertTrue(stopApi.starts.isEmpty())
            assertEquals(RevealFailure.Save, vm.failed)
            assertNull(vm.revealed.value)

            markFails = false
            vm.start(GOAL_ID, first)
            runCurrent()
            assertEquals(1, stopApi.starts.size)
            assertEquals(RevealFailure.Open, vm.failed)
            assertNull(vm.revealed.value)

            stopApi.start = opens
            vm.start(GOAL_ID, first)
            runCurrent()
            assertEquals(Revealed(lesson), vm.revealed.value)
            assertNull(vm.failed)
        }
    }

    @Test
    fun aStopThatChangedLeadsNowhereAndStopsBeingBusy() {
        stopApi.start = { FakeGoalStopApi.startChanged(goalNextJson("review-next")) }
        check { vm ->
            vm.start(GOAL_ID, first)
            runCurrent()

            assertNull(vm.revealed.value)
            assertFalse(vm.starting)
            assertNull(vm.failed)
        }
    }

    @Test
    fun aStopWaitsForTodayBeforeLeadingThereAndKeepsALaterBack() {
        val prepared = CompletableDeferred<Unit>()
        check(prepareToday = { prepared.await() }) { vm ->
            val navigator = navigator()

            vm.start(GOAL_ID, first)
            runCurrent()
            vm.act(navigator)
            assertEquals(here, navigator.currentRoute)
            assertTrue(vm.starting)
            prepared.complete(Unit)
            runCurrent()
            vm.act(navigator)

            assertEquals(lesson, navigator.currentRoute)
            assertFalse(vm.starting)
            navigator.back()
            assertEquals(AppRoute.Today, navigator.currentRoute)
        }
    }
}
