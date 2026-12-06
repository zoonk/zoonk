package com.zoonk.android.feature.practice

import com.zoonk.android.data.ANA
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DraftStore
import com.zoonk.android.data.DraftsChange
import com.zoonk.android.data.FakeSession
import com.zoonk.android.feature.audio.VoiceRecording
import com.zoonk.android.feature.focustest.FocusTestStore
import com.zoonk.android.feature.focustest.unusedFocusTests
import com.zoonk.android.feature.mindmaps.MapPlace
import com.zoonk.android.feature.plan.learnerSummary
import com.zoonk.android.feature.player.TodayChoice
import com.zoonk.android.feature.player.TodayChoices
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.practice.block.BlockKey
import com.zoonk.android.feature.practice.block.MapReviewFinish
import com.zoonk.android.feature.practice.block.QuestionBlockApi
import com.zoonk.android.feature.practice.block.QuestionBlockStore
import com.zoonk.android.feature.practice.block.QuestionBlockViewModel
import com.zoonk.android.feature.questions.Answer
import com.zoonk.android.feature.session.FakeStudyApi
import com.zoonk.android.feature.session.StudySessionStore
import com.zoonk.android.feature.session.decodeFixture
import com.zoonk.android.feature.session.fixture
import com.zoonk.api.ApiJson
import com.zoonk.api.models.LessonStepCheckResult
import com.zoonk.api.models.SayItListeningInput
import com.zoonk.api.models.SpokenAnswerGrade
import com.zoonk.api.models.StudyAnswerFeedback
import com.zoonk.api.models.StudyAnswerInput
import com.zoonk.api.models.StudyBlockCompletion
import com.zoonk.api.models.StudyBlockDetail
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.jsonObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.util.UUID

@OptIn(ExperimentalCoroutinesApi::class)
class QuestionBlockViewModelTest {
    private val dispatcher = StandardTestDispatcher()
    private val session = FakeSession(AuthenticatedSession(ANA, "token", "local"))
    private val key = BlockKey(UUID.fromString(SESSION), UUID.fromString(BLOCK))
    private val sent = mutableListOf<StudyAnswerInput>()
    private var placement = false
    private var answered = setOf<String>()
    private var status = "active"
    private var answer: () -> StudyAnswerFeedback = { feedback(isCorrect = true) }
    private var finishes = 0
    private var sayIt: JsonObject? = null
    private var speak: suspend () -> SpokenAnswerGrade = { error("Not used") }
    private var finish: suspend () -> StudyBlockCompletion = {
        finishes++
        throw ApiException(ApiError.Network)
    }

    @get:Rule val folder = TemporaryFolder()

    @Before
    fun main() = Dispatchers.setMain(dispatcher)

    @After
    fun reset() = Dispatchers.resetMain()

    private fun question(id: String) =
        fixture(
            "checkpoint-question",
            "itemId" to id,
            "answered" to
                if (id in answered) JsonObject(mapOf("blank" to JsonPrimitive(false), "isCorrect" to JsonPrimitive(true))) else null,
            "placement" to placement,
        )

    private fun detail(): StudyBlockDetail =
        ApiJson.decodeFromJsonElement(
            JsonObject(
                mapOf(
                    "block" to fixture("study-block", "id" to BLOCK, "status" to status),
                    "hints" to JsonPrimitive(true),
                    "questions" to JsonArray(listOf(question(FIRST), question(SECOND))),
                    "trueFalseLabels" to JsonPrimitive("trueFalse"),
                ) + listOfNotNull(sayIt?.let { "sayIt" to it }),
            ),
        )

    /** A sentence to say in place of the second question, answered on an earlier visit when [answered] says how. */
    private fun sayIt(answered: Boolean? = null): JsonObject {
        val entry = fixture("mistake-practice-lesson-entry").getValue("lesson").jsonObject
        val step = entry.getValue("step").jsonObject
        val spoken =
            JsonObject(
                mapOf(
                    "language" to JsonPrimitive("es"),
                    "prompt" to JsonPrimitive("Ask for the bill."),
                    "targetText" to JsonPrimitive("La cuenta, por favor."),
                ),
            )
        return JsonObject(
            mapOf(
                "answered" to (answered?.let { JsonObject(mapOf("isCorrect" to JsonPrimitive(it))) } ?: JsonNull),
                "lesson" to
                    JsonObject(entry + ("step" to JsonObject(step + mapOf("kind" to JsonPrimitive("spokenAnswer"), "content" to spoken)))),
                "replacesItemIds" to JsonArray(listOf(JsonPrimitive(SECOND))),
            ),
        )
    }

