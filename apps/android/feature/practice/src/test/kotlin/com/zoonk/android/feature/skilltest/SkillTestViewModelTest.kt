package com.zoonk.android.feature.skilltest

import androidx.lifecycle.SavedStateHandle
import com.zoonk.android.data.ANA
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.MainDispatcherRule
import com.zoonk.android.data.Written
import com.zoonk.android.data.knownValue
import com.zoonk.android.feature.people.FakeOwnPageApi
import com.zoonk.android.feature.people.OwnPageStore
import com.zoonk.android.feature.practice.AnswerSender
import com.zoonk.android.feature.questions.Answer
import com.zoonk.api.models.SkillTest
import com.zoonk.api.models.SkillTestAnswer
import com.zoonk.api.models.SkillTestOptions
import com.zoonk.api.models.SkillTestQuestion
import com.zoonk.api.models.SkillTestResult
import com.zoonk.api.models.SkillTestStart
import com.zoonk.api.models.SkillTestTarget
import com.zoonk.api.models.SkillTestTargetLanguageLevel
import com.zoonk.api.models.SkillTestText
import com.zoonk.api.models.SkillTestWriting
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import java.util.UUID
import kotlin.time.Duration.Companion.seconds
import kotlin.time.Instant

/** What the app owns of a sitting: its clock, what it sends when the time runs out, a text it keeps saving, and the wait for its grade. */
@OptIn(ExperimentalCoroutinesApi::class)
class SkillTestViewModelTest {
    private val dispatcher = StandardTestDispatcher()
    private val signedIn = AuthenticatedSession(ANA, "token", "local")
    private val start = Instant.parse("2026-12-28T12:00:00Z")
    private val question = knownValue<SkillTestQuestion>("SkillTestQuestion.format")

    /** What the server has now; each write changes it as the server would. */
    private lateinit var server: SkillTest
    private val answers = mutableListOf<SkillTestAnswer>()
    private val texts = mutableListOf<SkillTestText>()
    private var refusal: ApiException? = null

    /** Holds a read, with what the server had as it was asked, or a save of the text. */
    private var heldRead: CompletableDeferred<Unit>? = null
    private var heldText: CompletableDeferred<Unit>? = null

    @get:Rule
    val mainDispatcher = MainDispatcherRule(dispatcher)

    private val result =
        SkillTestResult(
            goalId = null,
            passed = true,
            retryAt = null,
            score = null,
            skillId = UUID.randomUUID(),
            skills = emptyList(),
            testedAt = start,
            topics = emptyList(),
        )

    private fun sitting(
        stage: SkillTest.Stage,
        next: SkillTestQuestion? = null,
        answered: Long = 0,
        secondsLeft: Int = 60,
    ) = SkillTest(
        answered = answered,
        conversation = null,
        dueAt = (start + secondsLeft.seconds).takeUnless { stage == SkillTest.Stage.PAUSED },
        id = UUID.randomUUID(),
        now = start,
        profileSkillId = null,
        result = null,
        secondsLeft = secondsLeft.toLong().takeIf { stage == SkillTest.Stage.PAUSED },
        stage = stage,
        target =
            SkillTestTarget.SkillTestTargetLanguageLevelValue(
                SkillTestTargetLanguageLevel(SkillTestTargetLanguageLevel.Kind.LANGUAGE_LEVEL, SkillTestTargetLanguageLevel.Level.B1, "es"),
            ),
        title = null,
        total = 2,
        writing = SkillTestWriting(prompt = "Write to a friend", text = "", words = 3).takeIf { stage == SkillTest.Stage.WRITING },
        next = next,
    )

    private val api =
        object : SkillTestApi {
            override suspend fun options(
                session: AuthenticatedSession,
                query: SkillTestQuery,
            ): SkillTestOptions = error("Not asked for in a sitting")

            override suspend fun start(
                session: AuthenticatedSession,
                input: SkillTestStart,
            ): Written<SkillTest> = error("Not asked for in a sitting")

