package com.zoonk.android.feature.testout

import androidx.lifecycle.SavedStateHandle
import com.zoonk.android.data.ANA
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.GenerationEvent
import com.zoonk.android.data.GenerationSource
import com.zoonk.android.feature.plan.FakePlanApi
import com.zoonk.android.feature.plan.PlanStore
import com.zoonk.android.feature.practice.UndoState
import com.zoonk.android.feature.questions.Answer
import com.zoonk.android.feature.questions.Question
import com.zoonk.android.feature.questions.QuestionFormat
import com.zoonk.api.models.CompletedLanguageConversationReached
import com.zoonk.api.models.Generation
import com.zoonk.api.models.PathPlanChangeDecisionInput
import com.zoonk.api.models.StartTestOut200Response
import com.zoonk.api.models.TestOut
import com.zoonk.api.models.TestOutAnswerInput
import com.zoonk.api.models.TestOutCelebration
import com.zoonk.api.models.TestOutResult
import com.zoonk.api.models.TestOutScopeLevel
import com.zoonk.api.models.TrueFalseLabels
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.util.UUID

/** What the app owns of a test-out: one start per tap, answers saved in order, a held save, a stop, and the result. */
@OptIn(ExperimentalCoroutinesApi::class)
class TestOutViewModelTest {
    private val dispatcher = StandardTestDispatcher()
    private val signedIn = AuthenticatedSession(ANA, "token", "local")
    private val goalId = UUID.fromString(GOAL)
    private val sittingId = UUID.fromString(SITTING)
    private val questions =
        List(3) { Question("00000000-0000-4000-8000-00000000000$it", QuestionFormat.MultipleChoice, "Q$it", listOf("a", "b")) }
    private val starts = mutableListOf<TestOutSubject>()
    private val answers = mutableListOf<TestOutAnswerInput>()
    private var finishes = 0
    private var answerFails = false
    private val plansApi = FakePlanApi()
    private var clock = 0L

    @Before
    fun main() = Dispatchers.setMain(dispatcher)

    @After
    fun reset() = Dispatchers.resetMain()

    private fun sitting(
        answered: Long = 0,
        result: TestOutResult? = null,
        celebration: TestOutCelebration? = null,
    ) = TestOut(
        answered = answered,
        celebration = celebration,
        chapterId = null,
        chapterTitle = null,
        generationId = null,
        id = sittingId,
        lessonsAhead = 4,
        level = TestOut.Level.B2,
        questions = emptyList(),
        result = result,
        targetLanguage = "es",
        total = questions.size.toLong(),
        trueFalseLabels = TrueFalseLabels.TRUE_FALSE,
    )

    private val passed =
        TestOutResult(
            answered = 3,
            changeId = UUID.fromString(CHANGE),
            correct = 3,
            lessonsSkipped = 4,
            passed = true,
            total = 3,
            undone = false,
            week = null,
        )

    private fun TestScope.store(): Pair<TestOutStore, PlanStore> {
        val cache = AppCache(FakeSession(signedIn), CoroutineScope(SupervisorJob() + dispatcher))
        val api =
            object : TestOutApi {
                override suspend fun start(
                    session: AuthenticatedSession,
                    goalId: UUID,
                    subject: TestOutSubject,
                ): StartTestOut200Response {
                    starts += subject
                    return StartTestOut200Response.TestOutValue(sitting())
                }

                override suspend fun testOut(
                    session: AuthenticatedSession,
                    key: TestOutKey,
                ) = sitting(answered = answers.size.toLong())

                override suspend fun answer(
                    session: AuthenticatedSession,
                    key: TestOutKey,
                    input: TestOutAnswerInput,
                ): TestOut {
                    if (answerFails) throw ApiException(ApiError.Network)
                    answers += input
                    return sitting(answered = answers.size.toLong())
                }

                override suspend fun finish(
                    session: AuthenticatedSession,
                    key: TestOutKey,
                ): TestOut {
                    finishes++
                    val reached = CompletedLanguageConversationReached(energy = null, level = null)
                    return sitting(
                        answered = answers.size.toLong(),
                        result = passed,
                        celebration = TestOutCelebration(null, emptyList(), reached, null),
                    )
                }
            }
        return TestOutStore(api, cache) { "UTC" } to PlanStore(plansApi, cache)
    }

    private val generations =
        object : GenerationSource {
            override fun events(id: String): Flow<GenerationEvent> =
                flowOf(GenerationEvent(status = "completed", step = "testOutQuestionsReady"))

            override suspend fun status(id: String) = Generation.Status.COMPLETED
        }

    private fun TestScope.viewModel(saved: SavedStateHandle = SavedStateHandle()): TestOutViewModel {
        val (store, plans) = store()
        return TestOutViewModel(
            goalId,
            TestOutSubject.Level(TestOutScopeLevel.Level.B2),
            null,
            store,
            plans,
            generations,
            saved,
        ) { clock }
    }