    private fun TestScope.viewModel(
        focusTests: (AppCache) -> FocusTestStore = ::unusedFocusTests,
        clock: () -> Long = { 0L },
        choices: TodayChoices = TodayChoices(DraftStore(folder.root, backgroundScope, io = dispatcher)),
    ): QuestionBlockViewModel {
        val cache = AppCache(session, CoroutineScope(SupervisorJob() + dispatcher))
        val api =
            object : QuestionBlockApi {
                override suspend fun block(
                    session: AuthenticatedSession,
                    key: BlockKey,
                ) = detail()

                override suspend fun answer(
                    session: AuthenticatedSession,
                    key: BlockKey,
                    input: StudyAnswerInput,
                ): StudyAnswerFeedback {
                    sent += input
                    return answer()
                }

                override suspend fun finish(
                    session: AuthenticatedSession,
                    key: BlockKey,
                    timeZone: String,
                ) = finish()

                override suspend fun speakSayIt(
                    session: AuthenticatedSession,
                    key: BlockKey,
                    stepId: UUID,
                    recording: VoiceRecording,
                    attemptId: UUID,
                    timeZone: String,
                ): SpokenAnswerGrade = speak()

                override suspend fun listenSayIt(
                    session: AuthenticatedSession,
                    key: BlockKey,
                    input: SayItListeningInput,
                ): LessonStepCheckResult = error("Not used")
            }
        return QuestionBlockViewModel(
            key,
            QuestionBlockStore(api, cache) { "UTC" },
            UnusedSessionSteps,
            focusTests(cache),
            choices,
            session,
            clock,
        )
    }

    private suspend fun TestScope.started(viewModel: QuestionBlockViewModel) =
        viewModel.block.load().let {
            advanceUntilIdle()
            viewModel.begin(
                requireNotNull(
                    viewModel.block.state.value
                        .let { (it as com.zoonk.android.data.LoadState.Loaded).value },
                ),
            )
            advanceUntilIdle()
            requireNotNull(viewModel.read.value)
        }

    @Test
    fun aNotTodayThatFailsAfterTheLearnerLeftSaysNothingOnReturn() = notToday(leaveFirst = true)

    @Test
    fun aNotTodayFailureShownBeforeTheLearnerLeftIsGoneOnReturn() = notToday(leaveFirst = false)

    /** An exam's placement questions in a session can be put off with "Not today", which here waits and then fails. */
    private fun notToday(leaveFirst: Boolean) =
        runTest(dispatcher) {
            placement = true
            val held = CompletableDeferred<Unit>()
            val exam = learnerSummary(kind = "exam")
            val day =
                FakeStudyApi().apply {
                    session =
                        decodeFixture(
                            "study-session",
                            "goalId" to
                                exam.goals
                                    .first()
                                    .id
                                    .toString(),
                        )
                }
            val viewModel =
                viewModel(focusTests = { cache ->
                    FocusTestStore(
                        api = { _, _, _ ->
                            held.await()
                            throw ApiException(ApiError.Network)
                        },
                        cache = cache,
                        sessions = StudySessionStore(day, cache) { "UTC" },
                        summary = cache.resource(Audience.SignedIn, emptySet()) { exam },
                        timeZone = { "UTC" },
                    )
                })
            started(viewModel)
            advanceUntilIdle()

            requireNotNull(viewModel.notToday).onSkip()
            runCurrent()
            if (leaveFirst) viewModel.visit.end()
            held.complete(Unit)
            advanceUntilIdle()
            if (!leaveFirst) {
                assertTrue(viewModel.notToday?.failed == true)
                viewModel.visit.end()
            }

            assertEquals(false, viewModel.notToday?.failed)
        }

    @Test
    fun aCheckedAnswerShowsItsFeedbackInTheKitsWords() =
        runTest(dispatcher) {
            val viewModel = viewModel()
            val read = started(viewModel)

            viewModel.submit(read.questions.first(), Answer.Choice(1))
            advanceUntilIdle()

            val phase = viewModel.state.value?.phase as RunPhase.Checked
            assertEquals(Answer.Choice(1), phase.answer)
            assertEquals(Answer.Choice(0), phase.feedback.correctAnswer)
            assertEquals(
                """{"selectedIndex":1}""",
                ApiJson.encodeToString(
                    com.zoonk.api.models.QuestionAnswer
                        .serializer(),
                    sent.single().answer,
                ),
            )
        }

