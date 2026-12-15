package com.zoonk.android.feature.mistakes

import com.zoonk.android.data.ANA
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.LoadState
import com.zoonk.android.feature.audio.DisputeAnswer
import com.zoonk.android.feature.audio.FakeSpokenTakeApi
import com.zoonk.android.feature.audio.VoiceRecording
import com.zoonk.android.feature.practice.Graded
import com.zoonk.android.feature.questions.Answer
import com.zoonk.android.ui.components.MomentScore
import kotlinx.coroutines.CompletableDeferred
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
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.util.UUID

/**
 * A replayed spoken take the learner said they said right is neither right nor wrong in the run and its score; its id stays among
 * the run's answers for the server to resolve, and the end waits for the dispute. One that counted keeps its miss.
 */
@OptIn(ExperimentalCoroutinesApi::class)
class MistakeDisputeTest {
    private val dispatcher = StandardTestDispatcher()
    private val session = FakeSession(AuthenticatedSession(ANA, "token", "local"))
    private val takes = FakeSpokenTakeApi()
    private val audio = byteArrayOf(7, 3)

    @Before
    fun main() = Dispatchers.setMain(dispatcher)

    @After
    fun reset() = Dispatchers.resetMain()

    private suspend fun TestScope.replayed(): Pair<MistakePracticeViewModel, FakeMistakesApi> {
        val api = FakeMistakesApi(practice(spokenLessonEntry(FIRST_MISTAKE), practiceEntry(SECOND_MISTAKE, practiceQuestion(SECOND))))
        api.speak = { spokenReplayGrade(practiceFeedback(isCorrect = false, answerId = TAKE), disputeId = TAKE) }
        api.answer = { practiceFeedback(answerId = SECOND_ANSWER) }
        val viewModel =
            practiceViewModel(AppCache(session, CoroutineScope(SupervisorJob() + dispatcher)), api, sessions = session, takes = takes)
        viewModel.practice.load()
        advanceUntilIdle()
        viewModel.begin((viewModel.practice.state.value as LoadState.Loaded).value)
        val task =
            viewModel.state.value!!
                .read.tasks[0] as MistakePracticeTask.Lesson
        viewModel.gradeSpoken(task, VoiceRecording(audio, 1_200))
        advanceUntilIdle()
        return viewModel to api
    }

    private fun MistakePracticeViewModel.playSecond() {
        val shown = requireNotNull(state.value)
        next(shown.read.questions)
        val now = requireNotNull(state.value)
        submit(now.read.questions[0], Answer.Choice(0))
    }

    @Test
    fun aDisputedReplayIsNeitherRightNorWrongAndLeavingWaitsForIt() =
        runTest(dispatcher) {
            val gate = CompletableDeferred<Unit>()
            takes.dispute = {
                gate.await()
                DisputeAnswer.Disputed(recordingWanted = true)
            }
            val (viewModel, api) = replayed()
            assertEquals(
                Graded(isCorrect = false, blank = false),
                viewModel.state.value!!
                    .run.answers[0],
            )

            try {
                viewModel.disputeTake()
                viewModel.leave()
                advanceUntilIdle()
                assertEquals(false, viewModel.closed.value)
            } finally {
                gate.complete(Unit)
            }

            advanceUntilIdle()
            val state = viewModel.state.value!!
            assertEquals(Graded(isCorrect = false, blank = true), state.run.answers[0])
            assertEquals(MomentScore(0, 0), state.score)
            assertTrue(viewModel.closed.value)
            assertTrue(api.finishes.isEmpty())
        }

    @Test
    fun theNextAnswerWaitsForTheDispute() =
        runTest(dispatcher) {
            val gate = CompletableDeferred<Unit>()
            takes.dispute = {
                gate.await()
                DisputeAnswer.Disputed(recordingWanted = false)
            }
            val (viewModel, api) = replayed()

            try {
                viewModel.disputeTake()
                viewModel.playSecond()
                advanceUntilIdle()
                val state = viewModel.state.value!!
                assertEquals(1, state.run.index)
                assertNull(state.dispute)
                assertTrue("The next answer must not count the disputed take", api.rawAnswers.isEmpty())
            } finally {
                gate.complete(Unit)
            }

            advanceUntilIdle()
            assertEquals(
                SECOND,
                api.answers
                    .single()
                    .itemId
                    .toString(),
            )
            val state = viewModel.state.value!!
            assertEquals(setOf(0), state.disputed)
            viewModel.next(state.read.questions)
            advanceUntilIdle()
            assertEquals(MomentScore(1, 1), viewModel.state.value!!.score)
            assertEquals(listOf(TAKE, SECOND_ANSWER).map(UUID::fromString), api.finishes.single().answerIds)
        }

    @Test
    fun theVerdictInViewSaysNotCountedAndSendsTheGradedBytes() =
        runTest(dispatcher) {
            val (viewModel, _) = replayed()
            val stepId =
                (
                    viewModel.state.value!!
                        .read.tasks[0] as MistakePracticeTask.Lesson
                ).step.id

            viewModel.disputeTake()
            advanceUntilIdle()
            assertTrue(
                viewModel.state.value!!
                    .lesson!!
                    .results
                    .getValue(stepId)
                    .disputed,
            )

            viewModel.sendTakeRecording()
            advanceUntilIdle()
            assertArrayEquals(audio, takes.recordings.single().second)
        }

    @Test
    fun aReplayThatCountedKeepsItsMiss() =
        runTest(dispatcher) {
            takes.dispute = { DisputeAnswer.Counted }
            val (viewModel, _) = replayed()

            viewModel.disputeTake()
            advanceUntilIdle()

            val state = viewModel.state.value!!
            assertEquals(Graded(isCorrect = false, blank = false), state.run.answers[0])
            assertTrue(state.disputed.isEmpty())
        }

    private companion object {
        const val TAKE = "00000000-0000-4000-8000-000000000077"
        const val SECOND = "6c4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b"
        const val SECOND_ANSWER = "5d4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b"
    }
}
