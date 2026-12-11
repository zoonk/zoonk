package com.zoonk.android.feature.activities.code

import com.zoonk.android.data.ApiError
import com.zoonk.android.data.MutationResult
import com.zoonk.android.ui.components.Limit
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.flow.consumeAsFlow
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.time.Clock
import java.util.UUID

@OptIn(ExperimentalCoroutinesApi::class)
class CodeRunModelTest {
    private val dispatcher = StandardTestDispatcher()
    private val asked = mutableListOf<Pair<UUID, String>>()
    private val inputs = mutableListOf<List<String>>()
    private var updates = Channel<CodeRunUpdate>(Channel.UNLIMITED)
    private val model =
        CodeRunModel(
            CodeRuns { requestId, _, code, input ->
                asked += requestId to code
                inputs += input
                updates = Channel(Channel.UNLIMITED)
                updates.consumeAsFlow()
            },
            Clock.systemUTC(),
        )

    private val printed = ProgramRun(null, "", "hello\n", ProgramStop.Done, runId = "ec8eedd5-7adf-48aa-b686-ed38e40340b5")

    @Before
    fun start() {
        Dispatchers.setMain(dispatcher)
    }

    @After
    fun stop() {
        Dispatchers.resetMain()
    }

    private fun CodeRunModel.run(
        code: String,
        language: String,
    ) = run(RunSource(code), language)

    private fun end(result: MutationResult<ProgramRun>) {
        updates.trySend(CodeRunUpdate.Ended(result))
        updates.close()
    }

    @Test
    fun aRunShowsHowFarItGotThenWhatItPrinted() =
        runTest(dispatcher) {
            model.run("class Main {}", "java")
            runCurrent()
            assertTrue(model.isRunning)
            assertNull(model.phase)

            updates.send(CodeRunUpdate.Phase(CodeRunPhase.Compiling))
            runCurrent()
            assertEquals(CodeRunPhase.Compiling, model.phase)

            end(MutationResult.Done(printed))
            runCurrent()
            assertFalse(model.isRunning)
            assertNull(model.phase)
            assertEquals(
                "class Main {}",
                model.result.value
                    ?.source
                    ?.code,
            )
            assertEquals(printed, model.result.value?.run)
        }

    @Test
    fun aRunWhoseEndWasLostAsksAgainWithTheSameRequestUntilItLands() =
        runTest(dispatcher) {
            model.run("a", "go")
            runCurrent()
            end(MutationResult.Failed(ApiError.Network))
            runCurrent()
            assertEquals(ServerRunIssue.Offline, model.issue.value)

            model.run("a", "go")
            runCurrent()
            assertNull(model.issue.value)
            end(MutationResult.Done(printed))
            runCurrent()

            model.run("a", "go")
            runCurrent()

            assertEquals(asked[0].first, asked[1].first)
            assertNotEquals(asked[1].first, asked[2].first)
        }

    @Test
    fun aServerErrorMayHaveRunSoTheSameCodeAsksAgainWithTheSameRequest() =
        runTest(dispatcher) {
            model.run("a", "go")
            runCurrent()
            end(MutationResult.Failed(ApiError.Unavailable, status = 503))
            runCurrent()
            assertEquals(ServerRunIssue.Unavailable, model.issue.value)

            model.run("a", "go")
            runCurrent()

            assertEquals(asked[0].first, asked[1].first)
        }

    @Test
    fun editedCodeAfterALostRunIsANewRequest() =
        runTest(dispatcher) {
            model.run("a", "go")
            runCurrent()
            end(MutationResult.Failed(ApiError.Network))
            runCurrent()

            model.run("b", "go")
            runCurrent()

            assertNotEquals(asked[0].first, asked[1].first)
        }

    @Test
    fun aLostRunAsksAgainByItsRequestOnlyOnTheSameInput() =
        runTest(dispatcher) {
            model.run(RunSource("a", listOf("tea", "3")), "go")
            runCurrent()
            end(MutationResult.Failed(ApiError.Network))
            runCurrent()

            model.run(RunSource("a", listOf("tea", "4")), "go")
            runCurrent()
            end(MutationResult.Failed(ApiError.Network))
            runCurrent()

            model.run(RunSource("a", listOf("tea", "4")), "go")
            runCurrent()
            end(MutationResult.Done(printed))
            runCurrent()

            assertEquals(listOf(listOf("tea", "3"), listOf("tea", "4"), listOf("tea", "4")), inputs)
            assertNotEquals(asked[0].first, asked[1].first)
            assertEquals(asked[1].first, asked[2].first)
            assertEquals(
                listOf("tea", "4"),
                model.result.value
                    ?.source
                    ?.input,
            )
        }

    @Test
    fun aRunTheServerAnsweredIsNeverAskedAgainByItsRequest() =
        runTest(dispatcher) {
            model.run("a", "rust")
            runCurrent()
            end(MutationResult.Done(printed.copy(stop = ProgramStop.Unavailable, output = "")))
            runCurrent()
            assertEquals(ServerRunIssue.Unavailable, model.issue.value)
            assertNull(model.result.value)

            model.run("a", "rust")
            runCurrent()
            end(MutationResult.Failed(ApiError.Unavailable, "SIGN_UP_REQUIRED", 403))
            runCurrent()
            assertEquals(ServerRunIssue.Limited(Limit.SignUpRequired), model.issue.value)

            model.run("a", "rust")
            runCurrent()

            assertEquals(3, asked.map { it.first }.toSet().size)
        }

    @Test
    fun aProgramOverTheSizeLimitInUtf8BytesIsNeverSent() =
        runTest(dispatcher) {
            model.run("é".repeat(MAX_CODE_BYTES / 2 + 1), "java")
            runCurrent()

            assertEquals(ServerRunIssue.TooLong, model.issue.value)
            assertFalse(model.isRunning)
            assertTrue(asked.isEmpty())

            model.run("é".repeat(MAX_CODE_BYTES / 2), "java")
            runCurrent()

            assertNull(model.issue.value)
            assertEquals(1, asked.size)
        }

    @Test
    fun aProgramTheServerRefusesAsTooLongSaysSo() =
        runTest(dispatcher) {
            model.run("a", "java")
            runCurrent()
            end(MutationResult.Failed(ApiError.Unavailable, "CODE_TOO_LONG", 400))
            runCurrent()

            assertEquals(ServerRunIssue.TooLong, model.issue.value)
        }

    @Test
    fun aRunStillGoingWhenTheLearnerLeavesStopsAndShowsNothing() =
        runTest(dispatcher) {
            model.run("a", "java")
            runCurrent()

            model.visit.end()
            runCurrent()
            end(MutationResult.Done(printed))
            runCurrent()

            assertFalse(model.isRunning)
            assertNull(model.result.value)
        }

    @Test
    fun aSecondTapWhileRunningAsksNothing() =
        runTest(dispatcher) {
            model.run("a", "java")
            runCurrent()
            model.run("a", "java")
            runCurrent()

            assertEquals(1, asked.size)
        }
}
