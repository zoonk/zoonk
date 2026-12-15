package com.zoonk.android.feature.mock.runner

import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.DraftStore
import com.zoonk.android.data.DraftsChange
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.WritingRuns
import com.zoonk.android.data.writingWaits
import com.zoonk.android.feature.mock.result.finishedMock
import com.zoonk.api.models.MockExam
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import kotlin.time.Duration.Companion.seconds

/** A hand-in answers with the score at once and records what it earned a moment later: the runner waits for that in place. */
@OptIn(ExperimentalCoroutinesApi::class)
class MockSettlingTest {
    @get:Rule
    val folder = TemporaryFolder()

    private val dispatcher = StandardTestDispatcher()
    private val ana = AuthenticatedSession("ana", "token", "local")
    private val session = FakeSession(ana)
    private val api = FakeMockRunApi(lastSection())
    private var rereads = 0
    private lateinit var cache: AppCache
    private val runners = mutableListOf<MockRunnerViewModel>()

    @Before
    fun main() = Dispatchers.setMain(dispatcher)

    @After
    fun reset() = Dispatchers.resetMain()

    private fun lastSection() =
        runningMock(
            extra =
                """"sections":[{"breakAfterMinutes":null,"colorKey":"math","essays":0,"index":0,"minutes":30,"name":"Mathematics","navigation":null,"questions":2,"status":"current","tools":null}]""",
        )

    private val settling = finishedMock(extra = """"settling":true""")
    private val handedIn = runningMock(current = "null", extra = """"status":"handedIn","sections":[],"settling":true""")

    /** The screen's read: each one goes to the runner as the opening's refresh would. */
    private suspend fun TestScope.runner(): MockRunnerViewModel {
        val scope = CoroutineScope(SupervisorJob() + dispatcher)
        val drafts = DraftStore(folder.root, scope, io = dispatcher)
        drafts.follow { DraftsChange(next = ana.accountId) }
        cache = AppCache(session, scope)
        val store = MockRunStore(api, cache, drafts) { "UTC" }
        val read = store.open(RUN_BLOCK)
        read.load()
        lateinit var runner: MockRunnerViewModel
        runner =
            MockRunnerViewModel(
                store,
                session,
                RUN_BLOCK,
                (read.state.value as LoadState.Loaded).value,
                reread = {
                    rereads++
                    runner.show(api.mock)
                },
                writingWaits = writingWaits(WritingRuns()),
                time = testScheduler.timeSource,
            ).also(runners::add)
        return runner
    }

    /** Leaves the screen at the end, as the learner does, so a mock that never settles stops being read. */
    private fun settlingTest(body: suspend TestScope.() -> Unit) =
        runTest(dispatcher) {
            body()
            runners.forEach { it.onStop() }
        }

    private suspend fun TestScope.handIn(): MockRunnerViewModel {
        val viewModel = runner()
        api.mock = settling
        viewModel.submitSection()
        runCurrent()
        return viewModel
    }

    // Fails: the learner waits for a second request before the score shows.
    @Test
    fun theLastSectionsHandInShowsTheScoreItAnsweredWith() =
        settlingTest {
            val viewModel = handIn()

            assertEquals(MockExam.Status.FINISHED, viewModel.state.value.view.status)
            assertEquals(1, api.reads)
        }

    // Fails: the earned screens wait seconds longer than they need, or the phone reads the mock without pause.
    @Test
    fun aSettlingResultIsReadEverySecondAtFirstThenEveryThreeSeconds() =
        settlingTest {
            handIn()

            advanceTimeBy(10.seconds)
            runCurrent()
            assertEquals(9, rereads)
            assertEquals(1, api.finishes)

            advanceTimeBy(6.seconds)
            runCurrent()
            assertEquals(11, rereads)
        }

    // Fails: the phone keeps reading a settled mock, and Today and the plan still show what they showed before the mock.
    @Test
    fun readingStopsOnceSettledAndWhatItMovedIsReadAgain() =
        settlingTest {
            val viewModel = handIn()
            var progressReads = 0
            val progress = cache.resource(Audience.SignedIn, setOf(DataDomain.UserProgress)) { ++progressReads }
            progress.load()

            api.mock = finishedMock()
            advanceTimeBy(1.seconds)
            runCurrent()
            advanceTimeBy(30.seconds)
            progress.load()

            assertEquals(1, rereads)
            assertFalse(viewModel.state.value.view.settling)
            assertEquals(2, progressReads)
        }

    // Fails: a lost background start leaves the learner on a busy Continue for good.
    @Test
    fun aSettlementStillPendingAfterFiveSecondsIsWokenOnce() =
        settlingTest {
            handIn()

            advanceTimeBy(4.seconds)
            runCurrent()
            assertEquals(0, api.finishes)

            advanceTimeBy(60.seconds)
            runCurrent()
            assertEquals(1, api.finishes)
        }

    // Fails: "See result" pressed while waiting sends a second finish a moment later.
    @Test
    fun seeResultPressedWhileHandedInIsTheOneWakeUp() =
        settlingTest {
            val viewModel = runner()
            api.mock = handedIn
            viewModel.submitSection()
            runCurrent()
            assertEquals(MockExam.Status.HANDED_IN, viewModel.state.value.view.status)

            viewModel.finish()
            runCurrent()
            advanceTimeBy(60.seconds)
            runCurrent()

            assertEquals(1, api.finishes)
        }

    // Fails: a result opened while its settlement's start was lost waits forever, or the phone keeps finishing it.
    @Test
    fun aMockOpenedWhileSettlingIsStartedAgainOnce() =
        settlingTest {
            api.mock = settling
            val viewModel = runner()

            advanceTimeBy(60.seconds)
            runCurrent()

            assertEquals(1, api.finishes)
            assertTrue(rereads > 0)
            assertFalse(viewModel.openedFinished)
        }

    // Fails: the phone keeps reading in the background, or the result never settles when the learner comes back.
    @Test
    fun readingPausesInTheBackgroundAndResumesOnReturn() =
        settlingTest {
            val viewModel = handIn()
            advanceTimeBy(2.seconds)
            runCurrent()
            val before = rereads

            viewModel.onStop()
            advanceTimeBy(60.seconds)
            runCurrent()
            assertEquals(before, rereads)

            api.mock = finishedMock()
            viewModel.onStart()
            advanceTimeBy(5.seconds)
            runCurrent()
            assertFalse(viewModel.state.value.view.settling)
        }

    // Fails: a result reopened later plays its earned screens again.
    @Test
    fun aSettledResultOpenedAgainNeverCelebrates() =
        settlingTest {
            api.mock = finishedMock()

            assertTrue(runner().openedFinished)
        }
}
