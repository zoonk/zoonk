package com.zoonk.android.feature.checkpoint

import com.zoonk.android.data.ANA
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.MutationResult
import com.zoonk.android.feature.player.SessionSteps
import com.zoonk.android.feature.practice.studyFeedback
import com.zoonk.android.feature.questions.Answer
import com.zoonk.android.navigation.AppRoute
import com.zoonk.api.models.Checkpoint
import com.zoonk.api.models.StudyAnswerFeedback
import com.zoonk.api.models.StudyAnswerInput
import com.zoonk.api.models.StudyBlockCompletion
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Before
import org.junit.Test
import java.util.UUID

@OptIn(ExperimentalCoroutinesApi::class)
class CheckpointViewModelTest {
    private val dispatcher = StandardTestDispatcher()
    private val session = FakeSession(AuthenticatedSession(ANA, "token", "local"))
    private val sent = mutableListOf<StudyAnswerInput>()
    private var read: Checkpoint = checkpoint()
    private var answer: (StudyAnswerInput) -> StudyAnswerFeedback = { studyFeedback(isCorrect = true) }
    private var finishes = 0
    private var finish: suspend () -> StudyBlockCompletion = {
        finishes++
        throw ApiException(ApiError.Network)
    }

    @Before
    fun main() = Dispatchers.setMain(dispatcher)

    @After
    fun reset() = Dispatchers.resetMain()

    private fun store(): CheckpointStore {
        val api =
            object : CheckpointApi {
                override suspend fun checkpoint(
                    session: AuthenticatedSession,
                    blockId: UUID,
                ) = read

                override suspend fun answer(
                    session: AuthenticatedSession,
                    checkpoint: Checkpoint,
                    input: StudyAnswerInput,
                ) = input.also(sent::add).let(answer)

                override suspend fun finish(
                    session: AuthenticatedSession,
                    checkpoint: Checkpoint,
                    timeZone: String,
                ) = finish()
            }
        return CheckpointStore(api, AppCache(session, CoroutineScope(SupervisorJob() + dispatcher))) { "UTC" }
    }

    private suspend fun TestScope.started(
        store: CheckpointStore = store(),
        sessionId: UUID? = null,
        steps: SessionSteps? = null,
    ): CheckpointViewModel {
        val viewModel = CheckpointViewModel(read.blockId, store, sessionId, steps) { 0L }
        viewModel.checkpoint.load()
        advanceUntilIdle()
        viewModel.begin((viewModel.checkpoint.state.value as LoadState.Loaded).value)
        return viewModel
    }

    private val CheckpointViewModel.state get() = requireNotNull(duel.value).state

    @Test
    fun aWonDuelAsksNoMoreAndFinishesOnce() =
        runTest(dispatcher) {
            val viewModel = started()

            viewModel.confirm(Answer.Choice(0))
            advanceUntilIdle()
            viewModel.next()
            viewModel.confirm(Answer.Choice(0))
            advanceUntilIdle()
            assertEquals(DuelDecision.Won, viewModel.state.score(requireNotNull(viewModel.duel.value).read).decision)

            viewModel.next()
            viewModel.next()
            advanceUntilIdle()

            assertEquals(listOf(Q1, Q2), sent.map { it.itemId.toString() })
            assertEquals(1, finishes)
            assertEquals(DuelError.Finish, viewModel.state.error)
        }

    @Test
    fun aFinishThatFailsEndsOnTryAgain() =
        runTest(dispatcher) {
            val viewModel = started()
            repeat(2) {
                viewModel.confirm(Answer.Choice(0))
                advanceUntilIdle()
                viewModel.next()
            }
            advanceUntilIdle()
            assertEquals(DuelError.Finish, viewModel.state.error)

            finish = { wonCompletion() }
            viewModel.retry()
            advanceUntilIdle()

            assertEquals(true, viewModel.state.showsResult)
            assertEquals(
                true,
                viewModel.state.completion
                    ?.checkpoint
                    ?.passed,
            )
            assertNull(viewModel.state.error)
        }

    @Test
    fun aVisitAfterAnAnswerStartsFromAReadMadeSinceNotTheOneKeptFromBefore() =
        runTest(dispatcher) {
            val store = store()
            started(store).confirm(Answer.Choice(0))
            advanceUntilIdle()

            read = checkpoint(duelQuestion(Q1, answered = true), duelQuestion(Q2), duelQuestion(Q3))
            val next = CheckpointViewModel(read.blockId, store) { 0L }
            next.begin((next.checkpoint.state.value as LoadState.Loaded).value)
            next.checkpoint.load()
            advanceUntilIdle()
            next.begin((next.checkpoint.state.value as LoadState.Loaded).value)

            val duel = requireNotNull(next.duel.value)
            assertEquals(Q2, duel.state.current(duel.read)?.itemId)
        }

    @Test
    fun tryAgainSendsTheSameAnswer() =
        runTest(dispatcher) {
            answer = { throw ApiException(ApiError.Network) }
            val viewModel = started()

            viewModel.confirm(Answer.Choice(1))
            advanceUntilIdle()
            assertEquals(DuelError.Answer, viewModel.state.error)

            answer = { studyFeedback(isCorrect = false) }
            viewModel.retry()
            advanceUntilIdle()

            assertEquals(2, sent.size)
            assertEquals(sent[0].answer, sent[1].answer)
            assertEquals(false, viewModel.state.feedback?.isCorrect)
            assertNull(viewModel.state.error)
        }

    @Test
    fun leavingWhileTheDuelFinishesWaitsForTheSave() =
        runTest(dispatcher) {
            val saved = CompletableDeferred<Unit>()
            finish = {
                saved.await()
                throw ApiException(ApiError.Network)
            }
            val viewModel = started()

            viewModel.confirm(Answer.Choice(0))
            advanceUntilIdle()
            viewModel.next()
            viewModel.confirm(Answer.Choice(0))
            advanceUntilIdle()
            viewModel.next()
            runCurrent()
            viewModel.close()
            runCurrent()
            assertEquals(false, viewModel.closed.value)

            saved.complete(Unit)
            advanceUntilIdle()
            assertEquals(true, viewModel.closed.value)
        }

    @Test
    fun theResultGoesOnInTheSessionItWasOpenedFromAndClosesOtherwise() =
        runTest(dispatcher) {
            val sessionId = UUID.randomUUID()
            val continued = mutableListOf<UUID>()
            val steps =
                object : SessionSteps {
                    override suspend fun continueSession(sessionId: UUID): MutationResult<AppRoute> {
                        continued += sessionId
                        return MutationResult.Done(AppRoute.Session(sessionId = sessionId.toString()))
                    }

                    override suspend fun stop(sessionId: UUID): MutationResult<AppRoute> = error("Not stopped")
                }

            val fromSession = started(sessionId = sessionId, steps = steps)
            fromSession.continueOn()
            advanceUntilIdle()
            assertEquals(listOf(sessionId), continued)
            assertEquals(AppRoute.Session(sessionId = sessionId.toString()), fromSession.sessionMover?.route?.value)
            assertEquals(false, fromSession.closed.value)

            val fromPlan = started()
            fromPlan.continueOn()
            assertEquals(true, fromPlan.closed.value)
        }
}
