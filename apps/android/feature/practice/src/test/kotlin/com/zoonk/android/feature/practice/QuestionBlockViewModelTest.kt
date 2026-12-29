package com.zoonk.android.feature.practice

import androidx.lifecycle.ViewModelStore
import com.zoonk.android.data.ANA
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DraftStore
import com.zoonk.android.data.DraftsChange
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.MainDispatcherRule
import com.zoonk.android.data.value
import com.zoonk.android.feature.audio.GradeOutcome
import com.zoonk.android.feature.audio.VoiceRecording
import com.zoonk.android.feature.player.TodayChoice
import com.zoonk.android.feature.player.TodayChoices
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.StepKind
import com.zoonk.android.feature.practice.block.BlockKey
import com.zoonk.android.feature.practice.block.QuestionBlockViewModel
import com.zoonk.android.feature.questions.Answer
import com.zoonk.android.feature.session.fixture
import com.zoonk.android.ui.components.TaskSegment
import com.zoonk.api.ApiJson
import com.zoonk.api.models.BlockScreenAnswerInput
import com.zoonk.api.models.LessonStepCheckResult
import com.zoonk.api.models.SpokenAnswerGrade
import com.zoonk.api.models.StudyAnswerFeedback
import com.zoonk.api.models.StudyAnswerInput
import com.zoonk.api.models.StudyBlockCompletion
import com.zoonk.api.models.StudyBlockDetail
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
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
    private var answered = setOf<String>()
    private var status = "active"
    private var answer: () -> StudyAnswerFeedback = { studyFeedback(isCorrect = true) }
    private var finishes = 0
    private var screen: JsonObject? = null
    private val screenAnswers = mutableListOf<BlockScreenAnswerInput>()
    private var gradeScreen: () -> LessonStepCheckResult = { screenResult(isCorrect = true) }
    private val takes = mutableListOf<Pair<UUID, Boolean?>>()
    private var speak: () -> SpokenAnswerGrade = { error("Not used") }
    private var finish: suspend () -> StudyBlockCompletion = {
        finishes++
        throw ApiException(ApiError.Network)
    }

    @get:Rule val folder = TemporaryFolder()

    @get:Rule
    val mainDispatcher = MainDispatcherRule(dispatcher)

    private fun question(id: String) =
        fixture(
            "checkpoint-question",
            "itemId" to id,
            "answered" to
                if (id in answered) JsonObject(mapOf("blank" to JsonPrimitive(false), "isCorrect" to JsonPrimitive(true))) else null,
        )

    private fun detail(): StudyBlockDetail =
        ApiJson.decodeFromJsonElement(
            JsonObject(
                mapOf(
                    "block" to fixture("study-block", "id" to BLOCK, "status" to status),
                    "hints" to JsonPrimitive(true),
                    "questions" to
                        JsonArray(
                            listOf(screen?.let { JsonObject(question(FIRST) + ("screen" to it)) } ?: question(FIRST), question(SECOND)),
                        ),
                    "trueFalseLabels" to JsonPrimitive("trueFalse"),
                ),
            ),
        )

    /** A line to say in the first question's place: from memory, or in view with only its sound to go by when the learner can't talk. */
    private fun lineToSay(fromMemory: Boolean): JsonObject {
        val lesson = fixture("mistake-practice-lesson-entry").getValue("lesson").jsonObject
        val step = lesson.getValue("step").jsonObject
        val line =
            Json
                .parseToJsonElement(
                    """
                {"kind":"spokenAnswer","content":{"language":"es","prompt":"Ask for the bill","targetText":"La cuenta, por favor",
                 "translation":"The bill, please"},
                 "listening":{"content":{},"fillBlankOptions":[],"id":"$LINE","kind":"listening","matchColumnsRightItems":[],"position":0,
                 "readingPromptWords":[],"sentence":{"audioUrl":"https://audio.zoonk.test/bill.mp3","distractors":[],"explanation":null,
                 "id":"s-1","ordersPending":false,"otherSentenceOrders":[],"otherTranslationOrders":[],"readsItself":true,
                 "romanization":null,"sentence":"La cuenta, por favor","translation":"The bill, please","translationDistractors":[]},
                 "sentenceWordOptions":[],"translationOptions":[],"vocabularyOptions":[],"word":null,"wordBankOptions":[]}}
                """,
                ).jsonObject
        val tile = """{"audioUrl":null,"romanization":null,"translation":null,"word":"cuenta"}"""
        val covered = if (fromMemory) mapOf("fromMemory" to Json.parseToJsonElement("""{"tiles":[$tile]}""")) else emptyMap()
        return JsonObject(lesson + mapOf("targetLanguage" to JsonPrimitive("es"), "step" to JsonObject(step + line + covered)))
    }

    private fun screenResult(
        isCorrect: Boolean,
        checked: Boolean = true,
    ): LessonStepCheckResult =
        ApiJson.decodeFromString(
            """{"checked":$checked,"correctAnswer":null,"corrections":[],"expected":null,"feedback":null,"isCorrect":$isCorrect,"keyPoints":null,
            "savedMistake":false,"score":null,"spelling":null}""",
        )

    private fun take(isCorrect: Boolean): SpokenAnswerGrade =
        ApiJson.decodeFromString(
            """{"attemptId":"$BLOCK","disputeId":null,"explanation":null,"isCorrect":$isCorrect,"practice":null,"score":0,
            "transcript":"La cuenta","words":[],"wordsToPractice":[]}""",
        )

    private suspend fun TestScope.choices(vararg chosen: TodayChoice): TodayChoices {
        val drafts = DraftStore(folder.newFolder(), backgroundScope, io = dispatcher)
        drafts.follow { DraftsChange(ANA) }
        val choices = TodayChoices(drafts)
        chosen.forEach { choices.set(session.current!!, it, true) }
        advanceUntilIdle()
        return choices
    }

    private val QuestionBlockViewModel.shown get() = requireNotNull(screen.value)

    private fun TestScope.viewModel(
        clock: () -> Long = { 0L },
        choices: TodayChoices = TodayChoices(DraftStore(folder.root, backgroundScope, io = dispatcher)),
    ): QuestionBlockViewModel {
        val cache = AppCache(session, CoroutineScope(SupervisorJob() + dispatcher))
        val store =
            practiceStore(
                cache,
                block = { detail() },
                feedback = {
                    sent += it
                    answer()
                },
                finish = { finish() },
                screen = {
                    screenAnswers += it
                    gradeScreen()
                },
                speak = { recording, usedHelp ->
                    takes += recording.attemptId to usedHelp
                    speak()
                },
            )
        return QuestionBlockViewModel(
            key,
            store,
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
    fun leavingWhileTheBlockFinishesClosesAtOnceAndStillSendsTheSave() =
        runTest(dispatcher) {
            val saved = CompletableDeferred<Unit>()
            var received = false
            finish = {
                saved.await()
                received = true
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
            assertEquals(true, viewModel.closed.value)
            ViewModelStore().apply { put("block", viewModel) }.clear()

            saved.complete(Unit)
            advanceUntilIdle()
            assertEquals(true, received)
        }

    @Test
    fun checkAgainAfterAFailedSaveSendsTheTimeAnUnchangedAnswerFirstTook() =
        runTest(dispatcher) {
            var clock = 0L
            val viewModel = viewModel(clock = { clock })
            val question = started(viewModel).questions.first()
            answer = { throw ApiException(ApiError.Network) }

            clock = 10_000L
            viewModel.questionClock.pause()
            clock = 20_000L
            viewModel.questionClock.resume()
            clock = 30_000L
            viewModel.submit(question, Answer.Choice(0))
            advanceUntilIdle()
            clock = 90_000L
            viewModel.submit(question, Answer.Choice(0))
            advanceUntilIdle()
            clock = 100_000L
            viewModel.submit(question, Answer.Choice(1))
            advanceUntilIdle()

            assertEquals(listOf(20_000L, 20_000L, 90_000L), sent.map { it.durationMs })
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
    fun aScreenIsItsQuestionsOneAnswerAndTheRunGoesOnFromItsPlace() =
        runTest(dispatcher) {
            screen = fixture("mistake-practice-lesson-entry").getValue("lesson").jsonObject
            gradeScreen = { screenResult(isCorrect = false) }
            val viewModel = viewModel()
            started(viewModel)

            viewModel.selectOnScreen(LessonAnswer.Check("wrong"))
            viewModel.checkScreen()
            viewModel.checkScreen()
            advanceUntilIdle()

            assertEquals(FIRST, screenAnswers.single().itemId.toString())
            assertNull(screenAnswers.single().usedHelp)
            assertEquals(false, viewModel.shown.result?.isCorrect)
            assertEquals(
                Graded(isCorrect = false, blank = false),
                viewModel.state.value
                    ?.answers
                    ?.get(0),
            )
            assertEquals(
                false,
                viewModel.block.state.value.value
                    ?.questions
                    ?.first()
                    ?.answered
                    ?.isCorrect,
            )

            viewModel.screenDone()
            viewModel.screenDone()
            assertEquals(1, viewModel.state.value?.index)
            assertNull(viewModel.screen.value)
        }

    @Test
    fun anAnswerNobodyCheckedIsNeitherRightNorWrong() =
        runTest(dispatcher) {
            screen = fixture("mistake-practice-lesson-entry").getValue("lesson").jsonObject
            gradeScreen = { screenResult(isCorrect = false, checked = false) }
            val viewModel = viewModel()
            started(viewModel)

            viewModel.selectOnScreen(LessonAnswer.Check("wrong"))
            viewModel.checkScreen()
            advanceUntilIdle()

            val questions = requireNotNull(viewModel.read.value).questions
            assertEquals(TaskSegment.Done, segments(questions, requireNotNull(viewModel.state.value)).first())
        }

    @Test
    fun aScreenThatDidNotSaveKeepsTheAnswerToSendAgainAndOneAnsweredElsewhereGoesOn() =
        runTest(dispatcher) {
            screen = fixture("mistake-practice-lesson-entry").getValue("lesson").jsonObject
            gradeScreen = { throw ApiException(ApiError.Unavailable, "ANSWER_PENDING", status = 503) }
            val viewModel = viewModel()
            started(viewModel)

            viewModel.selectOnScreen(LessonAnswer.Check("right"))
            viewModel.checkScreen()
            advanceUntilIdle()
            assertEquals(1, viewModel.shown.failures)

            gradeScreen = { throw ApiException(ApiError.Unavailable, "ALREADY_ANSWERED", status = 409) }
            answered = setOf(FIRST)
            viewModel.checkScreen()
            advanceUntilIdle()
            assertEquals(screenAnswers[0].answer, screenAnswers[1].answer)
            assertEquals(1, viewModel.state.value?.index)
        }

    @Test
    fun aCoveredLineSaysWhetherItWasLookedAtHoweverItsAnswered() =
        runTest(dispatcher) {
            screen = lineToSay(fromMemory = true)
            speak = { throw ApiException(ApiError.Network) }
            val viewModel = viewModel()
            started(viewModel)
            val recording = VoiceRecording(byteArrayOf(1), 1000)

            viewModel.gradeOnScreen(recording)
            viewModel.showLine(viewModel.shown.step.id)
            viewModel.gradeOnScreen(recording)
            assertEquals(listOf(recording.attemptId to false, recording.attemptId to true), takes)

            viewModel.setCantTalk(true)
            viewModel.selectOnScreen(LessonAnswer.Reading(listOf("cuenta")))
            viewModel.checkScreen()
            advanceUntilIdle()
            assertEquals(true, screenAnswers.single().usedHelp)
        }

    @Test
    fun aLineInViewIsRecordedWithoutSayingItWasShown() =
        runTest(dispatcher) {
            screen = lineToSay(fromMemory = false)
            speak = { take(isCorrect = true) }
            val viewModel = viewModel()
            started(viewModel)

            assertEquals(GradeOutcome.Graded(Unit), viewModel.gradeOnScreen(VoiceRecording(byteArrayOf(1), 1000)))
            assertNull(takes.single().second)
            assertEquals(true, viewModel.shown.result?.isCorrect)
        }

    @Test
    fun aCheckRefusedForItsHelpLimitTurnsTheLineIntoAVersionThatNeedsNone() =
        runTest(dispatcher) {
            val limit = Json.parseToJsonElement("""{"limit":{"period":"day","tier":"free"}}""")
            speak = { throw ApiException(ApiError.Unavailable, "USAGE_LIMIT_REACHED", 402, limit) }

            listOf(true to StepKind.Reading, false to StepKind.Listening).forEach { (fromMemory, kind) ->
                screen = lineToSay(fromMemory)
                val viewModel = viewModel()
                started(viewModel)
                viewModel.gradeOnScreen(VoiceRecording(byteArrayOf(1), 1000))
                assertEquals(kind, viewModel.shown.step.kind)
            }
        }

    @Test
    fun aLineTheLearnerCanNeitherSayNorHearTodayIsAskedAsItsQuestion() =
        runTest(dispatcher) {
            screen = lineToSay(fromMemory = false)
            val viewModel = viewModel(choices = choices(TodayChoice.CantTalk, TodayChoice.CantListen))
            val read = started(viewModel)
            assertFalse(viewModel.shown.isPlayable(viewModel.cantTalk, viewModel.cantListen))

            viewModel.submit(read.questions[0], Answer.Choice(0))
            advanceUntilIdle()
            viewModel.next(read.questions)
            assertEquals(FIRST, sent.single().itemId.toString())
            assertEquals(1, viewModel.state.value?.index)
        }

    private companion object {
        const val SESSION = "1b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b"
        const val BLOCK = "2b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b"
        const val LINE = "5b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b"
        const val FIRST = "3b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b"
        const val SECOND = "4b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b"
    }
}