            override suspend fun sitting(
                session: AuthenticatedSession,
                id: UUID,
            ): SkillTest {
                val asked = server
                heldRead?.await()
                return asked
            }

            override suspend fun answer(
                session: AuthenticatedSession,
                id: UUID,
                input: SkillTestAnswer,
            ): SkillTest {
                refusal?.let { throw it }
                answers += input
                return server.copy(answered = server.answered + 1).also { server = it }
            }

            override suspend fun text(
                session: AuthenticatedSession,
                id: UUID,
                input: SkillTestText,
            ): SkillTest {
                texts += input
                refusal?.let { throw it }
                heldText?.await()
                return server
            }

            override suspend fun talk(
                session: AuthenticatedSession,
                id: UUID,
            ): SkillTest {
                refusal?.let { throw it }
                return server
            }

            override suspend fun resume(
                session: AuthenticatedSession,
                id: UUID,
            ) = sitting(SkillTest.Stage.WRITING).also { server = it }

            override suspend fun finish(
                session: AuthenticatedSession,
                id: UUID,
            ) = server
        }

    private fun TestScope.opened(sitting: SkillTest): SkillTestViewModel {
        server = sitting
        val cache = AppCache(FakeSession(signedIn), CoroutineScope(SupervisorJob() + dispatcher))
        val test =
            SkillTestViewModel(
                sitting.id,
                SkillTestStore(api, cache),
                OwnPageStore(FakeOwnPageApi(), cache),
                draft = null,
                SavedStateHandle(),
            ) {
                testScheduler.currentTime
            }
        runCurrent()
        return test
    }

    @Test
    fun whatIsPickedGoesWhenTheTimeRunsOut() =
        runTest(dispatcher) {
            val test = opened(sitting(SkillTest.Stage.QUESTION, question))
            test.pick(Answer.Choice(1))
            advanceTimeBy(59.seconds)
            assertEquals(0, answers.size)

            advanceTimeBy(2.seconds)
            assertEquals(listOf(question.itemId), answers.map { it.itemId })
            assertTrue(test.isTimeUp)
        }

    @Test
    fun aStoppedClockHoldsTheTextUntilTheTestGoesOn() =
        runTest(dispatcher) {
            val test = opened(sitting(SkillTest.Stage.WRITING))
            test.write("Hola amiga mía")
            server = sitting(SkillTest.Stage.PAUSED)
            test.readAgain()
            advanceTimeBy(10.seconds)
            // A save starts the clock again, which only the learner does.
            assertEquals(emptyList<SkillTestText>(), texts)

            test.resume()
            advanceTimeBy(2.seconds)
            assertEquals(listOf(SkillTestText(isDone = false, text = "Hola amiga mía")), texts)
            assertEquals("Hola amiga mía", test.text)
        }

    @Test
    fun theLastAnswerWaitsForAResultAnotherDeviceIsGrading() =
        runTest(dispatcher) {
            val test = opened(sitting(SkillTest.Stage.QUESTION, question, answered = 1))
            server = sitting(SkillTest.Stage.FINISH, answered = 1)
            test.answer(Answer.Choice(0), AnswerSender.Check)
            advanceTimeBy(4.seconds)
            assertNull(test.sitting?.result)
            assertEquals(SittingPart.Question, test.busy)

            server = server.copy(stage = SkillTest.Stage.FINISHED, result = result)
            advanceTimeBy(4.seconds)
            assertNotNull(test.sitting?.result)
            assertTrue(test.isNews)
        }

    @Test
    fun anAnswerThatDidNotSaveKeepsItsQuestionAndIsSentAgainAsItWas() =
        runTest(dispatcher) {
            val test = opened(sitting(SkillTest.Stage.QUESTION, question))
            refusal = ApiException(ApiError.Network)
            advanceTimeBy(5.seconds)
            test.answer(Answer.Choice(0), AnswerSender.Check)
            runCurrent()
            assertEquals(1, test.failures)
            assertEquals(question, test.sitting?.next)

            refusal = null
            advanceTimeBy(5.seconds)
            test.retry()
            runCurrent()
            assertEquals(listOf(5_000L), answers.map { it.durationMs })
            assertEquals(0, test.failures)
        }

