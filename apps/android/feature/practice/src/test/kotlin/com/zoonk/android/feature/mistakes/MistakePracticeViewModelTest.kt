package com.zoonk.android.feature.mistakes

import androidx.lifecycle.SavedStateHandle
import com.zoonk.android.data.ANA
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.LoadState
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.practice.DrillStage
import com.zoonk.android.feature.practice.RunPhase
import com.zoonk.android.feature.practice.segments
import com.zoonk.android.feature.questions.Answer
import com.zoonk.android.feature.session.fixture
import com.zoonk.android.ui.components.MomentScore
import com.zoonk.android.ui.components.TaskSegment
import com.zoonk.api.ApiJson
import com.zoonk.api.models.LessonStepCheckResult
import com.zoonk.api.models.MistakePracticeProgress
import com.zoonk.api.models.MistakePracticeProgress.Verdict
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
import kotlinx.serialization.json.jsonObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.util.UUID
import com.zoonk.api.models.MistakePracticeAnswerInput.MistakePracticeAnswerInputItemValue as BankInput
import com.zoonk.api.models.MistakePracticeAnswerInput.MistakePracticeAnswerInputStepValue as LessonInput

@OptIn(ExperimentalCoroutinesApi::class)
class MistakePracticeViewModelTest {
    private val dispatcher = StandardTestDispatcher()
    private val session = FakeSession(AuthenticatedSession(ANA, "token", "local"))

    @Before
    fun main() = Dispatchers.setMain(dispatcher)

    @After
    fun reset() = Dispatchers.resetMain()

    private val twoMistakes =
        practice(
            practiceEntry(FIRST_MISTAKE, practiceQuestion(FIRST)),
            practiceEntry(SECOND_MISTAKE, practiceQuestion(SECOND, "question" to "Which is a star?")),
        )

    private fun TestScope.viewModel(
        api: FakeMistakesApi,
        saved: SavedStateHandle = SavedStateHandle(),
        clock: () -> Long = { 0L },
        key: PracticeKey = PracticeKey(goalId = null),
    ) = practiceViewModel(
        AppCache(session, CoroutineScope(SupervisorJob() + dispatcher)),
        api,
        clock,
        saved,
        key = key,
    )

    private suspend fun TestScope.started(viewModel: MistakePracticeViewModel): PracticeState {
        viewModel.practice.load()
        advanceUntilIdle()
        viewModel.begin((viewModel.practice.state.value as LoadState.Loaded).value)
        return requireNotNull(viewModel.state.value)
    }

    private val MistakePracticeViewModel.now get() = requireNotNull(state.value)

    private fun MistakePracticeViewModel.answer(answer: Answer = Answer.Choice(0)) {
        val shown = now
        submit(shown.read.questions[shown.run.index], answer)
    }

    @Test
    fun eachAnswerCarriesTheRunsEarlierOnesAndTheEndCountsThemAll() =
        runTest(dispatcher) {
            val api = FakeMistakesApi(twoMistakes)
            api.answer = {
                val itemId = (it as BankInput).value.itemId.toString()
                practiceFeedback(answerId = if (itemId == FIRST) FIRST_ANSWER else SECOND_ANSWER)
            }
            val viewModel = viewModel(api)
            val read = started(viewModel).read

            viewModel.answer()
            advanceUntilIdle()
            viewModel.next(read.questions)
            viewModel.answer()
            advanceUntilIdle()
            viewModel.next(read.questions)
            advanceUntilIdle()

            assertEquals(listOf(emptyList(), listOf(UUID.fromString(FIRST_ANSWER))), api.answers.map { it.run?.answerIds })
            assertEquals(listOf(showing(FIRST_MISTAKE), showing(SECOND_MISTAKE)), api.answers.map { it.showing })
            assertEquals(listOf(FIRST_ANSWER, SECOND_ANSWER).map(UUID::fromString), api.finishes.single().answerIds)
            assertEquals(true, api.finishes.single().ended)
            assertEquals(completion(), viewModel.now.summary)
        }

    private fun TestScope.playToEnd(viewModel: MistakePracticeViewModel) {
        repeat(viewModel.now.read.tasks.size) {
            viewModel.answer()
            advanceUntilIdle()
            viewModel.next(viewModel.now.read.questions)
            advanceUntilIdle()
        }
    }

