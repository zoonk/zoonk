package com.zoonk.android.feature.search

import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.feature.session.FakeGoalStopApi
import com.zoonk.android.feature.session.GoalStopStore
import com.zoonk.android.feature.session.StopRef
import com.zoonk.android.feature.session.TODAY_GOAL
import com.zoonk.android.feature.session.onSet
import com.zoonk.android.feature.session.todayResponse
import com.zoonk.android.feature.today.FakeTodayApi
import com.zoonk.android.feature.today.TodayStore
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Before
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class SearchViewModelTest {
    private val dispatcher = StandardTestDispatcher()
    private val session = FakeSession(AuthenticatedSession("ana", "token-a", "local-a"))

    @Before
    fun main() = Dispatchers.setMain(dispatcher)

    @After
    fun reset() = Dispatchers.resetMain()

    private val study = FakeGoalStopApi()

    @Test
    fun continuingAgainWhileTheStopStillOpensSendsOneRequest() =
        runTest(dispatcher) {
            val vm = searchWithAStopToContinue()

            vm.continueStop(STOP)
            vm.continueStop(STOP)
            advanceUntilIdle()

            assertEquals(listOf(NEXT), startedStops())
        }

    @Test
    fun aStopThatOpensAfterThePageLeftOpensNothingOnReturn() =
        runTest(dispatcher) {
            val vm = searchWithAStopToContinue()

            vm.continueStop(STOP)
            vm.visit.end()
            advanceUntilIdle()

            assertEquals(listOf(NEXT), startedStops())
            assertNull(vm.continued.value)
        }

    /** Search with the summary's next stop to continue, its start run by the test's scheduler. */
    private fun TestScope.searchWithAStopToContinue(): SearchViewModel {
        val cache = AppCache(session, CoroutineScope(SupervisorJob() + dispatcher))
        val today = TodayStore(FakeTodayApi(listOf(todayResponse("mid-set"))), cache, backgroundScope, { "UTC" })
        return SearchViewModel(GoalStopStore(study, cache, today) { "UTC" })
    }

    private fun startedStops() = study.starts.map { it.second.stopKey }

    private companion object {
        val NEXT = onSet("mid-set-review-later").nextKey
        val STOP = StopRef(TODAY_GOAL, onSet("mid-set-review-later").set.id, NEXT.orEmpty())
    }
}
