package com.zoonk.android.feature.checkpoint

import androidx.lifecycle.ViewModelStore
import com.zoonk.android.data.ANA
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.MainDispatcherRule
import com.zoonk.android.feature.practice.studyFeedback
import com.zoonk.android.feature.questions.Answer
import com.zoonk.api.models.Checkpoint
import com.zoonk.api.models.StudyAnswerFeedback
import com.zoonk.api.models.StudyAnswerInput
import com.zoonk.api.models.StudyBlockCompletion
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Rule
import org.junit.Test
import java.util.UUID

@OptIn(ExperimentalCoroutinesApi::class)
class CheckpointViewModelTest {
    private val dispatcher = StandardTestDispatcher()
    private val session = FakeSession(AuthenticatedSession(ANA, "token", "local"))
    private val sent = mutableListOf<StudyAnswerInput>()
    private var read: Checkpoint = checkpoint()
    private var readFailure: ApiException? = null
    private var answer: (StudyAnswerInput) -> StudyAnswerFeedback = { studyFeedback(isCorrect = true) }
    private var finishes = 0
    private var finish: suspend () -> StudyBlockCompletion = {
        finishes++
        throw ApiException(ApiError.Network)
    }

    @get:Rule
    val mainDispatcher = MainDispatcherRule(dispatcher)

    private fun store(): CheckpointStore {
        val api =
            object : CheckpointApi {
                override suspend fun checkpoint(
                    session: AuthenticatedSession,
                    blockId: UUID,
                ) = readFailure?.let { throw it } ?: read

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

    private suspend fun TestScope.started(store: CheckpointStore = store()): CheckpointViewModel {
        val viewModel = CheckpointViewModel(read.blockId, store) { 0L }
        viewModel.checkpoint.load()
        advanceUntilIdle()
        viewModel.begin((viewModel.checkpoint.state.value as LoadState.Loaded).value)
        return viewModel
    }

    private val CheckpointViewModel.state get() = requireNotNull(duel.value).state

    @Test
    fun aQuestionThisBuildCannotAskSaysToUpdateInsteadOfClosingTheAppOrAskingWithoutItsChart() =
        runTest(dispatcher) {
            val newer =
                mapOf(
                    "format" to JsonPrimitive("aNewFormat"),
                    "visual" to JsonObject(mapOf("kind" to JsonPrimitive("aNewChart"))),
                )

            newer.forEach { (field, value) ->
                read = checkpoint(duelQuestion(Q1), JsonObject(duelQuestion(Q2) + (field to value)))
                val checkpoint = store().checkpoints[read.blockId]
                checkpoint.load()
                advanceUntilIdle()

                assertEquals(field, LoadState.Failed(ApiError.UpdateNeeded), checkpoint.state.value)
            }
        }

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
    fun aDuelEndedElsewhereKeepsItsPlaceAndItsErrorWhenItCantBeReadAgain() =
        runTest(dispatcher) {
            val viewModel = started()
            viewModel.confirm(Answer.Choice(0))
            advanceUntilIdle()
            viewModel.next()

            answer = { throw ApiException(ApiError.Unavailable, "BLOCK_NOT_ACTIVE", 409) }
            readFailure = ApiException(ApiError.Network)
            viewModel.confirm(Answer.Choice(0))
            advanceUntilIdle()

            assertEquals(setOf(Q1), viewModel.state.verdicts.keys)
            assertEquals(DuelError.Answer, viewModel.state.error)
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
    fun leavingWhileTheDuelFinishesClosesAtOnceAndStillSendsTheSave() =
        runTest(dispatcher) {
            val saved = CompletableDeferred<Unit>()
            var received = false
            finish = {
                saved.await()
                received = true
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
            assertEquals(true, viewModel.closed.value)
            ViewModelStore().apply { put("block", viewModel) }.clear()

            saved.complete(Unit)
            advanceUntilIdle()
            assertEquals(true, received)
        }
}