    @Test
    fun practiceAgainFollowsTheFinishAndReadsAFreshBatch() =
        runTest(dispatcher) {
            val api = FakeMistakesApi(twoMistakes)
            api.finish = { completion(hasMorePractice = true) }
            val viewModel = viewModel(api)
            started(viewModel)
            playToEnd(viewModel)
            assertEquals(true, viewModel.now.offersAgain)

            api.read = practice(practiceEntry(SECOND_MISTAKE, practiceQuestion(OTHER, "question" to "Which is a moon?")))
            viewModel.practiceAgain()
            advanceUntilIdle()

            assertEquals(
                listOf(OTHER),
                viewModel.now.read.questions
                    .map { it.itemId },
            )
            assertEquals(RunPhase.Answering, viewModel.now.run.phase)
            assertEquals(emptyList<UUID>(), viewModel.now.answerIds)
            assertEquals(api.read.roundId, viewModel.now.read.roundId)
        }

    @Test
    fun theScoreComesFromTheRunsOwnAnswersEvenWhenTheFinishCountedNothing() =
        runTest(dispatcher) {
            val api = FakeMistakesApi(twoMistakes)
            api.answer = {
                val itemId = (it as BankInput).value.itemId.toString()
                practiceFeedback(isCorrect = itemId == FIRST)
            }
            api.finish = { completion(correct = 0, total = 0) }
            val viewModel = viewModel(api)
            started(viewModel)
            playToEnd(viewModel)

            assertEquals(MomentScore(answered = 2, correct = 1), viewModel.now.score)
        }

    @Test
    fun aBlockRunCarriesItsBlockAndCompletesEvenWithNothingLeft() =
        runTest(dispatcher) {
            val blockId = UUID.randomUUID()
            val api = FakeMistakesApi(practice())
            val viewModel = viewModel(api, key = PracticeKey(goalId = null, blockId = blockId))

            started(viewModel)
            advanceUntilIdle()

            assertEquals(blockId, api.finishes.single().blockId)
            assertEquals(emptyList<UUID>(), api.finishes.single().answerIds)
            assertEquals(false, viewModel.practicesAgain)
        }

    @Test
    fun aBlocksCompletionThatFailsIsNotTheEndUntilARetryGetsThrough() =
        runTest(dispatcher) {
            val api = FakeMistakesApi(practice())
            api.finish = { throw ApiException(ApiError.Network) }
            val viewModel = viewModel(api, key = PracticeKey(goalId = null, blockId = UUID.randomUUID()))

            started(viewModel)
            advanceUntilIdle()
            assertNull(viewModel.now.summary)
            assertEquals(1, viewModel.now.finishFailures)

            api.finish = { completion() }
            viewModel.retryFinish()
            advanceUntilIdle()
            assertEquals(completion(), viewModel.now.summary)
        }

    @Test
    fun aMockRunNamesOnlyItsMockAndKeepsItsScopeWhenItEnds() =
        runTest(dispatcher) {
            val mockId = UUID.randomUUID()
            val api = FakeMistakesApi(twoMistakes)
            val viewModel = viewModel(api, key = PracticeKey(goalId = null, mockId = mockId))
            started(viewModel)

            playToEnd(viewModel)

            val run = api.answers.first().run
            assertEquals(mockId, run?.mockId)
            assertNull(run?.goalId)
            val finish = api.finishes.single()
            assertEquals(mockId, finish.mockId)
            assertNull(finish.goalId)
            assertEquals(true, finish.includeAllFormats)
            assertEquals(true, finish.ended)
        }

    @Test
    fun aBlockRunSendsItsBlockWithEachAnswer() =
        runTest(dispatcher) {
            val blockId = UUID.randomUUID()
            val api = FakeMistakesApi(twoMistakes)
            val viewModel = viewModel(api, key = PracticeKey(goalId = null, blockId = blockId))
            started(viewModel)

            viewModel.answer()
            advanceUntilIdle()

            assertEquals(
                blockId,
                api.answers
                    .single()
                    .run
                    ?.blockId,
            )
        }

    @Test
    fun theRunKeepsItsQuestionsWhenAnAnswerRefreshesThePractice() =
        runTest(dispatcher) {
            val api = FakeMistakesApi(twoMistakes)
            val viewModel = viewModel(api)
            started(viewModel)

            viewModel.answer()
            advanceUntilIdle()
            api.read = practice()
            viewModel.practice.refresh()
            advanceUntilIdle()

            assertEquals(
                listOf(FIRST, SECOND),
                viewModel.now.read.questions
                    .map { it.itemId },
            )
        }