    private fun TestScope.opened(viewModel: TestOutViewModel) {
        advanceUntilIdle()
        viewModel.begin(sitting(answered = answers.size.toLong()))
    }

    @Test
    fun theTapStartsOneSittingAndARestoredVisitDoesNotStartAgain() =
        runTest(dispatcher) {
            val saved = SavedStateHandle()
            viewModel(saved)
            advanceUntilIdle()
            assertEquals(1, starts.size)
            assertEquals(SITTING, saved.get<String>("testOutId"))

            val restored = viewModel(saved)
            advanceUntilIdle()

            assertEquals(1, starts.size)
            assertEquals(sittingId, restored.ui.value.testOutId)
        }

    @Test
    fun eachAnswerSavesInOrderAndTheLastOneFinishesTheTest() =
        runTest(dispatcher) {
            val viewModel = viewModel()
            opened(viewModel)

            viewModel.questionClock.pause()
            clock += 20 * 60_000L
            viewModel.questionClock.resume()
            questions.forEachIndexed { index, question ->
                clock += 1_000L * (index + 1)
                viewModel.answer(questions, question, if (index == 1) Answer.DontKnow else Answer.Choice(0))
            }
            advanceUntilIdle()

            assertEquals(questions.map { UUID.fromString(it.itemId) }, answers.map { it.itemId })
            assertEquals(listOf(1_000L, 2_000L, 3_000L), answers.map { it.durationMs })
            assertEquals(1, finishes)
            assertEquals(
                4,
                viewModel.ui.value.outcome
                    ?.skippedLessons,
            )
            assertTrue(viewModel.ui.value.celebrate)
        }

    @Test
    fun aFailedSaveHoldsTheTestUntilTryAgainSendsItAndFinishes() =
        runTest(dispatcher) {
            val viewModel = viewModel()
            opened(viewModel)
            answerFails = true

            viewModel.answer(questions, questions[0], Answer.Choice(0))
            advanceUntilIdle()
            assertEquals(1, viewModel.ui.value.failures)
            viewModel.answer(questions, questions[1], Answer.Choice(0))
            assertEquals(1, viewModel.ui.value.given)

            viewModel.retry()
            assertTrue(viewModel.ui.value.pending)
            viewModel.answer(questions, questions[1], Answer.Choice(0))
            advanceUntilIdle()
            assertEquals(1, viewModel.ui.value.given)
            assertEquals(2, viewModel.ui.value.failures)

            answerFails = false
            viewModel.retry()
            advanceUntilIdle()
            viewModel.answer(questions, questions[1], Answer.Choice(1))
            viewModel.answer(questions, questions[2], Answer.Choice(1))
            advanceUntilIdle()

            assertEquals(questions.map { UUID.fromString(it.itemId) }, answers.map { it.itemId })
            assertEquals(1, finishes)
        }

    @Test
    fun stoppingFinishesWithTheAnswersGiven() =
        runTest(dispatcher) {
            val viewModel = viewModel()
            opened(viewModel)

            viewModel.answer(questions, questions[0], Answer.Choice(0))
            viewModel.stop()
            advanceUntilIdle()

            assertEquals(1, answers.size)
            assertEquals(1, finishes)
            assertEquals(
                true,
                viewModel.ui.value.outcome
                    ?.passed,
            )
        }

    @Test
    fun reopenedTheTestGoesOnFromTheSavedAnswers() =
        runTest(dispatcher) {
            val viewModel = viewModel()
            opened(viewModel)
            viewModel.answer(questions, questions[0], Answer.Choice(0))
            advanceUntilIdle()

            val again = viewModel(SavedStateHandle(mapOf("testOutId" to SITTING)))
            opened(again)

            assertEquals(1, again.ui.value.given)
        }

    @Test
    fun reopenedWithEveryAnswerSavedButNoResultTryAgainFinishesIt() =
        runTest(dispatcher) {
            val viewModel = viewModel(SavedStateHandle(mapOf("testOutId" to SITTING)))
            advanceUntilIdle()
            viewModel.begin(sitting(answered = questions.size.toLong()))

            assertEquals(1, viewModel.ui.value.failures)
            assertEquals(0, finishes)

            viewModel.retry()
            advanceUntilIdle()

            assertEquals(1, finishes)
            assertTrue(viewModel.ui.value.celebrate)
        }

    @Test
    fun undoPutsTheLessonsBack() =
        runTest(dispatcher) {
            val viewModel = viewModel()
            opened(viewModel)
            questions.forEach { viewModel.answer(questions, it, Answer.Choice(0)) }
            advanceUntilIdle()

            viewModel.undo()
            advanceUntilIdle()

            assertEquals(listOf(PathPlanChangeDecisionInput.Status.UNDONE), plansApi.decisions)
            assertEquals(UndoState.Done, viewModel.ui.value.undo)
        }

    private companion object {
        const val GOAL = "00000000-0000-4000-8000-0000000000a1"
        const val SITTING = "00000000-0000-4000-8000-0000000000b1"
        const val CHANGE = "00000000-0000-4000-8000-0000000000c1"
    }
}