    @Test
    fun anAnswerSavedElsewhereReadsTheBlockAgainAndGoesOnFromThere() =
        runTest(dispatcher) {
            val viewModel = viewModel()
            val read = started(viewModel)
            answer = { throw ApiException(ApiError.Unavailable, "ALREADY_ANSWERED", status = 409) }

            viewModel.submit(read.questions.first(), Answer.Choice(0))
            advanceUntilIdle()
            assertEquals(RunPhase.AlreadyAnswered, viewModel.state.value?.phase)

            answered = setOf(FIRST)
            viewModel.reread()
            advanceUntilIdle()
            assertEquals(1, viewModel.state.value?.index)
            assertEquals(RunPhase.Answering, viewModel.state.value?.phase)
        }

    @Test
    fun aBlockThatIsNoLongerOpenClosesTheScreen() =
        runTest(dispatcher) {
            val viewModel = viewModel()
            val read = started(viewModel)
            answer = { throw ApiException(ApiError.Unavailable, "BLOCK_NOT_ACTIVE", status = 409) }
            status = "completed"

            viewModel.submit(read.questions.first(), Answer.Choice(0))
            advanceUntilIdle()

            assertTrue(viewModel.closed.value)
        }

    @Test
    fun aFinishThatFailsWaitsForTryAgainAndSendsItOnce() =
        runTest(dispatcher) {
            val viewModel = viewModel()
            val read = started(viewModel)

            viewModel.submit(read.questions[0], Answer.Choice(0))
            advanceUntilIdle()
            viewModel.next(read.questions)
            viewModel.submit(read.questions[1], Answer.Choice(0))
            advanceUntilIdle()
            viewModel.next(read.questions)
            advanceUntilIdle()
            assertEquals(RunPhase.FinishFailed, viewModel.state.value?.phase)
            assertEquals(1, finishes)

            viewModel.finish()
            viewModel.finish()
            advanceUntilIdle()
            assertEquals(2, finishes)
        }

    @Test
    fun aMapReviewKeepsItsPlaceOnFailureAndClearsItOnSuccess() =
        runTest(dispatcher) {
            val viewModel = viewModel()
            val drafts = DraftStore(folder.root, backgroundScope, io = dispatcher)
            val account = requireNotNull(session.current)
            drafts.follow { DraftsChange(account.accountId) }
            val handle = drafts.open(account, "map-review", MapPlace.serializer())
            val place = MapPlace(FIRST, SECOND)
            viewModel.keepMapReviewPlace(handle, place)
            viewModel.finishMapReview(handle)
            viewModel.keepMapReviewPlace(handle, MapPlace(FIRST))
            viewModel.finishMapReview(handle)
            advanceUntilIdle()
            assertEquals(MapReviewFinish.Failed, viewModel.mapReviewFinish.value)
            assertFalse(viewModel.mapReviewSaving.value)
            assertEquals(place, handle.value.first())
            assertEquals(1, finishes)

            val completed = decodeFixture<StudyBlockCompletion>("study-block-completion")
            finish = {
                finishes++
                completed
            }
            viewModel.finishMapReview(handle)
            advanceUntilIdle()
            viewModel.finishMapReview(handle)
            advanceUntilIdle()

            assertEquals(MapReviewFinish.Done(completed), viewModel.mapReviewFinish.value)
            viewModel.keepMapReviewPlace(handle, place)
            advanceUntilIdle()
            assertNull(handle.value.first())
            assertEquals(2, finishes)
            assertTrue(sent.isEmpty())
        }

    @Test
    fun aMapReviewFinishThatSucceedsAfterTheLearnerLeftShowsNothingOnReturn() = mapReviewLeftWhileFinishing(succeeds = true)

    @Test
    fun aMapReviewFinishThatFailsAfterTheLearnerLeftShowsNothingOnReturn() = mapReviewLeftWhileFinishing(succeeds = false)

    /** Finish review, then the reader goes (the zoom view over it) before the save answers. */
    private fun mapReviewLeftWhileFinishing(succeeds: Boolean) =
        runTest(dispatcher) {
            val held = CompletableDeferred<Unit>()
            val completed = decodeFixture<StudyBlockCompletion>("study-block-completion")
            finish = {
                finishes++
                held.await()
                if (succeeds) completed else throw ApiException(ApiError.Network)
            }
            val viewModel = viewModel()
            val drafts = DraftStore(folder.root, backgroundScope, io = dispatcher)
            val account = requireNotNull(session.current)
            drafts.follow { DraftsChange(account.accountId) }
            val handle = drafts.open(account, "map-review", MapPlace.serializer())
            viewModel.keepMapReviewPlace(handle, MapPlace(FIRST))

            viewModel.finishMapReview(handle)
            runCurrent()
            assertTrue(viewModel.mapReviewSaving.value)
            viewModel.visit.end()
            held.complete(Unit)
            advanceUntilIdle()

            assertNull(viewModel.mapReviewFinish.value)
            assertFalse(viewModel.mapReviewSaving.value)
            assertEquals(1, finishes)
            assertEquals(if (succeeds) null else MapPlace(FIRST), handle.value.first())
        }