    @Test
    fun aVisitAfterAMissStartsFromAReadMadeSinceNotTheListKeptFromBefore() =
        runTest(dispatcher) {
            val api = FakeMistakesApi(twoMistakes)
            api.answer = { practiceFeedback(isCorrect = false) }
            val store = MistakesStore(api, AppCache(session, CoroutineScope(SupervisorJob() + dispatcher))) { "UTC" }
            val key = PracticeKey(goalId = null, skillId = null)
            val first = MistakePracticeViewModel(key, store, noChoices(), FakeSession(null), SavedStateHandle(), now = { 0L })
            started(first)
            first.answer()
            advanceUntilIdle()

            api.read = practice(practiceEntry(SECOND_MISTAKE, practiceQuestion(SECOND)))
            val next = MistakePracticeViewModel(key, store, noChoices(), FakeSession(null), SavedStateHandle(), now = { 0L })
            next.begin((next.practice.state.value as LoadState.Loaded).value)
            next.practice.load()
            advanceUntilIdle()
            next.begin((next.practice.state.value as LoadState.Loaded).value)

            assertEquals(
                listOf(SECOND),
                next.now.read.questions
                    .map { it.itemId },
            )
        }

    @Test
    fun reopeningPicksUpAnotherDevicesProgressEvenAfterLeavingWithoutAWrite() =
        runTest(dispatcher) {
            val api = FakeMistakesApi(twoMistakes)
            val store = MistakesStore(api, AppCache(session, CoroutineScope(SupervisorJob() + dispatcher))) { "UTC" }

            fun visit() =
                MistakePracticeViewModel(PracticeKey(null), store, noChoices(), FakeSession(null), SavedStateHandle(), now = { 0L })
            val first = visit()
            started(first)
            first.leave()
            advanceUntilIdle()
            api.read =
                practice(practiceEntry(SECOND_MISTAKE, practiceQuestion(SECOND))).copy(
                    progress =
                        listOf(
                            MistakePracticeProgress(UUID.fromString(FIRST_ANSWER), disputed = false, fixed = 1, verdict = Verdict.RIGHT),
                        ),
                )
            val next = started(visit())
            assertEquals(1, next.place)
            assertEquals(
                SECOND,
                next.read.questions
                    .single()
                    .itemId,
            )
        }

    @Test
    fun anAnswerSentAgainKeepsItsAttempt() =
        runTest(dispatcher) {
            var clock = 0L
            val api = FakeMistakesApi(twoMistakes)
            api.answer = { throw ApiException(ApiError.Network) }
            val viewModel = viewModel(api, clock = { clock })
            started(viewModel)

            clock = 30_000L
            viewModel.answer(Answer.Choice(1))
            advanceUntilIdle()
            assertEquals(RunPhase.AnswerFailed, viewModel.now.run.phase)
            api.answer = { practiceFeedback() }
            clock = 90_000L
            viewModel.retry()
            advanceUntilIdle()

            assertEquals(
                1,
                api.answers
                    .map { it.attemptId }
                    .distinct()
                    .size,
            )
            assertEquals(api.answers[0].answer, api.answers[1].answer)
            assertEquals(listOf(30_000L, 30_000L), api.answers.map { it.durationMs })
            assertEquals(true, viewModel.now.run.phase is RunPhase.Checked)
        }

    @Test
    fun checkAgainAfterAFailedSaveSendsTheTimeAnUnchangedAnswerFirstTook() =
        runTest(dispatcher) {
            var clock = 0L
            val api = FakeMistakesApi(twoMistakes)
            api.answer = { throw ApiException(ApiError.Network) }
            val viewModel = viewModel(api, clock = { clock })
            started(viewModel)

            clock = 30_000L
            viewModel.answer(Answer.Choice(1))
            advanceUntilIdle()
            clock = 90_000L
            viewModel.answer(Answer.Choice(1))
            advanceUntilIdle()
            clock = 100_000L
            viewModel.answer(Answer.Choice(0))
            advanceUntilIdle()

            assertEquals(listOf(30_000L, 30_000L, 100_000L), api.answers.map { it.durationMs })
        }

    @Test
    fun leavingAfterAnAnswerKeepsTheRoundOpen() =
        runTest(dispatcher) {
            val api = FakeMistakesApi(twoMistakes)
            api.answer = { practiceFeedback(answerId = FIRST_ANSWER) }
            val viewModel = viewModel(api)
            started(viewModel)

            viewModel.answer()
            advanceUntilIdle()
            viewModel.leave()
            viewModel.leave()
            advanceUntilIdle()

            assertTrue(api.finishes.isEmpty())
            assertTrue(viewModel.closed.value)
        }