    @Test
    fun aCallWhereNobodyWasHeardCanBeMadeAgain() =
        runTest(dispatcher) {
            val test = opened(sitting(SkillTest.Stage.SPEAKING, answered = 3))
            refusal = ApiException(ApiError.Unavailable, status = 422)
            test.onTalk()
            test.endTalk(wasLive = true)
            runCurrent()
            assertTrue(test.isSilent)
            assertFalse(test.hasTalked)
            assertEquals(0, test.failures)
            assertNull(test.busy)
        }

    @Test
    fun anAnswerTheSittingHasPastShowsWhereItStands() =
        runTest(dispatcher) {
            val test = opened(sitting(SkillTest.Stage.QUESTION, question))
            server = sitting(SkillTest.Stage.WRITING, answered = 2)
            refusal = ApiException(ApiError.Unavailable, status = 422)
            test.answer(Answer.Choice(0), AnswerSender.Check)
            runCurrent()
            assertEquals(SkillTest.Stage.WRITING, test.sitting?.stage)
            assertEquals(0, test.failures)
            assertFalse(test.isTimeUp)
        }

    @Test
    fun aCallIsHeardOutPastTheTimeThenHandedIn() =
        runTest(dispatcher) {
            val test = opened(sitting(SkillTest.Stage.SPEAKING, answered = 3, secondsLeft = 5))
            test.onTalk()
            advanceTimeBy(30.seconds)
            assertTrue(test.isOver)
            assertFalse(test.waitsForResult)

            server = sitting(SkillTest.Stage.FINISHED, answered = 3).copy(result = result)
            test.endTalk(wasLive = true)
            runCurrent()
            assertNotNull(test.sitting?.result)
        }

    @Test
    fun theLastWordsThatDidNotSaveGoAgainBeforeAnythingIsGraded() =
        runTest(dispatcher) {
            val test = opened(sitting(SkillTest.Stage.WRITING, secondsLeft = 5))
            advanceTimeBy(4.seconds)
            test.write("Hola amiga mía")
            refusal = ApiException(ApiError.Network)
            advanceTimeBy(2.seconds)
            assertTrue(test.waitsForResult)
            assertTrue(test.owesAnswer)
            assertEquals(1, test.failures)

            refusal = null
            server = sitting(SkillTest.Stage.FINISH)
            test.onReturn()
            runCurrent()
            assertEquals(List(2) { SkillTestText(isDone = true, text = "Hola amiga mía") }, texts)
            assertFalse(test.owesAnswer)
            assertTrue(test.waitsForResult)
        }

    @Test
    fun aSlowSaveNeverLandsOverNewerWords() =
        runTest(dispatcher) {
            val test = opened(sitting(SkillTest.Stage.WRITING))
            val held = CompletableDeferred<Unit>()
            heldText = held
            test.write("Hola")
            advanceTimeBy(2.seconds)
            test.write("Hola amiga")
            advanceTimeBy(2.seconds)
            test.write("Hola amiga mía")
            advanceTimeBy(2.seconds)
            assertEquals(listOf("Hola"), texts.map { it.text })

            heldText = null
            held.complete(Unit)
            runCurrent()
            assertEquals(listOf("Hola", "Hola amiga mía"), texts.map { it.text })
        }

    @Test
    fun aReadFromBeforeAnAnswerNeverTakesTheTestBack() =
        runTest(dispatcher) {
            val test = opened(sitting(SkillTest.Stage.QUESTION, question))
            val held = CompletableDeferred<Unit>()
            heldRead = held
            test.onReturn()
            runCurrent()

            val next = question.copy(itemId = UUID.randomUUID())
            server = sitting(SkillTest.Stage.QUESTION, next)
            test.answer(Answer.Choice(0), AnswerSender.Check)
            runCurrent()
            held.complete(Unit)
            runCurrent()
            assertEquals(next.itemId, test.sitting?.next?.itemId)
            assertEquals(1L, test.sitting?.answered)
        }
}