    @Test
    fun leavingWhileTheBlockFinishesWaitsForTheSave() =
        runTest(dispatcher) {
            val saved = CompletableDeferred<Unit>()
            finish = {
                saved.await()
                throw ApiException(ApiError.Network)
            }
            val viewModel = viewModel()
            val read = started(viewModel)

            viewModel.submit(read.questions[0], Answer.Choice(0))
            advanceUntilIdle()
            viewModel.next(read.questions)
            viewModel.submit(read.questions[1], Answer.Choice(0))
            advanceUntilIdle()
            viewModel.next(read.questions)
            runCurrent()
            viewModel.close()
            runCurrent()
            assertEquals(false, viewModel.closed.value)

            saved.complete(Unit)
            advanceUntilIdle()
            assertTrue(viewModel.closed.value)
        }

    @Test
    fun checkAgainAfterAFailedSaveSendsTheTimeAnUnchangedAnswerFirstTook() =
        runTest(dispatcher) {
            var clock = 0L
            val viewModel = viewModel(clock = { clock })
            val question = started(viewModel).questions.first()
            answer = { throw ApiException(ApiError.Network) }

            clock = 30_000L
            viewModel.submit(question, Answer.Choice(0))
            advanceUntilIdle()
            clock = 90_000L
            viewModel.submit(question, Answer.Choice(0))
            advanceUntilIdle()
            clock = 100_000L
            viewModel.submit(question, Answer.Choice(1))
            advanceUntilIdle()

            assertEquals(listOf(30_000L, 30_000L, 100_000L), sent.map { it.durationMs })
        }

    @Test
    fun aSecondContinueBeforeTheNextQuestionShowsSkipsNothing() =
        runTest(dispatcher) {
            val viewModel = viewModel()
            val read = started(viewModel)

            viewModel.submit(read.questions[0], Answer.Choice(0))
            advanceUntilIdle()
            viewModel.next(read.questions)
            viewModel.next(read.questions)

            assertEquals(1, viewModel.state.value?.index)
            assertEquals(RunPhase.Answering, viewModel.state.value?.phase)
        }

    @Test
    fun anAnswerIsKeptInTheBlocksReadSoReopeningResumesAfterIt() =
        runTest(dispatcher) {
            val viewModel = viewModel()
            val read = started(viewModel)

            viewModel.submit(read.questions[0], Answer.Choice(0))
            advanceUntilIdle()

            val kept = (viewModel.block.state.value as com.zoonk.android.data.LoadState.Loaded).value
            viewModel.begin(kept)
            assertEquals(1, QuestionRun.begin(requireNotNull(viewModel.read.value).questions).index)
        }

    @Test
    fun aSayItPlaysLastInPlaceOfTheQuestionItReplaces() =
        runTest(dispatcher) {
            sayIt = sayIt()
            val viewModel = viewModel()
            val read = started(viewModel)

            assertEquals(listOf(FIRST), read.questions.map { it.itemId })
            viewModel.submit(read.questions[0], Answer.Choice(0))
            advanceUntilIdle()
            viewModel.next(read.questions)
            advanceUntilIdle()

            assertEquals(1, viewModel.state.value?.index)
            assertEquals(RunPhase.Answering, viewModel.state.value?.phase)
            assertEquals(
                "La cuenta, por favor.",
                viewModel.sayIt.value?.task?.step?.let {
                    (it.content as StepContent.SpokenAnswer).content.targetText
                },
            )
            assertEquals(0, finishes)
        }

    @Test
    fun aLearnerWhoCanNeitherTalkNorListenTodayGetsTheQuestionsASayItReplaces() =
        runTest(dispatcher) {
            sayIt = sayIt()
            val drafts = DraftStore(folder.newFolder(), backgroundScope, io = dispatcher)
            drafts.follow { DraftsChange(ANA) }
            val choices = TodayChoices(drafts)
            choices.set(session.current!!, TodayChoice.CantTalk, true)
            choices.set(session.current!!, TodayChoice.CantListen, true)
            advanceUntilIdle()
            val viewModel = viewModel(choices = choices)
            val read = started(viewModel)

            assertEquals(listOf(FIRST, SECOND), read.questions.map { it.itemId })
            assertNull(read.sayIt)
        }