    @Test
    fun resumingKeepsTheEarlierGradesAndAllIdsButExcludesDisputesFromTheScore() =
        runTest(dispatcher) {
            val first = UUID.fromString(FIRST_ANSWER)
            val second = UUID.fromString(SECOND_ANSWER)
            val key = PracticeKey(goalId = UUID.randomUUID(), skillId = UUID.randomUUID())
            val read =
                practice(practiceEntry(FIRST_MISTAKE, practiceQuestion(FIRST))).copy(
                    progress =
                        listOf(
                            MistakePracticeProgress(first, disputed = false, fixed = 1, verdict = Verdict.RIGHT),
                            MistakePracticeProgress(second, disputed = true, fixed = 0, verdict = Verdict.READ),
                        ),
                )
            val api = FakeMistakesApi(read)
            val viewModel = viewModel(api, key = key)
            val resumed = started(viewModel)
            assertEquals(2, resumed.place)
            assertEquals(MomentScore(1, 1), resumed.score)
            playToEnd(viewModel)
            val run = requireNotNull(api.answers.single().run)
            assertEquals(read.roundId, run.roundId)
            assertEquals(key.skillId, run.skillId)
            assertEquals(listOf(first, second), run.answerIds)
            assertEquals(MomentScore(2, 2), viewModel.now.score)
            assertEquals(read.roundId, api.finishes.single().roundId)
            assertEquals(
                listOf(first, second),
                api.finishes
                    .single()
                    .answerIds
                    .take(2),
            )
        }

    @Test
    fun staleAnswerReloadsWithoutResendingAndFinishesEvenAnUncheckedOnlyRound() =
        runTest(dispatcher) {
            val api = FakeMistakesApi(twoMistakes)
            val viewModel = viewModel(api)
            started(viewModel)
            api.answer = { throw ApiException(ApiError.Unavailable, status = 422) }
            api.read =
                practice().copy(
                    roundId = twoMistakes.roundId,
                    progress = listOf(MistakePracticeProgress(null, disputed = false, fixed = 0, verdict = Verdict.READ)),
                )
            api.finish = { throw ApiException(ApiError.Network) }
            viewModel.answer()
            advanceUntilIdle()
            assertNull(viewModel.state.value)
            started(viewModel)
            advanceUntilIdle()
            assertEquals(1, api.answers.size)
            assertEquals(emptyList<UUID>(), api.finishes.single().answerIds)
            assertEquals(MomentScore(0, 0), viewModel.now.score)
            assertTrue(viewModel.now.unsaved)
            api.finish = { completion() }
            viewModel.retryFinish()
            advanceUntilIdle()
            assertEquals(api.finishes.first(), api.finishes.last())
            assertEquals(completion(), viewModel.now.summary)
        }

    @Test
    fun aSecondStaleFinishWaitsForRetryInsteadOfReopeningTheSameRoundForever() =
        runTest(dispatcher) {
            val read =
                practice().copy(
                    progress =
                        listOf(
                            MistakePracticeProgress(UUID.fromString(FIRST_ANSWER), disputed = false, fixed = 1, verdict = Verdict.RIGHT),
                        ),
                )
            val api = FakeMistakesApi(read, finish = { throw ApiException(ApiError.Unavailable, status = 422) })
            val viewModel = viewModel(api)
            started(viewModel)
            advanceUntilIdle()
            assertNull(viewModel.state.value)
            started(viewModel)
            advanceUntilIdle()
            assertTrue(viewModel.now.unsaved)
            assertEquals(2, api.finishes.size)
        }

    @Test
    fun continuingAnAutomaticRecapOpensTheQuestionAndSendsItsScopeOnlyOnce() =
        runTest(dispatcher) {
            val lesson = ApiJson.parseToJsonElement("""{"id":"$OTHER","title":"Planets","ideas":["A planet orbits a star."]}""").jsonObject
            val drill = drill("reteach", lesson)
            val read =
                practice(
                    practiceEntry(FIRST_MISTAKE, practiceQuestion(FIRST), drill = drill, ideasFirst = true),
                    practiceEntry(SECOND_MISTAKE, practiceQuestion(SECOND), drill = drill, ideasFirst = false),
                )
            val api = FakeMistakesApi(read)
            val key = PracticeKey(goalId = UUID.randomUUID(), skillId = UUID.randomUUID())
            val viewModel = viewModel(api, key = key)
            assertEquals(DrillStage.Ideas, started(viewModel).run.stage)
            viewModel.startDrill()
            assertEquals(DrillStage.Open, viewModel.now.run.stage)
            viewModel.startDrill()
            advanceUntilIdle()
            val sent = api.ideas.single()
            assertEquals(read.roundId, sent.roundId)
            assertEquals(FIRST_MISTAKE, sent.mistakeId.toString())
            assertEquals(key.skillId, sent.skillId)
            assertEquals(key.goalId, sent.goalId)
            viewModel.answer()
            advanceUntilIdle()
            viewModel.next(viewModel.now.read.questions)
            assertEquals(DrillStage.Open, viewModel.now.run.stage)
        }

    @Test
    fun oneItemAskedUnderTwoMistakesIsTwoAnswers() =
        runTest(dispatcher) {
            val planet = practiceQuestion(FIRST)
            val star = practiceQuestion(SECOND, "question" to "Which is a star?")
            val api =
                FakeMistakesApi(
                    practice(
                        practiceEntry(FIRST_MISTAKE, planet, star),
                        practiceEntry(SECOND_MISTAKE, star, planet),
                    ),
                )
            val viewModel = viewModel(api)
            val read = started(viewModel).read

            api.answer = { practiceFeedback(isCorrect = true) }
            viewModel.answer()
            advanceUntilIdle()
            viewModel.next(read.questions)
            api.answer = { practiceFeedback(isCorrect = false) }
            viewModel.answer(Answer.Choice(1))
            advanceUntilIdle()
            viewModel.next(read.questions)
            api.answer = { practiceFeedback(isCorrect = true) }
            viewModel.answer()
            advanceUntilIdle()

            assertEquals(
                3,
                api.answers
                    .map { it.attemptId }
                    .distinct()
                    .size,
            )
            assertEquals(
                listOf(TaskSegment.Right, TaskSegment.Wrong, TaskSegment.Right, TaskSegment.Ahead),
                segments(read.questions, viewModel.now.run),
            )
        }

    @Test
    fun leavingWhileTheEndSavesWaitsForIt() =
        runTest(dispatcher) {
            val saved = CompletableDeferred<Unit>()
            val api = FakeMistakesApi(twoMistakes)
            api.finish = {
                saved.await()
                completion()
            }
            val viewModel = viewModel(api)
            started(viewModel)

            playToEnd(viewModel)
            runCurrent()
            viewModel.leave()
            runCurrent()
            assertEquals(false, viewModel.closed.value)

            saved.complete(Unit)
            advanceUntilIdle()
            assertEquals(true, viewModel.closed.value)
            assertEquals(1, api.finishes.size)
        }

    @Test
    fun leavingWhileAnAnswerIsCheckedWaitsAndKeepsTheRoundOpen() =
        runTest(dispatcher) {
            val checked = CompletableDeferred<Unit>()
            val api = FakeMistakesApi(twoMistakes)
            api.answer = {
                checked.await()
                practiceFeedback()
            }
            val viewModel = viewModel(api)
            started(viewModel)

            viewModel.answer()
            runCurrent()
            viewModel.leave()
            runCurrent()
            assertEquals(0, api.finishes.size)
            assertEquals(false, viewModel.closed.value)

            checked.complete(Unit)
            advanceUntilIdle()
            assertTrue(api.finishes.isEmpty())
            assertTrue(viewModel.closed.value)
        }

    @Test
    fun originalLessonReplayKeepsItsContextAndSendsItsOwnAnswerOnRetry() =
        runTest(dispatcher) {
            val read = practice(fixture("mistake-practice-lesson-entry"))
            val api = FakeMistakesApi(read)
            var attempts = 0
            api.answer = {
                attempts += 1
                if (attempts == 1) throw ApiException(ApiError.Unavailable)
                practiceFeedback()
            }
            val saved = SavedStateHandle()
            val viewModel = viewModel(api, saved = saved)
            val started = started(viewModel)
            val task = started.read.tasks.single() as MistakePracticeTask.Lesson
            val check = task.step.content as StepContent.Check
            assertEquals("The original passage", check.content.context)
            assertEquals(listOf("right", "wrong"), check.content.options.map { it.id })
            viewModel.selectLesson(LessonAnswer.Check("right"))
            viewModel.checkLesson()
            advanceUntilIdle()
            val resumed = viewModel(api, saved = saved)
            started(resumed)
            assertEquals(
                LessonAnswer.Check("right"),
                resumed.now.lesson
                    ?.answers
                    ?.get(task.step.id),
            )
            resumed.retryLesson()
            advanceUntilIdle()
            assertEquals(api.rawAnswers[0], api.rawAnswers[1])
            val input = (api.rawAnswers.singleOrNull() ?: api.rawAnswers[0]) as LessonInput
            assertEquals(task.step.id, input.value.stepId.toString())
        }