    @Test
    fun aRefusedSpokenCheckRestoresQuestionsWhenTheLearnerCannotListen() =
        runTest(dispatcher) {
            sayIt = sayIt()
            speak = {
                throw ApiException(
                    ApiError.Unavailable,
                    "USAGE_LIMIT_REACHED",
                    402,
                    JsonObject(mapOf("limit" to JsonObject(mapOf("period" to JsonPrimitive("day"), "tier" to JsonPrimitive("free"))))),
                )
            }
            val drafts = DraftStore(folder.newFolder(), backgroundScope, io = dispatcher)
            drafts.follow { DraftsChange(ANA) }
            val choices = TodayChoices(drafts)
            choices.set(session.current!!, TodayChoice.CantListen, true)
            advanceUntilIdle()
            val viewModel = viewModel(choices = choices)
            val read = started(viewModel)
            viewModel.submit(read.questions[0], Answer.Choice(0))
            advanceUntilIdle()
            viewModel.next(read.questions)
            advanceUntilIdle()
            viewModel.gradeSayIt(VoiceRecording(byteArrayOf(1), 1000))
            advanceUntilIdle()

            assertNull(viewModel.sayIt.value)
            assertNull(viewModel.read.value?.sayIt)
            assertEquals(
                listOf(FIRST, SECOND),
                viewModel.read.value
                    ?.questions
                    ?.map { it.itemId },
            )
            assertEquals(1, viewModel.state.value?.index)
            assertEquals(RunPhase.Answering, viewModel.state.value?.phase)
            assertEquals(
                true,
                viewModel.read.value
                    ?.questions
                    ?.first()
                    ?.answered
                    ?.isCorrect,
            )
            viewModel.begin(detail())
            advanceUntilIdle()
            assertEquals(
                true,
                viewModel.state.value
                    ?.answers
                    ?.get(0)
                    ?.isCorrect,
            )
            assertEquals(1, viewModel.state.value?.index)
            assertEquals(0, finishes)
        }

    @Test
    fun choosingCannotTalkRestoresQuestionsWhenTheLearnerCannotListen() =
        runTest(dispatcher) {
            sayIt = sayIt()
            val drafts = DraftStore(folder.newFolder(), backgroundScope, io = dispatcher)
            drafts.follow { DraftsChange(ANA) }
            val choices = TodayChoices(drafts)
            choices.set(session.current!!, TodayChoice.CantListen, true)
            advanceUntilIdle()
            val viewModel = viewModel(choices = choices)
            val read = started(viewModel)
            viewModel.submit(read.questions[0], Answer.Choice(0))
            advanceUntilIdle()
            viewModel.next(read.questions)
            advanceUntilIdle()
            viewModel.setCantTalk(true)
            advanceUntilIdle()
            val restored = requireNotNull(viewModel.read.value)
            val run = requireNotNull(viewModel.state.value)

            assertNull(restored.sayIt)
            assertEquals(listOf(FIRST, SECOND), restored.questions.map { it.itemId })
            assertEquals(1, run.index)
            assertEquals(true, run.answers[0]?.isCorrect)
        }

    @Test
    fun aSayItAnsweredOnAnEarlierVisitLeavesTheBlockReadyToFinish() =
        runTest(dispatcher) {
            sayIt = sayIt(answered = true)
            answered = setOf(FIRST)
            val viewModel = viewModel()
            started(viewModel)

            assertEquals(RunPhase.FinishReady, viewModel.state.value?.phase)
            assertNull(viewModel.sayIt.value)
        }

    private companion object {
        const val SESSION = "1b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b"
        const val BLOCK = "2b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b"
        const val FIRST = "3b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b"
        const val SECOND = "4b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b"

        fun feedback(isCorrect: Boolean): StudyAnswerFeedback =
            ApiJson.decodeFromString(
                StudyAnswerFeedback.serializer(),
                """{"blank":false,"correctAnswer":{"selectedIndex":0},"explanation":null,"hyperdrive":{"level":1,"streak":0},"isCorrect":$isCorrect,
                |"mistakeFixed":false,"pauseSuggested":false,"reinforcementLessons":null,"savedToNotebook":false,"transcript":null,"trap":null,"workedSteps":[]}
                """.trimMargin(),
            )
    }
}