    @Test
    fun uncheckedLessonFeedbackLeavesTheRunWithoutAScoredAnswer() =
        runTest(dispatcher) {
            val read = practice(fixture("mistake-practice-lesson-entry"))
            val api = FakeMistakesApi(read)
            api.answer = {
                practiceFeedback(isCorrect = false).copy(
                    answerId = null,
                    lessonResult =
                        LessonStepCheckResult(
                            checked = false,
                            correctAnswer = "Sample",
                            corrections = emptyList(),
                            expected = null,
                            feedback = "Compare",
                            isCorrect = false,
                            keyPoints = null,
                            savedMistake = false,
                            score = null,
                            spelling = null,
                        ),
                )
            }
            val viewModel = viewModel(api)
            val task = started(viewModel).read.tasks.single() as MistakePracticeTask.Lesson
            viewModel.selectLesson(LessonAnswer.Check("wrong"))
            viewModel.checkLesson()
            advanceUntilIdle()
            assertEquals(emptyList<UUID>(), viewModel.now.answerIds)
            assertEquals(
                true,
                viewModel.now.run.answers[0]
                    ?.blank,
            )
            assertEquals(
                false,
                viewModel.now.lesson
                    ?.results
                    ?.get(task.step.id)
                    ?.checked,
            )
        }

    @Test
    fun aDayBlocksFinishNamesTheMistakesTheAppLeftOutSoTheBlockEndsPastThem() =
        runTest(dispatcher) {
            val read = practice(unplayableLessonEntry(), practiceEntry(FIRST_MISTAKE, practiceQuestion(FIRST)))
            val api = FakeMistakesApi(read)
            api.answer = { practiceFeedback(answerId = FIRST_ANSWER) }
            val blockId = UUID.randomUUID()
            val block = viewModel(api, key = PracticeKey(goalId = null, blockId = blockId))
            started(block)
            playToEnd(block)

            val finish = api.finishes.single()
            assertEquals(blockId, finish.blockId)
            assertEquals(listOf(UUID.fromString(FIRST_ANSWER)), finish.answerIds)
            assertEquals(listOf(UUID.fromString(UNPLAYABLE_MISTAKE)), finish.unplayableMistakeIds)

            val notebookApi = FakeMistakesApi(read)
            notebookApi.answer = { practiceFeedback(answerId = FIRST_ANSWER) }
            val notebook = viewModel(notebookApi)
            started(notebook)
            playToEnd(notebook)
            assertNull(notebookApi.finishes.single().unplayableMistakeIds)
        }

    @Test
    fun aPracticeOfOnlyScreensTheAppCantShowAsksForAnUpdateAndADayBlockStillEnds() =
        runTest(dispatcher) {
            val api = FakeMistakesApi(practice(unplayableLessonEntry()))
            val alone = started(viewModel(api))
            advanceUntilIdle()

            assertTrue(alone.read.needsUpdate)
            assertEquals(RunPhase.Finishing, alone.run.phase)
            assertTrue(api.finishes.isEmpty())

            val blockId = UUID.randomUUID()
            val block = viewModel(api, key = PracticeKey(goalId = null, blockId = blockId))
            assertTrue(started(block).read.needsUpdate)
            advanceUntilIdle()

            assertEquals(blockId, api.finishes.single().blockId)
            assertEquals(emptyList<UUID>(), api.finishes.single().answerIds)
            assertEquals(listOf(UUID.fromString(UNPLAYABLE_MISTAKE)), api.finishes.single().unplayableMistakeIds)
        }

    private companion object {
        const val FIRST = "3b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b"
        const val SECOND = "4b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b"
        const val OTHER = "5b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b"
        const val FIRST_ANSWER = "db4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b"
        const val SECOND_ANSWER = "eb4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b"
    }
}
